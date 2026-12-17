// Playlist editing as pure functions: the screen shows the draft, Apple receives one PUT of the whole list.
// Items carry a unique `key` (a playlist may hold the same song twice), plus Apple's `id` and `type`.

const HISTORY = 100;

export function withKeys(tracks) {
  return tracks.map((t, i) => ({ ...t, key: `${t.id}#${i}` }));
}

// Fresh list from Apple, reusing the keys already on screen so the selection and scroll position survive.
let added = 0;
export function mergeKeys(shown, fresh) {
  const free = new Map();
  for (const t of shown) free.set(t.id, [...(free.get(t.id) || []), t.key]);
  return fresh.map((t) => ({ ...t, key: free.get(t.id)?.shift() ?? `${t.id}#+${++added}` }));
}

export function createDraft(items) {
  return { items, past: [], future: [] };
}

function commit(d, items) {
  return { items, past: [...d.past, d.items].slice(-HISTORY), future: [] };
}

export function removeKeys(d, keys) {
  return commit(d, d.items.filter((t) => !keys.has(t.key)));
}

// Moves the selected items, keeping their relative order, so they land before the item now at `toIndex`.
export function moveKeys(d, keys, toIndex) {
  const moving = d.items.filter((t) => keys.has(t.key));
  if (!moving.length) return d;
  const before = d.items.slice(0, toIndex).filter((t) => !keys.has(t.key)).length;
  const rest = d.items.filter((t) => !keys.has(t.key));
  const items = [...rest.slice(0, before), ...moving, ...rest.slice(before)];
  return sameOrder(items, d.items) ? d : commit(d, items);
}

export const toTop = (d, keys) => moveKeys(d, keys, 0);
export const toBottom = (d, keys) => moveKeys(d, keys, d.items.length);

export function replaceItems(d, items) {
  return commit(d, items);
}

export function undo(d) {
  if (!d.past.length) return d;
  return { items: d.past.at(-1), past: d.past.slice(0, -1), future: [d.items, ...d.future] };
}

export function redo(d) {
  if (!d.future.length) return d;
  return { items: d.future[0], past: [...d.past, d.items], future: d.future.slice(1) };
}

export function sameOrder(a, b) {
  return a.length === b.length && a.every((t, i) => t.key === b[i].key);
}

export function toPutBody(items) {
  return { data: items.map((t) => ({ id: t.id, type: t.type })) };
}
