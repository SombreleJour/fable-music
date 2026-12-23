import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAnswer, pickColor } from '../main/colorpick.js';

const answer = (status, color) => JSON.stringify({ status, color });

test('eyedropper: the portal answer becomes a hexadecimal color', () => {
  assert.equal(parseAnswer(answer(0, [1, 0, 0.5])), '#ff0080');
  assert.equal(parseAnswer(answer(0, [0, 0, 0])), '#000000');
});

test('eyedropper: cancelling gives null, anything unexpected is refused', () => {
  assert.equal(parseAnswer(answer(1)), null);
  for (const bad of [answer(2), answer(0), answer(0, [1, 0]), answer(0, [2, 0, 0]), answer(0, ['1', 0, 0]), '']) {
    assert.throws(() => parseAnswer(bad));
  }
});

test('eyedropper: one at a time, and usable again after a failure', async (t) => {
  t.mock.method(console, 'warn', () => {});
  let runs = 0;
  const run = async () => { runs += 1; return answer(0, [0, 1, 0]); };
  assert.deepEqual(await Promise.all([pickColor(run), pickColor(run)]), [{ color: '#00ff00' }, { color: '#00ff00' }]);
  assert.equal(runs, 1);
  assert.deepEqual(await pickColor(async () => { throw new Error('spawn gjs ENOENT'); }), { unavailable: true });
  assert.deepEqual(await pickColor(run), { color: '#00ff00' });
});
