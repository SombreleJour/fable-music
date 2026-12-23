import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noteFirstSeen, withFirstSeen } from '../renderer/src/lib/firstseen.js';

const song = (id, dateAdded) => ({ id, attributes: { name: id, ...(dateAdded ? { dateAdded } : {}) } });
const NOW = '2026-12-23T20:00:00Z';
const LATER = '2026-12-30T20:00:00Z';
const APPLE = '2025-09-28T18:30:52Z';

test('first seen: a new song without a date gets today, and keeps that day afterwards', () => {
  const notes = noteFirstSeen([song('a', APPLE), song('new')], [song('a', APPLE)], {}, NOW);
  assert.deepEqual(notes, { new: NOW });
  assert.deepEqual(noteFirstSeen([song('new')], [song('new', NOW)], notes, LATER), { new: NOW });
  // library cache emptied: the notes are enough
  assert.deepEqual(noteFirstSeen([song('new'), song('newer')], null, notes, LATER), { new: NOW, newer: LATER });
});

test('first seen: no invented date for songs that were already there', () => {
  assert.deepEqual(noteFirstSeen([song('old')], null, null, NOW), { old: null });
  const notes = noteFirstSeen([song('old'), song('new')], [song('old')], null, NOW);
  assert.deepEqual(notes, { old: null, new: NOW });
  assert.deepEqual(noteFirstSeen([song('old')], [song('old')], notes, LATER), { old: null });
});

test('first seen: a date Apple stops sending is kept, and its date wins when it comes back', () => {
  assert.deepEqual(noteFirstSeen([song('a')], [song('a', APPLE)], {}, NOW), { a: APPLE });
  const list = withFirstSeen([song('a', APPLE), song('b'), song('c'), song('d')], { a: NOW, b: NOW, c: null });
  assert.deepEqual(list.map((s) => s.attributes.dateAdded), [APPLE, NOW, undefined, undefined]);
  assert.equal(withFirstSeen([song('b')], null)[0].attributes.dateAdded, undefined);
});
