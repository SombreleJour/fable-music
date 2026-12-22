// "Sign in with an iPhone" on Apple's page. Electron leaves this request without any answer (no QR code window):
// we show the code ourselves and hand the phone's answer back to the page.
import { BrowserWindow, utilityProcess } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderSVG } from 'uqr';
import { cleanAnswer, cleanRequest } from './request.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const PAGE_PRELOAD = path.join(here, 'page-preload.cjs');
// Apple's own limit (20 s) is too short to take out a phone and scan.
const TIMEOUT_MS = 3 * 60_000;

const TEXTS = {
  fr: {
    title: 'Connexion avec l’iPhone', wait: 'Préparation du code…', scan: 'Scanne ce code avec ton iPhone',
    hint: 'Ouvre l’appareil photo de l’iPhone. Le Bluetooth doit être activé sur l’iPhone et sur l’ordinateur.',
    found: 'iPhone trouvé, connexion…', confirm: 'Confirme sur ton iPhone', cancel: 'Annuler', close: 'Fermer', alt: 'QR code à scanner',
    bluetooth: 'Bluetooth indisponible. Active-le sur l’ordinateur, puis réessaie.',
    failed: 'La connexion n’a pas abouti. Réessaie, ou utilise ton mot de passe.',
  },
  en: {
    title: 'Sign in with iPhone', wait: 'Preparing the code…', scan: 'Scan this code with your iPhone',
    hint: 'Open the iPhone camera. Bluetooth must be on, both on the iPhone and on the computer.',
    found: 'iPhone found, connecting…', confirm: 'Confirm on your iPhone', cancel: 'Cancel', close: 'Close', alt: 'QR code to scan',
    bluetooth: 'Bluetooth is unavailable. Turn it on on the computer, then try again.',
    failed: 'Signing in did not work. Try again, or use your password.',
  },
};

let current = null; // one request at a time: a new one replaces the previous one

function askPhone(parent, request, t) {
  current?.finish(null);
  return new Promise((resolve) => {
    const win = new BrowserWindow({
      width: 400, height: 540, useContentSize: true, resizable: false, minimizable: false, maximizable: false,
      parent, modal: true, title: t.title, autoHideMenuBar: true, backgroundColor: '#111114',
      webPreferences: { preload: path.join(here, 'window-preload.cjs'), partition: 'passkey', contextIsolation: true, sandbox: true },
    });
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

    let state = { title: t.title, text: t.wait, button: t.cancel };
    let loaded = false;
    const show = (next) => {
      state = { ...state, ...next };
      if (loaded && !win.isDestroyed()) win.webContents.send('state', state);
    };
    win.webContents.once('did-finish-load', () => { loaded = true; show({}); });

    const worker = utilityProcess.fork(path.join(here, 'worker.js'), [], { serviceName: 'Passkey' });
    let done = false;
    const job = {
      // problem: shown in the window, which then stays until the user closes it.
      finish(credential, problem) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        worker.kill();
        if (current === job) current = null;
        if (problem) show({ qr: null, hint: '', text: problem, button: t.close });
        else if (!win.isDestroyed()) win.destroy();
        resolve(credential);
      },
    };
    current = job;
    const timer = setTimeout(() => job.finish(null, t.failed), TIMEOUT_MS);

    worker.on('message', (m) => {
      if (done) return;
      if (m.qr) show({ qr: `data:image/svg+xml,${encodeURIComponent(renderSVG(m.qr, { border: 2 }))}`, alt: t.alt, text: t.scan, hint: t.hint });
      else if (m.step) show({ qr: null, hint: '', text: t[m.step] });
      else if (m.credential) {
        const answer = cleanAnswer(m.credential);
        // Names only: the values are secrets.
        console.log('[iphone] demandé :', Object.keys(request.publicKey.extensions).join(' ') || '-', '| reçu :', Object.keys(answer.extensions).join(' ') || '-',
          '| pris en charge :', m.credential.extensions.supported?.join(' '));
        job.finish(answer);
      } else {
        console.error('[iphone]', m.error);
        job.finish(null, /bluetooth|bluez|adapter|NotReady/i.test(m.error) ? t.bluetooth : t.failed);
      }
    });
    worker.on('exit', (code) => {
      if (!done) console.error('[iphone] processus arrêté, code', code);
      job.finish(null, t.failed);
    });
    worker.postMessage(request);

    win.webContents.ipc.on('cancel', () => { done ? win.destroy() : job.finish(null); });
    win.on('closed', () => job.finish(null));
    win.loadFile(path.join(here, 'window.html'));
  });
}

// win: Apple's sign-in window, opened with PAGE_PRELOAD. Only its own frames can reach these two calls.
export function answerPasskeys(win, { english = false } = {}) {
  const { ipc } = win.webContents;
  let asked = null; // the request on screen, to ignore a late cancel of an older one
  ipc.handle('passkey:get', async (e, id, options) => {
    let request;
    try { request = cleanRequest(e.senderFrame?.url, options); } catch (err) {
      console.warn('[iphone] demande refusée :', err.message);
      return null;
    }
    asked = id;
    return askPhone(win, request, TEXTS[english ? 'en' : 'fr']);
  });
  ipc.on('passkey:cancel', (_e, id) => { if (id === asked) current?.finish(null); });
}
