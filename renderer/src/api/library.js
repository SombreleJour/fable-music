import { all, am, AuthError, TimeoutError } from './client.js';

// Library songs carry no date of their own: Apple only dates the library album they belong to
// (the same source Cider uses). The album is included, reduced to that one date (sparse fieldset):
// a full album per song made each page several times heavier and the parsing stalled playback.
// Variants are tried in order, down to plain songs without dates, if Apple refuses one.
const ADDED_DATE_QUERIES = [
  { include: 'albums', 'fields[library-albums]': 'dateAdded' },
  { include: 'albums' },
  {},
];

// Calls fetchWith(query) with each variant until Apple accepts one; a lost session (401) or a timeout is not retried.
export async function withDateFallback(fetchWith) {
  let lastError;
  for (const query of ADDED_DATE_QUERIES) {
    try { return await fetchWith(query); } catch (e) {
      if (e instanceof AuthError || e instanceof TimeoutError) throw e;
      lastError = e;
    }
  }
  throw lastError;
}

export function withAddedDate({ id, type, attributes, relationships }) {
  const dateAdded = attributes?.dateAdded ?? relationships?.albums?.data?.[0]?.attributes?.dateAdded;
  return { id, type, attributes: dateAdded ? { ...attributes, dateAdded } : attributes };
}


export const albums = (onPage) => all('/v1/me/library/albums', { limit: 100 }, onPage);

export const albumTracks = (id) => all(`/v1/me/library/albums/${id}/tracks`, { limit: 100 });

export const album = async (id) => (await am(`/v1/me/library/albums/${id}`))?.data?.[0];

// Deleted playlists still answer by id with an empty shell (no name): keep only real ones.
// parentId: the folder holding the playlist, null when Apple does not say.
export async function playlists(onPage) {
  const read = (query) => all('/v1/me/library/playlists', { limit: 100, ...query }, onPage && ((p) => onPage(p.filter(isReal))));
  let list;
  try { list = await read({ include: 'parent' }); } catch (e) {
    if (e instanceof AuthError || e instanceof TimeoutError) throw e;
    list = await read({});
  }
  return list.filter(isReal).map(({ relationships, ...p }) => ({ ...p, parentId: relationships?.parent?.data?.[0]?.id ?? null }));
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
