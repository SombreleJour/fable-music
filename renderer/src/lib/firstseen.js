// Some library songs come without any added date from Apple. The app notes the first day it sees them:
// { songId: ISO date, or null for a song that was already there when the app started keeping notes }.

// The notes after a full reading of the library. `songs`: what Apple just sent; `prior`: the list the app had before
// (null when it had none); `seen`: the notes so far (null the very first time). Songs dated by Apple need no note.
export function noteFirstSeen(songs, prior, seen, now) {
  const before = new Map((prior || []).map((s) => [s.id, s.attributes?.dateAdded ?? null]));
  const nothingToCompare = !seen && !prior;
  const notes = {};
  for (const { id, attributes } of songs) {
    if (attributes?.dateAdded) continue;
    if (seen && Object.hasOwn(seen, id)) notes[id] = seen[id];
    else if (before.has(id)) notes[id] = before.get(id);
    else notes[id] = nothingToCompare ? null : now;
  }
  return notes;
}

// Apple's date always wins over the noted one.
export const withFirstSeen = (songs, seen) => songs.map((s) => (
  s.attributes?.dateAdded || !seen?.[s.id] ? s : { ...s, attributes: { ...s.attributes, dateAdded: seen[s.id] } }
));
