import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildUrl, pool } from '../renderer/src/api/client.js';
import { actionFor } from '../renderer/src/lib/config.js';

test('next page keeps the original query without duplicating offset', () => {
  const u = buildUrl('/v1/me/library/artists?offset=100', { limit: 100, include: 'catalog', extend: 'inFavorites', offset: 0 });
  assert.equal(u.searchParams.get('offset'), '100');
  assert.equal(u.searchParams.get('extend'), 'inFavorites');
  assert.equal(u.host, 'amp-api.music.apple.com');
});

test('pool limits concurrency and keeps order', async () => {
  let live = 0, max = 0;
  const r = await pool([1, 2, 3, 4, 5, 6], 2, async (n) => { live++; max = Math.max(max, live); await new Promise((s) => setTimeout(s, 5)); live--; return n * 2; });
  assert.deepEqual(r, [2, 4, 6, 8, 10, 12]);
  assert.equal(max, 2);
});

test('keybindings: combos and lists', () => {
  const kb = { undo: 'Ctrl+Z', redo: ['Ctrl+Shift+Z', 'Ctrl+Y'], playPause: 'Space' };
  assert.equal(actionFor({ key: 'z', ctrlKey: true }, kb), 'undo');
  assert.equal(actionFor({ key: 'Z', ctrlKey: true, shiftKey: true }, kb), 'redo');
  assert.equal(actionFor({ key: 'y', ctrlKey: true }, kb), 'redo');
  assert.equal(actionFor({ key: ' ' }, kb), 'playPause');
  assert.equal(actionFor({ key: 'q' }, kb), null);
});
