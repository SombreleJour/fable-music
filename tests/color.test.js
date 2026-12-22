import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast, readableFill } from '../renderer/src/lib/color.js';

test('contrast: known values', () => {
  assert.equal(Math.round(contrast('#ffffff', '#000000')), 21);
  assert.equal(contrast('#fff', '#ffffff'), 1);
});

test('readableFill: every accent of the themes becomes readable under white', () => {
  for (const accent of ['#fa586a', '#ff4d6a', '#e0304a', '#4fb3ff', '#ffff00']) {
    assert.ok(contrast(accent, '#ffffff') < 4.5);
    assert.ok(contrast(readableFill(accent, '#ffffff'), '#ffffff') >= 4.5, accent);
  }
});

test('readableFill: leaves alone what is already readable, dark text and other notations', () => {
  assert.equal(readableFill('#8b0000', '#ffffff'), '#8b0000');
  assert.equal(readableFill('#ffd400', '#111111'), null);
  assert.equal(readableFill('rgb(1, 2, 3)', '#ffffff'), null);
  assert.equal(readableFill('', '#ffffff'), null);
});
