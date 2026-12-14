import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actionFor, nextZoom, DEFAULTS } from '../renderer/src/lib/config.js';
import { moveIndexes } from '../renderer/src/lib/list.js';
import { allParallel, setAuth } from '../renderer/src/api/client.js';

const kb = DEFAULTS.keybindings;

test('zoom keys on QWERTY, AZERTY and numpad', () => {
  assert.equal(actionFor({ key: '=', code: 'Equal', ctrlKey: true }, kb), 'zoomIn');
  assert.equal(actionFor({ key: '+', code: 'Equal', ctrlKey: true, shiftKey: true }, kb), 'zoomIn'); // AZERTY Shift+=
  assert.equal(actionFor({ key: '+', code: 'NumpadAdd', ctrlKey: true }, kb), 'zoomIn');
  assert.equal(actionFor({ key: '-', code: 'Digit6', ctrlKey: true }, kb), 'zoomOut'); // AZERTY
  assert.equal(actionFor({ key: '-', code: 'NumpadSubtract', ctrlKey: true }, kb), 'zoomOut');
  assert.equal(actionFor({ key: 'à', code: 'Digit0', ctrlKey: true }, kb), 'zoomReset'); // AZERTY "0" key
  assert.equal(actionFor({ key: 'l', code: 'KeyL', ctrlKey: true }, kb), 'queue');
  assert.equal(actionFor({ key: 'Z', code: 'KeyZ', ctrlKey: true, altKey: true, shiftKey: true }, kb), 'redo'); // Shift still counts for letters
  assert.equal(actionFor({ key: 'z', code: 'KeyZ', ctrlKey: true, altKey: true }, kb), 'undo');
  assert.equal(actionFor({ key: 'z', code: 'KeyZ', ctrlKey: true }, kb), 'back'); // Ctrl+Z = previous page
  assert.equal(actionFor({ key: 'ArrowLeft', code: 'ArrowLeft', altKey: true }, kb), 'back');
});

test('zoom steps', () => {
  assert.equal(nextZoom(1, 1), 1.1);
  assert.equal(nextZoom(1, -1), 0.9);
  assert.equal(nextZoom(2, 1), 2);
  assert.equal(nextZoom(0.5, -1), 0.5);
  assert.equal(nextZoom(1.3, 0), 1);
  assert.equal(nextZoom(1.3, 1), 1.5);
});

test('moveIndexes (queue reorder)', () => {
  const l = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(moveIndexes(l, [3], 0).join(''), 'dabce');
  assert.deepEqual(moveIndexes(l, [0, 1], 5).join(''), 'cdeab');
  assert.deepEqual(moveIndexes(l, [1, 3], 0).join(''), 'bdace');
});

test('allParallel fetches every page once, in order, using meta.total', async () => {
  const total = 250;
  const seen = [];
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    const offset = +u.searchParams.get('offset');
    seen.push(offset);
    const data = Array.from({ length: Math.min(100, total - offset) }, (_, i) => ({ id: `s${offset + i}` }));
    const body = { data, meta: { total }, next: offset + 100 < total ? `/v1/me/library/songs?offset=${offset + 100}` : undefined };
    return new Response(JSON.stringify(body), { status: 200 });
  };
  setAuth({ developerToken: 'd', userToken: 'u' });
  const list = await allParallel('/v1/me/library/songs');
  assert.equal(list.length, 250);
  assert.equal(list[0].id, 's0');
  assert.equal(list[249].id, 's249');
  assert.deepEqual([...seen].sort((a, b) => a - b), [0, 100, 200]);
});
