import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clickSelect, selectAll, pruneSelection, clearSelection } from '../renderer/src/lib/selection.js';

const keys = ['a', 'b', 'c', 'd', 'e'];
const list = (s) => [...s.selected].sort().join('');

test('click, ctrl+click, shift+click', () => {
  let s = clickSelect(clearSelection(), keys, 'b');
  assert.equal(list(s), 'b');
  s = clickSelect(s, keys, 'd', { ctrl: true });
  assert.equal(list(s), 'bd');
  s = clickSelect(s, keys, 'b', { ctrl: true });
  assert.equal(list(s), 'd');
  s = clickSelect(s, keys, 'a', { shift: true }); // anchor is the last ctrl-clicked row (b)
  assert.equal(list(s), 'ab');
  s = clickSelect(clickSelect(clearSelection(), keys, 'e'), keys, 'c', { shift: true });
  assert.equal(list(s), 'cde');
});

test('ctrl+shift adds a range', () => {
  let s = clickSelect(clearSelection(), keys, 'a');
  s = clickSelect(s, keys, 'd', { ctrl: true });
  s = clickSelect(s, keys, 'e', { ctrl: true, shift: true });
  assert.equal(list(s), 'ade');
});

test('select all and prune', () => {
  const s = pruneSelection(selectAll(keys), ['a', 'c']);
  assert.equal(list(s), 'ac');
  assert.equal(s.anchor, 'a');
});
