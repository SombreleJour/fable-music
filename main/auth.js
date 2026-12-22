// Sign-in happens on Apple's own page, in the default session; we only read the resulting cookies.
import { BrowserWindow, session } from 'electron';
import { answerPasskeys, PAGE_PRELOAD } from './passkey/index.js';
import { isApplePage } from './passkey/request.js';

const KEYS = ['media-user-token', 'itspod', 'itua', 'pltvcid', 'pldfltcid', 'acn1', 'dslang'];
const UA = `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;

export async function appleCookies() {
  const all = await session.defaultSession.cookies.get({ domain: 'apple.com' });
  const out = {};
  for (const c of all) if (KEYS.includes(c.name)) out[c.name] = c.value;
  return out;
}

// Apple's pages only get what signing in needs: its cookies inside Apple's own frames. No camera, position, notifications…
const SIGN_IN_PERMISSIONS = new Set(['storage-access', 'top-level-storage-access']);
export const isSignInPermission = (permission) => SIGN_IN_PERMISSIONS.has(permission);

let pending = null;

// A stale token would make the sign-in window close at once: drop it first.
async function dropUserToken() {
  const ses = session.defaultSession;
  for (const c of await ses.cookies.get({ name: 'media-user-token' })) {
    await ses.cookies.remove(`https://${c.domain.replace(/^\./, '')}${c.path}`, c.name);
  }
}

// The sign-in window only ever shows Apple pages (https, apple.com and its subdomains).
export function signIn(parent, { english = false } = {}) {
  if (pending) return pending;
  pending = dropUserToken().then(() => new Promise((resolve, reject) => {
    const win = new BrowserWindow({
      width: 520, height: 760, parent, modal: !!parent, title: 'Connexion Apple Music', autoHideMenuBar: true,
      // In sub-frames too: Apple's sign-in form is a frame of music.apple.com. The preload stays sandboxed.
      webPreferences: { contextIsolation: true, sandbox: true, preload: PAGE_PRELOAD, nodeIntegrationInSubFrames: true },
    });
    answerPasskeys(win, { english });
    win.webContents.setUserAgent(UA);
    const ses = win.webContents.session;
    ses.setPermissionRequestHandler((_wc, permission, done) => done(isSignInPermission(permission)));
    ses.setPermissionCheckHandler((_wc, permission) => isSignInPermission(permission));
    win.webContents.on('will-navigate', (e, url) => { if (!isApplePage(url)) e.preventDefault(); });
    win.webContents.setWindowOpenHandler(({ url }) => ({ action: isApplePage(url) ? 'allow' : 'deny' }));
    win.loadURL('https://music.apple.com/fr/library/recently-added');
    let done = false;
    const finish = (cookies) => { done = true; clearInterval(timer); if (!win.isDestroyed()) win.close(); resolve(cookies); };
    const timer = setInterval(async () => {
      const c = await appleCookies();
      if (c['media-user-token']) finish(c);
    }, 1000);
    win.on('closed', async () => {
      clearInterval(timer);
      if (done) return;
      const c = await appleCookies();
      c['media-user-token'] ? resolve(c) : reject(new Error('Connexion annulée'));
    });
  })).finally(() => { pending = null; });
  return pending;
}

export async function signOut() {
  await session.defaultSession.clearStorageData();
}
