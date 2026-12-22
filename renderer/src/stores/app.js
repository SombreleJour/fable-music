import { writable, get } from 'svelte/store';
import { DEFAULTS, deepMerge, nextZoom } from '../lib/config.js';
import * as library from '../api/library.js';
import { readTree } from '../api/folders.js';
import { applyRecent, remember } from '../lib/folders.js';
import { tr } from '../i18n/index.js';

export const route = writable({ name: 'new', params: {} });

// Navigation history for the ← button, Ctrl+Z and the mouse back button.
const history = [];
export const canGoBack = writable(false);
const sameRoute = (a, b) => a.name === b.name && JSON.stringify(a.params) === JSON.stringify(b.params);
export function go(name, params = {}) {
  const next = { name, params };
  const cur = get(route);
  if (sameRoute(cur, next)) return;
  history.push(cur);
  if (history.length > 50) history.shift();
  canGoBack.set(true);
  route.set(next);
}
export function back() {
  const prev = history.pop();
  canGoBack.set(history.length > 0);
  if (prev) route.set(prev);
}

export const prefs = writable(DEFAULTS);
export const userFileErrors = writable([]);
export const storefront = writable('fr');
export const playlists = writable([]);

export async function loadPrefs() {
  const f = await window.app.userFiles();
  prefs.set({
    config: deepMerge(DEFAULTS.config, f.config),
    layout: deepMerge(DEFAULTS.layout, f.layout),
    keybindings: deepMerge(DEFAULTS.keybindings, f.keybindings),
    themeCss: f.themeCss,
  });
  userFileErrors.set(f.errors);
}

// Settings write the user's own file (not the merged defaults), patched key by key.
// The change comes back through the file watcher, which reloads prefs.
let selfWriteUntil = 0;
export const isSelfWrite = () => Date.now() < selfWriteUntil;
export async function patchUserFile(name, patch) {
  let current = null;
  try { current = JSON.parse((await window.app.userRead(name)) || '{}'); } catch { /* refused below */ }
  // Writing over a file with a typo would erase everything the user put in it.
  if (!current || typeof current !== 'object' || Array.isArray(current)) {
    toast(tr('{file} contient une erreur : corrige-le dans Réglages avancés. Rien n’a été modifié.', { file: `${name}.json` }), 'error');
    return;
  }
  selfWriteUntil = Date.now() + 1500;
  await window.app.userWrite(name, deepMerge(current, patch));
}

// Zoom (Ctrl +/−/0 and Settings), remembered between launches.
export const zoom = writable(1);
export async function setZoom(z, announce = true) {
  zoom.set(z);
  window.app.setZoom(z);
  await window.app.cacheSet('zoom', z);
  if (announce) toast(tr('Zoom {p} %', { p: Math.round(z * 100) }));
}
export const stepZoom = (dir) => setZoom(nextZoom(get(zoom), dir));

export const folders = writable([]); // playlist folders: [{ id, type, attributes, parentId }]

const recent = new Map(); // what this app just changed, see applyRecent
export const withRecent = (f, p) => applyRecent(f, p, recent, Date.now());
function show(f, p) {
  const next = withRecent(f, p);
  folders.set(next.folders);
  playlists.set(next.playlists);
}
// Shown at once, before Apple reflects it. change: { parentId } | { name } | { added } | { deleted }.
export function noteChange(id, change) {
  remember(recent, id, change, Date.now());
  show(get(folders), get(playlists));
}
// A move Apple refused or did not confirm in time: back to its place on screen, and the next read decides.
export function forgetMove(item) {
  remember(recent, item.id, { parentId: undefined }, Date.now());
  const put = (list) => list.map((x) => (x.id === item.id ? { ...x, parentId: item.parentId } : x));
  folders.update(put);
  playlists.update(put);
}

const FOLDERS_WAIT_MS = 5_000; // start-up does not wait longer for slow folders: they appear once read
let lastRead = 0;
export async function reloadPlaylists() {
  const mine = ++lastRead;
  const first = !get(playlists).length; // later reads replace the list in one go, without flicker
  const list = await library.playlists(first ? (p) => playlists.set(p) : undefined);
  const placing = placeInFolders(list, mine);
  if (!first) return placing;
  if (mine === lastRead) show(get(folders), list);
  placing.catch((e) => console.warn('[dossiers] lecture impossible :', e.message)); // it may fail after the wait
  await Promise.race([placing, new Promise((r) => setTimeout(r, FOLDERS_WAIT_MS))]);
}
async function placeInFolders(list, mine) {
  const tree = await readTree(list);
  if (mine !== lastRead) return; // a newer read is on its way
  // A refused read must not make folders vanish from the screen.
  const missing = tree.complete ? [] : get(folders).filter((f) => !tree.folders.some((x) => x.id === f.id));
  show([...tree.folders, ...missing], tree.playlists);
}

// Tells an open playlist page that it changed (id, or null for "any playlist"); deleted: it is being deleted.
export const touched = writable({ id: undefined });
export const touchPlaylist = (id = null) => touched.set({ id });

export const editablePlaylists = () => get(playlists).filter((p) => p.attributes?.canEdit);

// Toasts
export const toasts = writable([]);
let toastId = 0;
export function toast(text, kind = 'info') {
  const id = ++toastId;
  toasts.update((t) => [...t, { id, text: tr(text), kind }]);
  setTimeout(() => toasts.update((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3500);
}

// Dialogs (Electron has no window.prompt): ask() and pickPlaylist() resolve with the answer or null.
export const dialog = writable(null);
// multiline: a text area, which may be left empty (resolves with '').
export function ask(title, { value = '', placeholder = '', confirm = 'Valider', multiline = false } = {}) {
  return new Promise((resolve) => dialog.set({ kind: 'ask', title, value, placeholder, confirm, multiline, resolve }));
}
export function pickPlaylist(title = 'Ajouter à une playlist') {
  return new Promise((resolve) => dialog.set({ kind: 'pick', title, resolve }));
}
// options: [{ label (already translated), value, danger }]
export function choose(title, options, { text = '' } = {}) {
  return new Promise((resolve) => dialog.set({ kind: 'choose', title, text, options, resolve }));
}
// options: [{ label, value, checked, hint }]; resolves with the ticked values, or null when cancelled.
export function pickMany(title, options) {
  return new Promise((resolve) => dialog.set({ kind: 'many', title, options, resolve }));
}
export function closeDialog(answer) {
  get(dialog)?.resolve(answer ?? null);
  dialog.set(null);
}

// The active view registers its keyboard actions here (selection, undo, remove…).
export const viewKeys = { handler: null };

// Library songs, shared by the Library view and the actions that change the library.
export const librarySongs = writable(null);

// Pinned playlists (ids, in pin order), kept in client/.data/cache/.
export const pinned = writable([]);
export async function loadPinned() {
  pinned.set((await window.app.cacheGet('pinned-playlists')) || []);
}
export function togglePin(id) {
  pinned.update((list) => {
    const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    window.app.cacheSet('pinned-playlists', next);
    return next;
  });
}
export function unpin(id) {
  if (get(pinned).includes(id)) togglePin(id);
}

// One shared floating menu (artist picker, Options…).
export const popup = writable(null);
