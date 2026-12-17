// Actions on playlist folders, shared by the sidebar and the folder page.
import { get } from 'svelte/store';
import * as api from './api/folders.js';
import * as library from './api/library.js';
import { ROOT, FOLDER_TYPE, contents, canMove, pathOf, isClear } from './lib/folders.js';
import {
  ask, choose, pickMany, toast, folders, playlists, reloadPlaylists, noteChange, forgetMove, withRecent, touched, unpin, route, go,
} from './stores/app.js';
import { safe, newPlaylist } from './actions.js';
import { plural } from './lib/format.js';
import { cleanMenu } from './lib/list.js';
import { tr, confirmT } from './i18n/index.js';

const nameOf = (id) => get(folders).find((f) => f.id === id)?.attributes.name ?? '';
const background = () => reloadPlaylists().catch((e) => console.warn('[playlists] relecture impossible :', e.message));

export const createPlaylistIn = async (parentId = ROOT) => {
  const p = await newPlaylist([], '', parentId);
  if (p?.id) go('playlist', { id: p.id });
};

export const createFolder = safe(async (parentId = ROOT) => {
  const name = await ask('Nouveau dossier', { placeholder: 'Nom du dossier', confirm: 'Créer' });
  if (!name) return null;
  const made = await api.create(name, parentId);
  if (made) noteChange(made.id, { added: made });
  toast(tr('Dossier « {name} » créé', { name }));
  background();
  return made;
});

export const renameFolder = safe(async (folder, name) => {
  name ??= await ask('Renommer le dossier', { value: folder.attributes.name, placeholder: 'Nom du dossier', confirm: 'Renommer' });
  if (!name || name === folder.attributes.name) return;
  await api.rename(folder.id, name);
  noteChange(folder.id, { name });
  toast('Dossier renommé');
});

// item: a playlist or a folder. Shown at once, put back if Apple refuses.
async function moveOne(item, target) {
  if (!canMove(get(folders), item, target)) return false;
  noteChange(item.id, { parentId: target });
  try {
    await api.move(item, target);
  } catch (e) {
    forgetMove(item); // cut short, it may still have been applied: the read below tells
    background();
    throw e;
  }
  return true;
}

export const moveTo = safe(async (item, target) => {
  if (!(await moveOne(item, target))) return;
  const name = item.attributes.name;
  toast(target === ROOT ? tr('« {name} » sorti du dossier', { name }) : tr('« {name} » rangé dans « {folder} »', { name, folder: nameOf(target) }));
});

export async function pickFolder(item) {
  const all = get(folders);
  const targets = [
    { label: tr('＋ Nouveau dossier…'), value: 'new' },
    { label: tr('Hors de tout dossier'), value: ROOT },
    ...all.map((f) => ({ label: pathOf(all, f.id), value: f.id })),
  ].filter((o) => o.value === 'new' || canMove(all, item, o.value));
  const target = await choose(tr('Déplacer « {name} » vers…', { name: item.attributes.name }), targets);
  const id = target === 'new' ? (await createFolder())?.id : target;
  if (id) await moveTo(item, id);
}

