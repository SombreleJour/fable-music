// Saving a playlist sends Apple the whole list. These helpers keep that from erasing what was changed elsewhere:
// another device, another page of the app, or Apple itself.
import { mergeKeys, sameOrder } from './draft.js';

// A library song and its catalog twin are the same track.
export const trackKey = (t) => t.attributes?.playParams?.catalogId || t.id;
export const sameTracks = (a, b) => a.length === b.length && a.every((t, i) => trackKey(t) === trackKey(b[i]));

// For a few seconds after a write, Apple may still answer with the list from before it.
const LAG_MS = 20_000;
const ADDED_MS = 60_000;

// What this app just did to each playlist: kept here, not in the page, which may be closed and opened again.
const writes = new Map(); // id → [{ at, before, removed, added }]
const expected = new Map(); // id → { count, until }: number of tracks Apple must show after an addition

const bag = (keys) => {
  const m = new Map();
  for (const k of keys) m.set(k, (m.get(k) || 0) + 1);
  return m;
};
function take(m, k) {
  const n = m.get(k) || 0;
  if (n) m.set(k, n - 1);
  return n > 0;
}
function minus(a, b) {
  const drop = bag(b.map(trackKey));
  return a.map(trackKey).filter((k) => !take(drop, k));
}

const recentWrites = (id, now) => (writes.get(id) || []).filter((w) => now - w.at < LAG_MS);

export function noteWrite(id, before, after, now = Date.now()) {
  writes.set(id, [...recentWrites(id, now), { at: now, before, removed: minus(before, after), added: minus(after, before) }]);
  expected.delete(id); // it was checked just before writing
}

// Tracks added from another page of the app; total: number of tracks before, when known.
export function noteAdded(id, tracks, total, now = Date.now()) {
  const again = bag(tracks.map(trackKey)); // removed a moment ago, and wanted back
  // The earlier lists are forgotten: with the track back, Apple's list may be the same as one of them.
  writes.set(id, recentWrites(id, now).map((w) => ({ ...w, before: null, removed: w.removed.filter((k) => !take(again, k)) })));
  if (Number.isFinite(total)) expected.set(id, { count: total + tracks.length, until: now + ADDED_MS });
}

// True while Apple has not shown an addition made from the app: writing now would erase it.
export function awaitsAddition(id, list, now = Date.now()) {
  const e = expected.get(id);
  return !!e && e.until > now && list.length < e.count;
}

// True when Apple's answer is a list this app has just replaced.
export const isOldList = (id, fresh, now = Date.now()) => recentWrites(id, now).some((w) => w.before && sameTracks(w.before, fresh));

// base: the last list known to be Apple's; fresh: what Apple has now; draft: the list on screen.
// Returns the draft with what was added or removed elsewhere, and the new base. When both sides moved tracks, the
// order on screen wins.
export function mergeRemote(id, base, fresh, draft, now = Date.now()) {
  if (isOldList(id, fresh, now)) return { items: draft, saved: base, changed: false };
  const recent = recentWrites(id, now);
  const justRemoved = bag(recent.flatMap((w) => w.removed));
  const justAdded = bag(recent.flatMap((w) => w.added));
  const keyed = mergeKeys(base, fresh);
  const inBase = new Set(base.map((t) => t.key));
  const inFresh = new Set(keyed.map((t) => t.key));
  const late = new Set(keyed.filter((t) => !inBase.has(t.key) && take(justRemoved, trackKey(t))).map((t) => t.key));
  const remote = keyed.filter((t) => !late.has(t.key));
  const added = new Set(remote.filter((t) => !inBase.has(t.key)).map((t) => t.key));
  const gone = new Set(base.filter((t) => !inFresh.has(t.key) && !take(justAdded, trackKey(t))).map((t) => t.key));

  // Only removals on screen: Apple's order is kept, unless it may still be the one from before our last write.
  const onScreen = new Set(draft.map((t) => t.key));
  if (!recent.length && sameOrder(draft, base.filter((t) => onScreen.has(t.key)))) {
    const items = remote.filter((t) => added.has(t.key) || onScreen.has(t.key));
    return { items, saved: remote, changed: !sameOrder(remote, base) };
  }
  // Each addition goes after the track that precedes it at Apple's.
  const apply = (list) => {
    const out = list.filter((t) => !gone.has(t.key));
    remote.forEach((t, i) => {
      if (!added.has(t.key)) return;
      let at = -1;
      for (let j = i - 1; j >= 0 && at < 0; j--) at = out.findIndex((x) => x.key === remote[j].key);
      out.splice(at + 1, 0, t);
    });
    return out;
  };
  return { items: apply(draft), saved: apply(base), changed: added.size > 0 || gone.size > 0 };
}

// Writes to one playlist run one after the other: an addition never crosses a save.
const lines = new Map();
export function inTurn(id, fn) {
  const run = (lines.get(id) || Promise.resolve()).then(fn);
  const tail = run.catch(() => {}).then(() => { if (lines.get(id) === tail) lines.delete(id); });
  lines.set(id, tail);
  return run;
}
