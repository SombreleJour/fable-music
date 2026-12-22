// Everything the user customizes lives in client/user/ and is re-read on every change.
import fs from 'node:fs';
import path from 'node:path';

function readJson(file) {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('le fichier doit contenir un objet JSON { … }');
    return { value };
  } catch (e) {
    return { value: {}, error: e.code === 'ENOENT' ? null : `${path.basename(file)} : ${e.message}` };
  }
}

export function readUserFiles(userDir) {
  const errors = [];
  const load = (name) => {
    const r = readJson(path.join(userDir, name));
    if (r.error) errors.push(r.error);
    return r.value;
  };
  const config = load('config.json');
  const layout = load('layout.json');
  const keybindings = load('keybindings.json');
  let themeCss = '';
  if (config.theme) {
    const name = path.basename(String(config.theme)); // no path tricks: themes come from user/themes only
    try { themeCss = fs.readFileSync(path.join(userDir, 'themes', `${name}.css`), 'utf8'); }
    catch { errors.push(`Thème introuvable : user/themes/${name}.css`); }
  }
  return { config, layout, keybindings, themeCss, errors };
}

export function watchUserFiles(userDir, onChange) {
  let t = null;
  fs.watch(userDir, { recursive: true }, () => {
    clearTimeout(t);
    t = setTimeout(onChange, 150); // editors write in several steps
  });
}

// --- Writing (Settings, admin editor). Only these names, only inside user/. ---
const JSON_FILES = new Set(['config', 'layout', 'keybindings']);
const SAFE_NAME = /^[\w\- àâäéèêëîïôöùûüç]{1,40}$/i;

export function resolveUserFile(userDir, name) {
  if (JSON_FILES.has(name)) return { file: path.join(userDir, `${name}.json`), kind: 'json' };
  const [dir, base, extra] = String(name).split('/');
  if (extra === undefined && dir === 'audio-presets' && SAFE_NAME.test(base || '')) {
    return { file: path.join(userDir, 'audio-presets', `${base}.json`), kind: 'json' };
  }
  if (extra === undefined && dir === 'themes' && /\.css$/.test(base || '') && SAFE_NAME.test(base.slice(0, -4))) {
    return { file: path.join(userDir, 'themes', base), kind: 'css' };
  }
  throw new Error(`Fichier non autorisé : ${name}`);
}

function toJsonText(data) {
  const value = typeof data === 'string' ? JSON.parse(data) : data; // throws on invalid JSON text
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Le fichier doit contenir un objet JSON { … }');
  return JSON.stringify(value, null, 2) + '\n';
}

export function writeUserFile(userDir, name, data) {
  const { file, kind } = resolveUserFile(userDir, name);
  const text = kind === 'json' ? toJsonText(data) : String(data);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file); // atomic: the watcher never sees a half-written file
}

export function readUserFileText(userDir, name) {
  const { file } = resolveUserFile(userDir, name);
  try { return fs.readFileSync(file, 'utf8'); } catch { return ''; }
}

export function deleteUserFile(userDir, name) {
  if (!String(name).startsWith('audio-presets/')) throw new Error('Seuls les préréglages audio peuvent être supprimés');
  fs.rmSync(resolveUserFile(userDir, name).file, { force: true });
}

export function listUserFiles(userDir) {
  const list = (dir, ext) => {
    try { return fs.readdirSync(path.join(userDir, dir)).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length)).sort(); }
    catch { return []; }
  };
  return { themes: list('themes', '.css'), presets: list('audio-presets', '.json') };
}

// Settings reset: the three JSON files are renamed *.bak, so defaults apply and nothing is lost.
export function resetUserFiles(userDir) {
  for (const n of JSON_FILES) {
    const f = path.join(userDir, `${n}.json`);
    if (fs.existsSync(f)) fs.renameSync(f, `${f}.bak`);
  }
}

// First launch: copy the bundled defaults (settings, themes) without ever overwriting the user's files.
export function seedUserDir(defaultsDir, userDir) {
  fs.mkdirSync(userDir, { recursive: true });
  fs.cpSync(defaultsDir, userDir, { recursive: true, force: false, errorOnExist: false });
}
