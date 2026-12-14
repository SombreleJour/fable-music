import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withKeys, createDraft, removeKeys, moveKeys, toTop, toBottom, undo, redo, sameOrder, toPutBody } from '../renderer/src/lib/draft.js';

const items = withKeys(['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, type: 'library-songs' })));
const ids = (d) => d.items.map((t) => t.id).join('');
const keys = (...ids) => new Set(items.filter((t) => ids.includes(t.id)).map((t) => t.key));

test('duplicate songs get distinct keys', () => {
  const k = withKeys([{ id: 'x' }, { id: 'x' }]).map((t) => t.key);
  assert.notEqual(k[0], k[1]);
});

test('remove, then undo and redo', () => {
  const d0 = createDraft(items);
  const d1 = removeKeys(d0, keys('b', 'd'));
  assert.equal(ids(d1), 'ace');
  assert.equal(ids(undo(d1)), 'abcde');
  assert.equal(ids(redo(undo(d1))), 'ace');
});

test('move a block keeps relative order', () => {
  const d = createDraft(items);
  assert.equal(ids(moveKeys(d, keys('d', 'b'), 0)), 'bdace');
  assert.equal(ids(moveKeys(d, keys('a', 'b'), 5)), 'cdeab');
  assert.equal(ids(moveKeys(d, keys('a'), 3)), 'bcade');
  assert.equal(ids(toTop(d, keys('e'))), 'eabcd');
  assert.equal(ids(toBottom(d, keys('a', 'c'))), 'bdeac');
});

test('move down by one (index of last selected + 2)', () => {
  const d = createDraft(items);
  assert.equal(ids(moveKeys(d, keys('b', 'c'), 4)), 'adbce');
});

test('moving to the same place records no history', () => {
  const d = createDraft(items);
  assert.equal(moveKeys(d, keys('a'), 0), d);
});

test('new edit clears redo', () => {
  const d = undo(removeKeys(createDraft(items), keys('a')));
  assert.equal(removeKeys(d, keys('b')).future.length, 0);
});

test('PUT body keeps only id and type, in order', () => {
  assert.deepEqual(toPutBody(items.slice(0, 2)), { data: [{ id: 'a', type: 'library-songs' }, { id: 'b', type: 'library-songs' }] });
  assert.ok(sameOrder(items, [...items]));
});