// Every playlist with a checkbox, ticked when it is in this folder: adds and removes in one go.
export const manageFolder = safe(async (folder) => {
  const all = get(folders);
  const lists = get(playlists);
  const isIn = (p) => p.parentId === folder.id;
  const chosen = await pickMany(tr('Playlists de « {name} »', { name: folder.attributes.name }), lists.map((p) => ({
    label: p.attributes.name,
    value: p.id,
    checked: isIn(p),
    hint: !isIn(p) && all.some((f) => f.id === p.parentId) ? pathOf(all, p.parentId) : '',
  })));
  if (!chosen) return;
  let n = 0;
  for (const p of lists) {
    if (chosen.includes(p.id) !== isIn(p) && (await moveOne(p, isIn(p) ? ROOT : folder.id))) n += 1;
  }
  if (n) toast(tr('Dossier mis à jour : {count}', { count: plural(n, 'playlist déplacée', 'playlists déplacées') }));
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// True once Apple itself says that everything is where it should be, see isClear.
async function confirmedClear(folderId, expected) {
  const subs = expected.placed.filter((x) => x.type === FOLDER_TYPE);
  for (let i = 0; i < 10; i++) {
    const list = await library.playlists();
    const now = await Promise.all(subs.map((f) => api.get(f.id)));
    if (isClear(folderId, expected, list, now.filter(Boolean))) return true;
    await wait(1500);
  }
  return false;
}

// "3 playlists et 1 sous-dossier"
function describe({ folders: subs, playlists: lists }) {
  const a = plural(lists.length, 'playlist', 'playlists');
  const b = plural(subs.length, 'sous-dossier', 'sous-dossiers');
  return !subs.length ? a : !lists.length ? b : tr('{a} et {b}', { a, b });
}
const isEmpty = (c) => !c.folders.length && !c.playlists.length;
const askContent = (name, content) => choose(tr('Supprimer le dossier « {name} »', { name }), [
  { label: tr('Remonter le contenu d’un niveau, puis supprimer le dossier'), value: 'up' },
  { label: tr('Tout supprimer, contenu compris…'), value: 'all', danger: true },
], { text: tr('Il contient {count}. Que veux-tu en faire ?', { count: describe(content) }) });

// Deleting a folder deletes its playlists on Apple's side: offer to move them up first.
// The question is asked at once from what the screen shows, while Apple's own view is being read; nothing is sent
// before that view has arrived, and it has the last word.
export const deleteFolder = safe(async (folder) => {
  const name = folder.attributes.name;
  const up = folder.parentId || ROOT;
  const onScreen = contents(get(folders), get(playlists), folder.id);
  let settled = false;
  const reading = library.playlists().then(api.readTree).finally(() => { settled = true; });
  reading.catch(() => {}); // reported below, when awaited

  let answer = isEmpty(onScreen)
    ? confirmT('Supprimer le dossier vide « {name} » ?', { name }) && 'empty'
    : await askContent(name, onScreen);
  if (!answer) return;
  if (!settled) toast('Vérification du contenu auprès d’Apple…');
  const apple = await reading;
  // Unknown content is never treated as empty.
  if (!apple.reliable) return toast('Apple n’a pas donné le contenu de tous les dossiers : rien n’a été supprimé. Réessaie dans un instant.', 'error');

  // Both views together: they differ for a few seconds after a move, and a playlist seen in either would be lost.
  const current = withRecent(apple.folders, apple.playlists);
  const views = [contents(current.folders, current.playlists, folder.id), onScreen];
  const union = (kind) => [...new Map(views.flatMap((v) => v[kind]).map((x) => [x.id, x])).values()];
  const direct = new Set(views.flatMap((v) => [...v.folders, ...v.playlists]).filter((x) => x.parentId === folder.id).map((x) => x.id));
  const inside = { folders: union('folders'), playlists: union('playlists') };
  // Just filed elsewhere from this app, but still in this folder for Apple: neither moved nor hidden, only awaited.
  const ids = new Set([...inside.folders, ...inside.playlists].map((x) => x.id));
  const stale = contents(apple.folders, apple.playlists, folder.id);
  const staleIds = new Set([...stale.folders, ...stale.playlists].map((x) => x.id));
  const leaving = [...current.folders, ...current.playlists].filter((x) => staleIds.has(x.id) && !ids.has(x.id));
  let moved = [];

  if (!isEmpty(inside)) {
    if (answer === 'empty') answer = await askContent(name, inside); // looked empty on screen, but is not
    if (!answer) return;
    if (answer === 'up') {
      moved = [...inside.folders, ...inside.playlists].filter((x) => direct.has(x.id)).map((x) => ({ ...x, parentId: up }));
      for (const item of moved) await api.move(item, up);
      toast('Contenu remonté, vérification auprès d’Apple…');
      inside.playlists = [];
      inside.folders = [];
    } else if (!confirmT('Supprimer définitivement « {name} » et {count} ? Cette action ne peut pas être annulée.', { name, count: describe(inside) })) return;
  }

  const doomed = inside.playlists.map((x) => x.id);
  const placed = [...moved, ...leaving];
  if (placed.length) {
    if (!moved.length) toast('Vérification du contenu auprès d’Apple…');
    const confirmed = await confirmedClear(folder.id, { placed, doomed });
    background(); // the screen follows what Apple says, not what was asked
    if (!confirmed) {
      return toast(tr('Apple n’a pas encore confirmé le déplacement : le dossier « {name} » est conservé. Réessaie dans un instant.', { name }), 'error');
    }
    for (const x of moved) noteChange(x.id, { parentId: up });
  }

  // An open page must not save its pending changes to a playlist being deleted.
  const tellPage = (deleted) => { for (const id of doomed) touched.set({ id, deleted }); };
  tellPage(true);
  try { await api.remove(folder.id); } catch (e) {
    tellPage(false);
    throw e;
  }
  for (const x of [folder, ...inside.folders, ...inside.playlists]) {
    noteChange(x.id, { deleted: true });
    if (x.type !== FOLDER_TYPE) unpin(x.id);
  }
  toast('Dossier supprimé');
  const { name: page, params } = get(route);
  if ([folder, ...inside.folders, ...inside.playlists].some((x) => x.id === params.id) && (page === 'folder' || page === 'playlist')) go('library', { tab: 'songs' });
});

// onPage: opened from the folder's own page.
export const folderMenu = (folder, onPage = false) => cleanMenu([
  !onPage && { label: 'Ouvrir', action: () => go('folder', { id: folder.id }) },
  { label: 'Ajouter ou retirer des playlists…', action: () => manageFolder(folder) },
  { label: 'Nouvelle playlist dans ce dossier…', action: () => createPlaylistIn(folder.id) },
  { label: 'Nouveau sous-dossier…', action: () => createFolder(folder.id) },
  { separator: true },
  { label: 'Renommer…', action: () => renameFolder(folder) },
  { label: 'Déplacer vers…', action: () => pickFolder(folder) },
  { separator: true },
  { label: 'Supprimer le dossier…', danger: true, action: () => deleteFolder(folder) },
]);
