// What MusicKit receives for a list of tracks. Left alone, it silently drops the tracks it cannot play and
// the repeated ones, THEN applies the start index: every dropped track shifted playback by one.

// Apple removes playParams from a track that can no longer be streamed, and gives them back if it returns.
export const isPlayable = (track) => !!track?.attributes?.playParams;

// MusicKit tells queue items apart by id: the 2nd copy of a song becomes "<id>~2", the 3rd "<id>~3"…
// Playback itself relies on playParams, which stay untouched.
const COPY = /~\d+$/;
export const trackId = (id) => (typeof id === 'string' ? id.replace(COPY, '') : id);

// The same queue item under Apple's own id, for what MusicKit sends to Apple.
export const withAppleId = (item) => (trackId(item?.id) === item?.id ? item : Object.create(item, { id: { value: trackId(item.id) } }));

// index: the chosen row, or null to play the whole list from its first playable track.
// start is -1 when there is nothing to play (chosen track unavailable, or no playable track at all).
export function toQueue(tracks, index = null) {
  const copies = new Map();
  const list = [];
  let start = index === null ? 0 : -1;
  tracks.forEach((track, i) => {
    if (!isPlayable(track)) return;
    if (i === index) start = list.length;
    const n = (copies.get(track.id) || 0) + 1;
    copies.set(track.id, n);
    list.push(n > 1 ? { ...track, id: `${track.id}~${n}` } : track);
  });
  return { list, start: list.length ? start : -1 };
}
