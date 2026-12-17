// The playlist menu, the same everywhere: "⋯" on its page, right click in the sidebar and on a folder page.
import { get } from 'svelte/store';
import * as pl from './api/playlists.js';
import {
  ask, toast, go, route, pinned, togglePin, unpin, reloadPlaylists, noteChange, touchPlaylist, touched,
} from './stores/app.js';
import { playNext, playLater } from './player/musickit.js';
import { addToPlaylist, newPlaylist, safe } from './actions.js';
import { moveTo, pickFolder } from './folderActions.js';
import { ROOT } from './lib/folders.js';
import { cleanMenu } from './lib/list.js';
import { tr, confirmT } from './i18n/index.js';

const background = () => reloadPlaylists().catch((e) => console.warn('[playlists] relecture impossible :', e.message));

const rename = safe(async (p) => {
  const name = await ask('Renommer la playlist', { value: p.attributes.name, placeholder: 'Nom de la playlist', confirm: 'Renommer' });
  if (!name || name === p.attributes.name) return;
  await pl.rename(p.id, name);
  noteChange(p.id, { name });
  touchPlaylist(p.id);
  toast('Playlist renommée');
});

const describe = safe(async (p) => {
  const old = (await pl.get(p.id))?.attributes?.description?.standard ?? '';
  const text = await ask('Modifier la description', { value: old, placeholder: 'Ajouter une description…', confirm: 'Valider', multiline: true });
  if (text === null || text === old) return;
  await pl.describe(p.id, text);
  touchPlaylist(p.id);
  toast('Description modifiée');
});

const remove = safe(async (p) => {
  if (!confirmT('Supprimer définitivement « {name} » ? Cette action ne peut pas être annulée.', { name: p.attributes.name })) return;
  touched.set({ id: p.id, deleted: true }); // an open page must not save its pending changes to it
  try { await pl.remove(p.id); } catch (e) {
    touched.set({ id: p.id, deleted: false });
    throw e;
  }
  unpin(p.id);
  noteChange(p.id, { deleted: true });
  toast('Playlist supprimée');
  const { name, params } = get(route);
  if (name === 'playlist' && params.id === p.id) go('library');
  background();
});

// page: given by the playlist's own page: { tracks, rename, describe } use what is on screen instead of asking Apple.
export function playlistMenu(p, page = null) {
  const { canEdit } = p.attributes;
  const tracks = page ? () => page.tracks : () => pl.tracks(p.id);
  const withTracks = (fn) => safe(async () => {
    const list = await tracks();
    if (!list.length) return toast('Cette playlist est vide.');
    return fn(list);
  });
  const none = page && !page.tracks.length;
  const inFolder = p.parentId && p.parentId !== ROOT;
  return cleanMenu([
    !page && { label: 'Ouvrir', action: () => go('playlist', { id: p.id }) },
    { label: 'Lire ensuite', action: withTracks(playNext), disabled: none },
    { label: 'Lire en dernier', action: withTracks(playLater), disabled: none },
    { separator: true },
    { label: get(pinned).includes(p.id) ? 'Désépingler' : '📌 Épingler', action: () => togglePin(p.id) },
    { label: 'Ajouter à une autre playlist…', action: withTracks(addToPlaylist), disabled: none },
    { label: 'Dupliquer la playlist…', action: safe(async () => {
      const copy = await newPlaylist(await tracks(), `${p.attributes.name} (copie)`);
      if (copy?.id) go('playlist', { id: copy.id });
    }) },
    { separator: true },
    { label: inFolder ? 'Déplacer vers un autre dossier…' : 'Ajouter à un dossier…', action: () => pickFolder(p) },
    inFolder && { label: 'Retirer du dossier', action: () => moveTo(p, ROOT) },
    canEdit && { separator: true },
    canEdit && { label: 'Renommer', action: page?.rename ?? (() => rename(p)) },
    canEdit && { label: 'Modifier la description', action: page?.describe ?? (() => describe(p)) },
    canEdit && { separator: true },
    canEdit && { label: 'Supprimer la playlist…', danger: true, action: () => remove(p) },
  ]);
}
