import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toQueue, trackId, isPlayable, withAppleId } from '../renderer/src/lib/queue.js';

const song = (id, ok = true) => ({ id, type: 'library-songs', attributes: { name: id, ...(ok ? { playParams: { id } } : {}) } });

test('toQueue: unavailable tracks above the chosen one do not shift playback', () => {
  const tracks = Array.from({ length: 120 }, (_, i) => song(`i.${i}`, ![20, 50, 70].includes(i)));
  for (const [i, track] of tracks.entries()) {
    const { list, start } = toQueue(tracks, i);
    assert.equal(list.length, 117);
    if (isPlayable(track)) assert.equal(list[start].id, track.id);
    else assert.equal(start, -1);
  }
});

test('toQueue: a repeated song stays in the queue, each copy with its own id and the same playParams', () => {
  const tracks = [song('a'), song('b'), song('a'), song('c'), song('a')];
  const { list, start } = toQueue(tracks, 2);
  assert.deepEqual(list.map((t) => t.id), ['a', 'b', 'a~2', 'c', 'a~3']);
  assert.equal(start, 2);
  assert.equal(list[2].attributes, tracks[2].attributes);
  assert.deepEqual(list.map((t) => trackId(t.id)), ['a', 'b', 'a', 'c', 'a']);
});

test('toQueue: without a chosen row, starts at the first playable track', () => {
  const { list, start } = toQueue([song('x', false), song('a'), song('b')]);
  assert.equal(list[start].id, 'a');
  assert.equal(toQueue([song('x', false)]).start, -1);
  assert.equal(toQueue([]).start, -1);
});

test('withAppleId: a copy goes to Apple under its real id, the queue item itself is unchanged', () => {
  class Item { constructor(o) { Object.assign(this, o); } get isLibrary() { return this.id === 'i.a'; } }
  const copy = new Item({ id: 'i.a~2', type: 'library-songs' });
  const sent = withAppleId(copy);
  assert.deepEqual([sent.id, sent.type, sent.isLibrary, sent instanceof Item], ['i.a', 'library-songs', true, true]);
  assert.equal(copy.id, 'i.a~2');
  const plain = new Item({ id: 'i.a' });
  assert.equal(withAppleId(plain), plain);
});
