// Library playlist endpoints of amp-api, as used by the web player (all checked against the live API).
import { all, am } from './client.js';
import { toPutBody } from '../lib/draft.js';
import { ADDED_DATE_QUERY, withAddedDate } from './library.js';

const P = '/v1/me/library/playlists';

export const get = async (id) => (await am(`${P}/${id}`))?.data?.[0];

// With the library-album dates when Apple accepts `include` here; plain tracks otherwise.
export async function tracks(id, onPage) {
  try {
    return (await all(`${P}/${id}/tracks`, { limit: 100, ...ADDED_DATE_QUERY }, onPage)).map(withAddedDate);
  } catch {
    return all(`${P}/${id}/tracks`, { limit: 100 }, onPage);
  }
}

export async function create(name, description = '', items = []) {
  const body = { attributes: { name, description } };
  if (items.length) body.relationships = { tracks: toPutBody(items) };
  return (await am(P, { method: 'POST', body }))?.data?.[0];
}

export const rename = (id, name) => am(`${P}/${id}`, { method: 'PATCH', body: { attributes: { name } } });
export const describe = (id, description) => am(`${P}/${id}`, { method: 'PATCH', body: { attributes: { description } } });
export const remove = (id) => am(`${P}/${id}`, { method: 'DELETE' });
export const addTracks = (id, items) => am(`${P}/${id}/tracks`, { method: 'POST', body: toPutBody(items) });

// Replaces the whole track list: the caller MUST have loaded every page first.
export const replaceTracks = (id, items) => am(`${P}/${id}/tracks`, { method: 'PUT', body: toPutBody(items) });
