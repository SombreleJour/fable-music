import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast, hexToHsv, hsvToHex, normalizeHex, readableFill } from '../renderer/src/lib/color.js';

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

test('normalizeHex: with or without #, short or long; anything else is refused', () => {
  assert.equal(normalizeHex('#FF001E'), '#ff001e');
  assert.equal(normalizeHex(' 4fb3ff '), '#4fb3ff');
  assert.equal(normalizeHex('#f0a'), '#ff00aa');
  for (const bad of ['', '#', 'rouge', '#12345', '#ff001e;}']) assert.equal(normalizeHex(bad), null);
});

test('hsv: known values, and every color comes back unchanged', () => {
  assert.deepEqual(hexToHsv('#ff0000'), { h: 0, s: 100, v: 100 });
  assert.deepEqual(hexToHsv('#0000ff'), { h: 240, s: 100, v: 100 });
  assert.deepEqual(hexToHsv('#000000'), { h: 0, s: 0, v: 0 });
  assert.equal(hsvToHex({ h: 360, s: 100, v: 100 }), '#ff0000');
  for (let n = 0; n < 0xffffff; n += 4099) {
    const hex = `#${n.toString(16).padStart(6, '0')}`;
    assert.equal(hsvToHex(hexToHsv(hex)), hex);
  }
});
