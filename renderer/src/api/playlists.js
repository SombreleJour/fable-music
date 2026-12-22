// Library playlist endpoints of amp-api, as used by the web player (all checked against the live API).
import { allOrEmpty, am } from './client.js';
import { toPutBody } from '../lib/draft.js';
import { ROOT, FOLDER_TYPE } from '../lib/folders.js';
import { withDateFallback, withAddedDate } from './library.js';

const P = '/v1/me/library/playlists';

export const get = async (id) => (await am(`${P}/${id}`))?.data?.[0];

// With the library-album dates when Apple accepts them here; plain tracks otherwise.
export const tracks = async (id, onPage) =>
  (await withDateFallback((query) => allOrEmpty(`${P}/${id}/tracks`, { limit: 100, ...query }, onPage))).map(withAddedDate);

// Cheap check for changes made elsewhere: the playlist itself and its number of tracks.
export async function peek(id) {
  const [meta, page] = await Promise.all([get(id), am(`${P}/${id}/tracks`, { query: { limit: 1 } }).catch(() => null)]);
  const a = meta?.attributes;
  return { meta, signature: JSON.stringify([a?.lastModifiedDate, a?.name, a?.description?.standard, page?.meta?.total]) };
}

// undefined when Apple does not say.
export const countTracks = async (id) => {
  try { return (await am(`${P}/${id}/tracks`, { query: { limit: 1 } }))?.meta?.total; } catch (e) {
    if (e.status === 404 && /no related resources/i.test(e.detail)) return 0;
    throw e;
  }
};

export async function create(name, description = '', items = [], parentId = ROOT) {
  const relationships = {};
  if (items.length) relationships.tracks = toPutBody(items);
  if (parentId !== ROOT) relationships.parent = { data: [{ id: parentId, type: FOLDER_TYPE }] };
  const body = { attributes: { name, description }, ...(Object.keys(relationships).length && { relationships }) };
  return (await am(P, { method: 'POST', body }))?.data?.[0];
}

export const rename = (id, name) => am(`${P}/${id}`, { method: 'PATCH', body: { attributes: { name } } });
export const describe = (id, description) => am(`${P}/${id}`, { method: 'PATCH', body: { attributes: { description } } });
export const remove = (id) => am(`${P}/${id}`, { method: 'DELETE' });
export const addTracks = (id, items) => am(`${P}/${id}/tracks`, { method: 'POST', body: toPutBody(items) });

// Replaces the whole track list: the caller MUST have loaded every page first.
export const replaceTracks = (id, items) => am(`${P}/${id}/tracks`, { method: 'PUT', body: toPutBody(items) });
