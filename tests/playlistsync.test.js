import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withKeys } from '../renderer/src/lib/draft.js';
import { mergeRemote, noteWrite, noteAdded, awaitsAddition, isOldList, inTurn } from '../renderer/src/lib/playlistsync.js';

const T = (s) => [...s].map((id) => ({ id, attributes: {} }));
const ids = (list) => list.map((t) => t.id).join('');
const without = (list, s) => list.filter((t) => !s.includes(t.id));
const now = 1_000_000;

test('merge: added elsewhere, removed here: both are kept', () => {
  const base = withKeys(T('abcd'));
  const r = mergeRemote('m1', base, T('xabcyd'), without(base, 'b'), now);
  assert.equal(ids(r.items), 'xacyd');
  assert.equal(ids(r.saved), 'xabcyd');
  assert.equal(r.changed, true);
});

test('merge: moved here, added and removed elsewhere', () => {
  const base = withKeys(T('abcd'));
  const draft = [base[3], base[0], base[1], base[2]];
  assert.equal(ids(mergeRemote('m2', base, T('abxd'), draft, now).items), 'dabx');
});

test('merge: nothing new elsewhere leaves the draft alone', () => {
  const base = withKeys(T('abc'));
  const draft = without(base, 'a');
  const r = mergeRemote('m3', base, T('abc'), draft, now);
  assert.equal(r.changed, false);
  assert.equal(ids(r.items), 'bc');
});

test('merge: a second copy added elsewhere is one more track', () => {
  const base = withKeys(T('ab'));
  assert.equal(ids(mergeRemote('m4', base, T('aba'), [base[1], base[0]], now).items), 'baa');
});

test('late answers: what was just removed does not come back, what was just added does not go', () => {
  const before = withKeys(T('abc'));
  const after = without(before, 'b');
  noteWrite('l1', before, after, now);
  assert.equal(isOldList('l1', T('abc'), now + 3000), true);
  assert.equal(ids(mergeRemote('l1', after, T('abc'), without(after, 'c'), now + 3000).items), 'a');
  assert.equal(ids(mergeRemote('l1', after, T('abcx'), without(after, 'c'), now + 3000).items), 'ax'); // old list + a real addition
  noteWrite('l1', after, before, now + 4000); // undo: b is back
  assert.equal(ids(mergeRemote('l1', before, T('acx'), before, now + 5000).items), 'abcx');
  assert.equal(isOldList('l1', T('abc'), now + 60_000), false);
});

test('removed, then added again from the app: the addition wins', () => {
  const before = withKeys(T('abc'));
  const after = without(before, 'c');
  noteWrite('r1', before, after, now);
  noteAdded('r1', T('c'), 2, now + 1000);
  assert.equal(awaitsAddition('r1', T('ab'), now + 2000), true);
  assert.equal(awaitsAddition('r1', T('abc'), now + 2000), false);
  assert.equal(awaitsAddition('r1', T('ab'), now + 62_000), false);
  assert.equal(ids(mergeRemote('r1', after, T('abc'), without(after, 'a'), now + 2000).items), 'bc');
});

test('inTurn: one write at a time per playlist, a failure does not block the next', async () => {
  const log = [];
  const job = (n, ms, fail) => async () => { log.push(`+${n}`); await new Promise((r) => setTimeout(r, ms)); log.push(`-${n}`); if (fail) throw new Error(n); };
  const a = inTurn('p', job('a', 20, true));
  const b = inTurn('p', job('b', 1));
  await assert.rejects(a);
  await b;
  assert.deepEqual(log, ['+a', '-a', '+b', '-b']);
});
