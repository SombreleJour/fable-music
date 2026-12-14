import { test } from 'node:test';
import assert from 'node:assert/strict';
import EN from '../renderer/src/i18n/en.js';
import { translate } from '../renderer/src/i18n/index.js';
import { collectKeys } from './support/i18n-keys.js';

test('every UI text of the app has an English translation', () => {
  const missing = collectKeys().filter((k) => !(k in EN));
  assert.deepEqual(missing, [], `textes sans traduction anglaise :\n${missing.join('\n')}`);
});

test('no stale translations (every English entry is still used by the app)', () => {
  const used = new Set(collectKeys());
  const stale = Object.keys(EN).filter((k) => !used.has(k));
  assert.deepEqual(stale, [], `traductions inutilisées :\n${stale.join('\n')}`);
});

test('translations keep their {placeholders}', () => {
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
  const broken = Object.entries(EN).filter(([fr, en]) => ph(fr) !== ph(en)).map(([fr]) => fr);
  assert.deepEqual(broken, []);
});

test('translate: French source by default, English when asked, placeholders filled', () => {
  assert.equal(translate('fr', 'Lire'), 'Lire');
  assert.equal(translate('en', 'Lire'), 'Play');
  assert.equal(translate('en', 'Lire les {n} morceaux', { n: 3 }), 'Play the 3 songs');
  assert.equal(translate('fr', 'Lire les {n} morceaux', { n: 3 }), 'Lire les 3 morceaux');
  assert.equal(translate('en', 'Texte inconnu'), 'Texte inconnu');
});
