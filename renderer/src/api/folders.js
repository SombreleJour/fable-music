// Playlist folders on amp-api (checked live): create, rename, move and delete all work.
// Deleting a folder also deletes every playlist inside it.
import { allOrEmpty, am, AuthError } from './client.js';
import { ROOT, FOLDER_TYPE, reachesRoot } from '../lib/folders.js';

const F = '/v1/me/library/playlist-folders';
const parentBody = (id) => ({ data: [{ id, type: FOLDER_TYPE }] });
const parentIn = (x) => x?.relationships?.parent?.data?.[0]?.id ?? null;
const slim = (x, parentId) => ({ id: x.id, type: FOLDER_TYPE, attributes: x.attributes, parentId });

export async function create(name, parentId = ROOT) {
  const body = { attributes: { name }, relationships: { parent: parentBody(parentId) } };
  const made = (await am(F, { method: 'POST', body }))?.data?.[0];
  return made && slim({ ...made, attributes: { ...made.attributes, name } }, parentId);
}
export const rename = (id, name) => am(`${F}/${id}`, { method: 'PATCH', body: { attributes: { name } } });
export const remove = (id) => am(`${F}/${id}`, { method: 'DELETE' });

// item: a playlist or a folder; parentId: a folder id, or ROOT to take it out of its folder.
export function move(item, parentId) {
  const kind = item.type === FOLDER_TYPE ? 'playlist-folders' : 'playlists';
  return am(`/v1/me/library/${kind}/${item.id}/parent`, { method: 'PUT', body: parentBody(parentId) });
}

// One folder with its parent; null when it does not exist (deleted folders answer with no name, or an error).
export async function get(id) {
  const f = (await am(`${F}/${id}`, { query: { include: 'parent' } }))?.data?.[0];
  return f?.attributes?.name ? slim(f, parentIn(f)) : null;
}

// Reads every folder: down from the top level, then up from the playlists, since each source can miss some.
// Playlists come back with their parentId filled in. `complete` is false when Apple refused a read; `reliable` is
// false when the way from some playlist up to the top level is unknown: an apparently empty folder may then not be empty.
export async function readTree(playlists) {
  const folders = new Map();
  const parents = new Map();
  let complete = true;
  const attempt = async (what, fn) => {
    try { return await fn(); } catch (e) {
      if (e instanceof AuthError) throw e;
      complete = false;
      console.warn(`[dossiers] ${what} :`, e.message);
      return null;
    }
  };
  // One level at a time, its folders read together.
  for (let level = [ROOT]; level.length;) {
    const read = await Promise.all(level.map(async (id) => [
      id, await attempt('contenu illisible', () => allOrEmpty(`${F}/${id}/children`, { limit: 100 })),
    ]));
    level = [];
    for (const [id, kids] of read) {
      for (const k of kids || []) {
        parents.set(k.id, id);
        if (k.type !== FOLDER_TYPE || !k.attributes?.name || folders.has(k.id)) continue;
        folders.set(k.id, slim(k, id));
        level.push(k.id);
      }
    }
  }
  const placed = playlists.map((p) => ({ ...p, parentId: p.parentId ?? parents.get(p.id) ?? ROOT }));
  const tried = new Set(); // one attempt per folder, however many playlists it holds
  for (const p of placed) {
    for (let id = p.parentId; id && id !== ROOT && !folders.has(id) && !tried.has(id);) {
      tried.add(id);
      const f = await attempt('dossier illisible', () => get(id));
      if (!f) break;
      folders.set(id, f);
      id = f.parentId;
    }
  }
  const known = [...folders.values()];
  const reliable = playlists.every((p) => (p.parentId ? reachesRoot(known, p.parentId) : complete));
  return { folders: known, playlists: placed, complete, reliable };
}
