import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterItems, closeNames, mistakes } from '../renderer/src/lib/search.js';
import { moveColumn, hideColumn, showColumn, hiddenColumns } from '../renderer/src/lib/columns.js';

const song = (name, artistName) => ({ attributes: { name, artistName } });
const songs = [
  song('Les Champs-Élysées', 'Joe Dassin'), song('Nuit blanche', 'Orelsan'), song('Suite', 'Orelsan'),
  song('Cœur', 'Clara Luciani'), song('Mirage', 'PNL'),
];
const find = (q) => filterItems(songs, q, ({ attributes: a }) => [a.name, a.artistName]).map((s) => s.attributes.name);

test('filter: accents, ligatures, case and word order do not matter', () => {
  assert.deepEqual(find('elysees'), ['Les Champs-Élysées']);
  assert.deepEqual(find('COEUR'), ['Cœur']);
  assert.deepEqual(find('orelsan nuit'), ['Nuit blanche']);
  assert.deepEqual(find('champs-élysées'), ['Les Champs-Élysées']);
  assert.equal(find('').length, songs.length);
});

test('filter: small mistakes are forgiven, also in a word still being typed', () => {
  for (const q of ['orlsan nuit', 'orelsna nuit', 'orellsan nuit', 'orelsqn nuit']) assert.deepEqual(find(q), ['Nuit blanche'], q);
  assert.deepEqual(find('elisée'), ['Les Champs-Élysées']);
  assert.deepEqual(find('introuvable'), []);
  assert.deepEqual(find('pml'), []); // too short to guess
});

test('filter: close words only when nothing matches exactly', () => {
  assert.deepEqual(find('nuit'), ['Nuit blanche']); // not "Suite"
});

test('filter: a sentence with mistakes finds the name, not letters inside other words', () => {
  const list = [song('Planète OBS', 'Kaki Santana 667'), song('Théorème', 'So La Lune'), song('Vengo dalla Luna', 'Caparezza'), song('Suite', 'Orelsan'), song('Nuit', 'Zola'), song('Capra', 'Camara')];
  const names = (q) => filterItems(list, q, ({ attributes: a }) => [a.name, a.artistName]).map((s) => s.attributes.artistName);
  assert.deepEqual(names('sa la lane'), ['So La Lune']);
  assert.deepEqual(names('so la lune'), ['So La Lune']);
  assert.deepEqual(names('caparza'), ['Caparezza']);
  assert.deepEqual(names('nuit'), ['Zola']);
  assert.deepEqual(names('lanete'), ['Kaki Santana 667']); // the middle of a word still works
});

test('closeNames: closest first, nothing for a short or unknown text', () => {
  const artists = ['Caparezza & Tony Hadley', 'Orelsan', 'Caparezza', 'Caparezza'];
  assert.deepEqual(closeNames(artists, 'caparza'), ['Caparezza', 'Caparezza & Tony Hadley']);
  assert.deepEqual(closeNames(artists, 'introuvable'), []);
  assert.deepEqual(closeNames(artists, 'cap'), []);
});

test('mistakes: a swap counts once, the end of the word is free', () => {
  assert.equal(mistakes('orelsna', 'orelsan'), 1);
  assert.equal(mistakes('orel', 'orelsan'), 0);
});

test('columns: move, hide, show', () => {
  const cols = ['index', 'title', 'artist', 'album'].map((id) => ({ id, width: 1 }));
  const ids = (c) => c.map((x) => x.id).join(' ');
  assert.equal(ids(moveColumn(cols, 'album', 'title')), 'index album title artist');
  assert.equal(ids(moveColumn(cols, 'index', 'artist', true)), 'title artist index album');
  assert.equal(moveColumn(cols, 'index', 'missing'), cols);
  assert.equal(ids(hideColumn(cols, 'album')), 'index title artist');
  assert.equal(hideColumn(cols, 'title'), cols);
  assert.ok(hiddenColumns(cols).includes('genreNames'));
  assert.equal(ids(showColumn(cols, 'genreNames')), 'index title artist album genreNames');
});
