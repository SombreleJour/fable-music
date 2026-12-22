// The QR code window has no script of its own: this shows what the main process sends.
const { ipcRenderer } = require('electron');

ipcRenderer.on('state', (_e, s) => {
  const [h1, img, p, button] = ['h1', 'img', 'p', 'button'].map((x) => document.querySelector(x));
  document.title = s.title;
  if (h1.textContent !== s.text) h1.textContent = s.text;
  img.hidden = !s.qr;
  if (s.qr) { img.src = s.qr; img.alt = s.alt; }
  p.hidden = !s.hint;
  p.textContent = s.hint ?? '';
  button.textContent = s.button;
});

const cancel = () => ipcRenderer.send('cancel');
window.addEventListener('DOMContentLoaded', () => document.querySelector('button').addEventListener('click', cancel));
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') cancel(); });
