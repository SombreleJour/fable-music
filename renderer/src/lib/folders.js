// Playlist folders as pure functions. A playlist or a folder knows its place through `parentId`.

export const ROOT = 'p.playlistsroot'; // Apple's id for the top level
export const FOLDER_TYPE = 'library-playlist-folders';

// Nested view: { folders: [{ folder, folders, playlists }], playlists }. Apple's order is kept.
// Anything whose folder is unknown (or caught in a loop) shows at the top level: nothing ever disappears.
export function buildTree(folders, playlists) {
  const nodes = new Map(folders.map((f) => [f.id, { folder: f, folders: [], playlists: [] }]));
  const root = { folder: null, folders: [], playlists: [] };
  for (const f of folders) {
    const safe = nodes.has(f.parentId) && !ancestors(folders, f.id).includes(f.id);
    (safe ? nodes.get(f.parentId) : root).folders.push(nodes.get(f.id));
  }
  for (const p of playlists) (nodes.get(p.parentId) || root).playlists.push(p);
  return root;
}

// Folder ids above `id`, nearest first. A loop stops at the first repeated id.
export function ancestors(folders, id) {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const out = [];
  for (let p = byId.get(id)?.parentId; byId.has(p) && !out.includes(p); p = byId.get(p).parentId) out.push(p);
  return out;
}

// True when every step from this place up to the top level is known.
export function reachesRoot(folders, id) {
  if (id === ROOT) return true;
  const top = ancestors(folders, id).at(-1) ?? id;
  return folders.find((f) => f.id === top)?.parentId === ROOT;
}

// Everything inside a folder, at any depth.
export function contents(folders, playlists, id) {
  const inside = (x) => x.parentId === id || ancestors(folders, x.parentId).includes(id);
  return { folders: folders.filter((f) => f.id !== id && inside(f)), playlists: playlists.filter(inside) };
}

// Can the folder be deleted without losing anything? playlists, folders: what Apple says now.
// placed: items that must be exactly where their parentId says; doomed: ids of the playlists to delete with the folder.
export function isClear(folderId, { placed, doomed = [] }, playlists, folders) {
  const now = new Map([...playlists, ...folders].map((x) => [x.id, x.parentId]));
  return playlists.some((p) => p.parentId) // "unknown" never counts as "moved out"
    && placed.every((x) => now.get(x.id) === x.parentId)
    && !playlists.some((p) => p.parentId === folderId && !doomed.includes(p.id));
}

const parentOf = (x) => x.parentId || ROOT;

export function canMove(folders, item, target) {
  if (!item || !target || parentOf(item) === target) return false;
  if (item.type !== FOLDER_TYPE) return true;
  return item.id !== target && !ancestors(folders, target).includes(item.id);
}

// "Parent / Child", to tell apart folders with the same name.
export function pathOf(folders, id) {
  const name = (x) => folders.find((f) => f.id === x)?.attributes?.name ?? '';
  return [...ancestors(folders, id).reverse(), id].map(name).join(' / ');
}

// Apple's order is roughly alphabetical, with symbols and digits at the end: a new item waits for Apple's own
// placing right after the last name that comes before it.
const byName = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
const startsWithLetter = (x) => /^\p{L}/u.test(x.attributes?.name ?? '');
function insertByName(list, item) {
  if (!startsWithLetter(item)) return [...list, item];
  const i = list.findLastIndex((x) => startsWithLetter(x) && byName.compare(x.attributes.name, item.attributes.name) <= 0);
  return i < 0 ? [item, ...list] : list.toSpliced(i + 1, 0, item);
}

// Apple takes a few seconds to show a write. `recent` (id → { parentId, name, added, deleted, until }) is what this
// app just did: it wins over what Apple returns until it expires.
export function remember(recent, id, change, now, keepMs = 60_000) {
  // Expired entries go first: merging into one would bring an old name or place back.
  for (const [key, r] of recent) if (r.until <= now) recent.delete(key);
  recent.set(id, { ...recent.get(id), ...change, until: now + keepMs });
}
export function applyRecent(folders, playlists, recent, now) {
  const live = [...recent].filter(([, r]) => r.until > now);
  const changes = new Map(live);
  const patch = (x) => {
    const r = changes.get(x.id);
    if (!r) return x;
    return {
      ...x,
      parentId: r.parentId ?? x.parentId,
      attributes: r.name ? { ...x.attributes, name: r.name } : x.attributes,
    };
  };
  const merge = (list, isFolder) => {
    const known = new Set(list.map((x) => x.id));
    const added = live.flatMap(([id, r]) => (r.added && !known.has(id) && (r.added.type === FOLDER_TYPE) === isFolder ? [r.added] : []));
    return added.reduce(insertByName, list).filter((x) => !changes.get(x.id)?.deleted).map(patch);
  };
  return { folders: merge(folders, true), playlists: merge(playlists, false) };
}
