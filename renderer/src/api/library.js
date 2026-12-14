import { all, am } from './client.js';

// Library songs carry no date of their own: Apple only dates the library album they belong to
// (the same source Cider uses). Requests add `include=albums`, then the date is copied onto the song.
export const ADDED_DATE_QUERY = { include: 'albums' };

export function withAddedDate({ id, type, attributes, relationships }) {
  const dateAdded = attributes?.dateAdded ?? relationships?.albums?.data?.[0]?.attributes?.dateAdded;
  return { id, type, attributes: dateAdded ? { ...attributes, dateAdded } : attributes };
}

export const songs = (onPage) => all('/v1/me/library/songs', { limit: 100, ...ADDED_DATE_QUERY }, onPage);

export const albums = (onPage) => all('/v1/me/library/albums', { limit: 100 }, onPage);

export const albumTracks = (id) => all(`/v1/me/library/albums/${id}/tracks`, { limit: 100 });

export const album = async (id) => (await am(`/v1/me/library/albums/${id}`))?.data?.[0];

// Deleted playlists still answer by id with an empty shell (no name): keep only real ones.
export async function playlists(onPage) {
  const list = await all('/v1/me/library/playlists', { limit: 100 }, onPage && ((p) => onPage(p.filter(isReal))));
  return list.filter(isReal);
}
const isReal = (p) => !!p.attributes?.name;

// Catalog songs/albums → library. ids: { songs: [...], albums: [...] }
export function addToLibrary(ids) {
  const query = {};
  for (const [type, list] of Object.entries(ids)) if (list?.length) query[`ids[${type}]`] = list.join(',');
  return am('/v1/me/library', { method: 'POST', query });
}

export const storefront = async () => (await am('/v1/me/storefront'))?.data?.[0]?.id;

export async function subscriptionActive() {
  const j = await am('/v1/me/account', { query: { meta: 'subscription' } });
  return j?.meta?.subscription?.active === true;
}

// Favorites (♥): write-only endpoint, same call as the web player (UpdateFavoritesIntent). ids are catalog ids.
export function setFavorite(type, ids, on) {
  return am('/v1/me/favorites', { method: on ? 'POST' : 'DELETE', query: { [`ids[${type}]`]: ids.join(',') } });
}

export const removeFromLibrary = (type, id) => am(`/v1/me/library/${type}/${id}`, { method: 'DELETE' });
