import { app, BrowserWindow, components, ipcMain, Menu, net, protocol, session } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getDeveloperToken } from './token.js';
import { appleCookies, signIn, signOut } from './auth.js';
import { setupAppleHeaders } from './session.js';
import {
  readUserFiles, watchUserFiles, writeUserFile, readUserFileText, deleteUserFile, listUserFiles, resetUserFiles, seedUserDir,
} from './userfiles.js';
import { createLog } from './log.js';

// Data in the standard place: ~/.config/fable-music (cookies, Widevine CDM, caches, logs, customization).
app.setName('fable-music');
const appDir = app.getAppPath(); // the asar archive once packaged
const dataDir = app.getPath('userData');
const cacheDir = path.join(dataDir, 'cache');
const userDir = path.join(dataDir, 'user');
const distDir = path.join(appDir, 'renderer', 'dist');
const logFile = path.join(dataDir, 'logs', 'app.log');
const APP_ORIGIN = 'app://local';

fs.mkdirSync(cacheDir, { recursive: true });
// First launch: default settings and themes (shipped as a plain folder next to the asar once packaged).
seedUserDir(path.join(app.isPackaged ? process.resourcesPath : appDir, 'defaults', 'user'), userDir);
const log = createLog(logFile);

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

let win = null;
// Account-bound caches: dropped when switching Apple account.
const ACCOUNT_CACHES = ['library-songs', 'favorite-artists', 'pinned-playlists'];
const dropCache = (key) => fs.rmSync(path.join(cacheDir, `${key}.json`), { force: true });

// Only what playback and the UI need: DRM (Widevine), clipboard writes ("copy link"), fullscreen.
const ALLOWED_PERMISSIONS = new Set(['mediaKeySystem', 'clipboard-sanitized-write', 'fullscreen']);

function serveRenderer(ses) {
  ses.protocol.handle('app', (req) => {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p === '/' || p === '') p = '/index.html';
    const file = path.normalize(path.join(distDir, p));
    if (!file.startsWith(distDir + path.sep)) return new Response('Forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

// IPC is only answered for our own page (app://local), never for another frame or window.
function handle(channel, fn) {
  ipcMain.handle(channel, (e, ...args) => {
    if (!e.senderFrame?.url.startsWith(`${APP_ORIGIN}/`)) throw new Error(`IPC refusé : ${channel}`);
    return fn(...args);
  });
}

async function forgetAppleSession() {
  await signOut();
  await session.fromPartition('persist:app').clearStorageData({ storages: ['localstorage'] });
}

function registerIpc() {
  handle('auth:state', async () => ({
    developerToken: await getDeveloperToken(dataDir),
    cookies: await appleCookies(),
  }));
  handle('auth:signin', async () => ({
    developerToken: await getDeveloperToken(dataDir),
    cookies: await signIn(win),
  }));
  handle('auth:refresh-token', () => getDeveloperToken(dataDir, { force: true }));
  handle('auth:signout', forgetAppleSession);
  handle('auth:switch', async () => {
    await forgetAppleSession();
    ACCOUNT_CACHES.forEach(dropCache);
  });
  handle('user:get', () => readUserFiles(userDir));
  handle('user:read', (name) => readUserFileText(userDir, name));
  handle('user:write', (name, data) => writeUserFile(userDir, name, data));
  handle('user:delete', (name) => deleteUserFile(userDir, name));
  handle('user:list', () => listUserFiles(userDir));

  // --- Advanced settings: diagnostics, caches, dev tools ---
  handle('advanced:diagnostics', async () => {
    const cookies = await session.defaultSession.cookies.get({ name: 'media-user-token' });
    let devExp = null;
    try { devExp = JSON.parse(fs.readFileSync(path.join(dataDir, 'developer-token.json'), 'utf8')).exp; } catch { /* none */ }
    let tail = '';
    try { tail = fs.readFileSync(logFile, 'utf8').split('\n').slice(-200).join('\n'); } catch { /* none */ }
    return {
      userTokenExpires: cookies[0]?.expirationDate ? new Date(cookies[0].expirationDate * 1000).toISOString() : null,
      developerTokenExpires: devExp ? new Date(devExp * 1000).toISOString() : null,
      widevine: components.status(),
      versions: { electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node, app: app.getVersion() },
      log: tail,
    };
  });
  handle('advanced:clear-cache', async (what) => {
    if (what === 'library') dropCache('library-songs');
    else if (what === 'favorites') dropCache('favorite-artists');
    else if (what === 'http') {
      await session.fromPartition('persist:app').clearCache();
      await session.defaultSession.clearCache();
    } else throw new Error(`Cache inconnu : ${what}`);
  });
  handle('advanced:reinstall-widevine', () => {
    fs.rmSync(path.join(dataDir, 'WidevineCdm'), { recursive: true, force: true });
    app.relaunch();
    app.exit(0);
  });
  handle('advanced:devtools', () => { win?.webContents.openDevTools({ mode: 'detach' }); });
  handle('advanced:reset-user', () => { resetUserFiles(userDir); });
  const cacheFile = (key) => path.join(cacheDir, `${String(key).replace(/[^\w-]/g, '_')}.json`);
  handle('cache:get', (key) => {
    try { return JSON.parse(fs.readFileSync(cacheFile(key), 'utf8')); } catch { return null; }
  });
  handle('cache:set', (key, value) => {
    fs.writeFileSync(cacheFile(key), JSON.stringify(value));
  });
}

async function createWindow() {
  const ses = session.fromPartition('persist:app');
  serveRenderer(ses);
  setupAppleHeaders(ses, APP_ORIGIN);
  ses.setPermissionRequestHandler((_wc, permission, done) => done(ALLOWED_PERMISSIONS.has(permission)));
  const { layout } = readUserFiles(userDir);
  win = new BrowserWindow({
    width: layout.window?.width ?? 1280,
    height: layout.window?.height ?? 820,
    minWidth: 760,
    minHeight: 480,
    title: 'Fable Music',
    autoHideMenuBar: true,
    backgroundColor: '#111114',
    webPreferences: {
      partition: 'persist:app',
      preload: path.join(appDir, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  // Only our own pages in this window; links to the outside world are refused.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`${APP_ORIGIN}/`)) e.preventDefault(); });
  win.webContents.on('console-message', (e, ...legacy) => log.write('ui', [e.message ?? legacy[1]]));
  await win.loadURL(`${APP_ORIGIN}/index.html`);
  watchUserFiles(userDir, () => win && !win.isDestroyed() && win.webContents.send('user:changed'));
}

app.whenReady().then(async () => {
  // Minimal menu (hidden, Alt shows it): keeps Ctrl+R and the dev tools, leaves zoom keys to the app.
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Application', submenu: [{ role: 'reload', label: 'Recharger' }, { role: 'toggleDevTools', label: 'Outils de développement' }, { type: 'separator' }, { role: 'quit', label: 'Quitter' }] },
    { role: 'editMenu', label: 'Édition' },
  ]));
  registerIpc();
  await components.whenReady(); // castLabs: Widevine CDM is downloaded into userData on first run
  console.log('[widevine]', JSON.stringify(components.status()));
  await createWindow();
});

app.on('window-all-closed', () => app.quit());
