// Actions shared by every track list (library, search, album, playlist), modeled on Apple Music's "⋯" menu.
import { get } from 'svelte/store';
import * as pl from './api/playlists.js';
import * as library from './api/library.js';
import * as catalog from './api/catalog.js';
import { ask, pickPlaylist, toast, reloadPlaylists, touchPlaylist, noteChange, go, storefront, librarySongs, popup } from './stores/app.js';
import { resolveSong, catalogIdOf, albumIdFromUrl } from './api/resolve.js';
import { playTracks, playNext, playLater } from './player/musickit.js';
import { plural } from './lib/format.js';
import { tr, confirmT } from './i18n/index.js';
import { shuffled, cleanMenu } from './lib/list.js';
import { ROOT } from './lib/folders.js';
import { markLibraryStale } from './stores/library.js';
import { inTurn, noteAdded } from './lib/playlistsync.js';

export const safe = (fn) => async (...args) => {
  try { return await fn(...args); } catch (e) { toast(e.message || String(e), 'error'); }
};

export const newPlaylist = safe(async (tracks = [], suggestedName = '', parentId = ROOT) => {
  const name = await ask('Nouvelle playlist', { value: suggestedName, placeholder: 'Nom de la playlist', confirm: 'Créer' });
  if (!name) return null;
  const created = await pl.create(name, '', tracks, parentId);
  if (created) noteChange(created.id, { added: { ...created, attributes: { canEdit: true, ...created.attributes, name }, parentId }, parentId });
  toast(tracks.length
    ? tr('Playlist « {name} » créée avec {count}', { name, count: plural(tracks.length, 'morceau', 'morceaux') })
    : tr('Playlist « {name} » créée', { name }));
  await reloadPlaylists();
  return created;
});

export const addToPlaylist = safe(async (tracks) => {
  const target = await pickPlaylist(tr('Ajouter {count} à…', { count: plural(tracks.length, 'morceau', 'morceaux') }));
  if (!target) return;
  if (target.create) return newPlaylist(tracks);
  // Never while that playlist is being saved: the save replaces the whole list.
  await inTurn(target.id, async () => {
    const total = await pl.countTracks(target.id).catch(() => undefined);
    await pl.addTracks(target.id, tracks);
    noteAdded(target.id, tracks, total);
  });
  touchPlaylist(target.id);
  toast(tr('{count} à « {name} »', { count: plural(tracks.length, 'morceau ajouté', 'morceaux ajoutés'), name: target.attributes.name }));
});

export const addCatalogToLibrary = safe(async (tracks) => {
  const songs = tracks.filter((t) => t.type === 'songs').map((t) => t.id);
  const albums = tracks.filter((t) => t.type === 'albums').map((t) => t.id);
  await library.addToLibrary({ songs, albums });
  markLibraryStale();
  toast('Ajouté à la bibliothèque');
});

const removeFromLibrary = safe(async (tracks) => {
  if (!confirmT('Supprimer {count} de ta bibliothèque ? Ils disparaîtront aussi de tes playlists, sur tous tes appareils.', { count: plural(tracks.length, 'morceau', 'morceaux') })) return;
  const gone = new Set();
  try {
    for (const t of tracks) {
      await library.removeFromLibrary('songs', t.id).catch((e) => { if (e.status !== 404) throw e; }); // already gone
      gone.add(t.id);
    }
  } finally {
    // Cut short or not, the screen shows what was really removed.
    if (gone.size) {
      librarySongs.update((l) => l && l.filter((t) => !gone.has(t.id)));
      touchPlaylist();
    }
  }
  toast(tr('{count} de la bibliothèque', { count: plural(tracks.length, 'morceau supprimé', 'morceaux supprimés') }));
});

const catalogId = catalogIdOf;

const setFavorite = safe(async (tracks, on) => {
  const ids = tracks.map(catalogId).filter(Boolean);
  if (!ids.length) return toast('Ces morceaux ne sont pas dans le catalogue Apple Music.', 'error');
  await library.setFavorite('songs', ids, on);
  toast(on ? 'Ajouté aux favoris ♥' : 'Retiré des favoris');
});

// Album page of any song (catalog, library, now playing).
export const openAlbum = safe(async (t) => {
  const fromUrl = albumIdFromUrl(t.attributes?.url);
  if (fromUrl) return go('album', { id: fromUrl });
  const { album } = await resolveSong(t);
  if (!album) return toast('Album introuvable', 'error');
  go('album', album.library ? { id: album.id, library: true } : { id: album.id });
});

// Artist page; several artists → a small menu at the click; uploaded songs → search by name.
export const openArtist = safe(async (t, e) => {
  const { artists } = await resolveSong(t);
  const known = artists.filter((a) => a.id);
  if (known.length === 1) return go('artist', { id: known[0].id });
  if (known.length > 1) {
    return popup.set({
      x: e?.clientX ?? 200,
      y: e?.clientY ?? 200,
      items: known.map((a) => ({ label: a.name, action: () => go('artist', { id: a.id }) })),
    });
  }
  go('search', { term: t.attributes?.artistName || '' });
});

const copyLink = safe(async (t) => {
  let url = t.attributes?.url;
  if (!url && catalogId(t)) url = (await catalog.song(get(storefront), catalogId(t)))?.attributes?.url;
  if (!url) return toast('Ce morceau n’a pas de lien public.', 'error');
  await navigator.clipboard.writeText(url);
  toast('Lien copié');
});

export const playShuffled = safe((tracks) => playTracks(shuffled(tracks)));

// `extra`: entries appended by the view (playlist editing).
export function trackMenu(tracks, extra = []) {
  const one = tracks.length === 1 ? tracks[0] : null;
  const catalogSongs = tracks.filter((t) => t.type === 'songs');
  const librarySongsSel = tracks.filter((t) => t.type === 'library-songs');
  const favorable = tracks.some(catalogId);
  return cleanMenu([
    { label: tracks.length > 1 ? tr('Lire les {n} morceaux', { n: tracks.length }) : 'Lire', action: safe(() => playTracks(tracks)) },
    tracks.length > 1 && { label: 'Lire en aléatoire', action: () => playShuffled(tracks) },
    { label: 'Lire ensuite', action: safe(() => playNext(tracks)) },
    { label: 'Lire en dernier', action: safe(() => playLater(tracks)) },
    { separator: true },
    { label: 'Ajouter à une playlist…', action: () => addToPlaylist(tracks) },
    catalogSongs.length && { label: 'Ajouter à la bibliothèque', action: () => addCatalogToLibrary(catalogSongs) },
    { separator: true },
    favorable && { label: '♥ Favori', action: () => setFavorite(tracks, true) },
    favorable && { label: 'Retirer des favoris', action: () => setFavorite(tracks, false) },
    { separator: true },
    one && { label: 'Aller à l’album', action: () => openAlbum(one) },
    one?.attributes?.artistName && { label: 'Aller à l’artiste', action: () => openArtist(one) },
    one && { label: 'Copier le lien', action: () => copyLink(one) },
    { separator: true },
    ...extra,
    { separator: true },
    librarySongsSel.length && { label: 'Supprimer de la bibliothèque…', danger: true, action: () => removeFromLibrary(librarySongsSel) },
  ]);
}
