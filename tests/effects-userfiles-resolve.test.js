import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EFFECTS, normalizeChain, clampParams, defaultChain, anyEnabled, DEFAULT_ORDER } from '../renderer/src/lib/effects.js';
import { readUserFiles, writeUserFile, readUserFileText, resolveUserFile, deleteUserFile, listUserFiles, resetUserFiles } from '../main/userfiles.js';
import { catalogIdOf, albumIdFromUrl, resolveSong } from '../renderer/src/api/resolve.js';
import { setAuth } from '../renderer/src/api/client.js';

test('effects: params are clamped, snapped to the step, unknown keys dropped', () => {
  const p = clampParams('compressor', { threshold: -99, ratio: 4.26, bogus: 1, attack: 'x' });
  assert.equal(p.threshold, -60);
  assert.equal(p.ratio, 4.5);
  assert.equal(p.attack, EFFECTS.compressor.params.attack.def);
  assert.ok(!('bogus' in p));
  assert.equal(clampParams('stereo', { mono: 'yes' }).mono, false);
});

test('effects: any stored chain becomes a full valid chain, in the fixed order', () => {
  const n = normalizeChain([{ type: 'limiter', enabled: true }, { type: 'nope' }, { type: 'limiter' }, { type: 'equalizer', enabled: 1 }]);
  assert.deepEqual(n.map((e) => e.type), DEFAULT_ORDER);
  assert.equal(n.find((e) => e.type === 'limiter').enabled, true);
  assert.equal(n.find((e) => e.type === 'equalizer').enabled, false); // only `true` enables
  assert.equal(new Set(n.map((e) => e.type)).size, n.length);
  assert.deepEqual(normalizeChain('garbage').map((e) => e.type), DEFAULT_ORDER);
  assert.equal(anyEnabled(defaultChain()), false);
});

test('user files: whitelist only, inside user/, JSON validated, atomic write', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'poc-user-'));
  try {
    writeUserFile(dir, 'config', { theme: 'x' });
    assert.deepEqual(JSON.parse(readUserFileText(dir, 'config')), { theme: 'x' });
    writeUserFile(dir, 'audio-presets/Mon préréglage', '{"chain": []}');
    writeUserFile(dir, 'themes/sombre.css', ':root{}');
    assert.deepEqual(listUserFiles(dir), { themes: ['sombre'], presets: ['Mon préréglage'] });
    for (const bad of ['../evil', 'audio-presets/../x', 'themes/a.js', 'themes/../../x.css', 'other', 'audio-presets/a/b']) {
      assert.throws(() => resolveUserFile(dir, bad), /non autorisé/, bad);
    }
    assert.throws(() => writeUserFile(dir, 'layout', '{oops'), SyntaxError);
    assert.throws(() => writeUserFile(dir, 'layout', '[1,2]'), /objet JSON/);
    assert.throws(() => deleteUserFile(dir, 'config'), /préréglages/);
    deleteUserFile(dir, 'audio-presets/Mon préréglage');
    resetUserFiles(dir);
    assert.ok(fs.existsSync(path.join(dir, 'config.json.bak')));
    assert.ok(!fs.existsSync(path.join(dir, 'config.json')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('resolve: catalog ids from every source, album id from URL', () => {
  assert.equal(catalogIdOf({ type: 'songs', id: '123' }), '123');
  assert.equal(catalogIdOf({ type: 'library-songs', id: 'i.abc', attributes: { playParams: { catalogId: '456' } } }), '456');
  assert.equal(catalogIdOf({ id: 'i.abc', attributes: { playParams: { id: 'i.abc', isLibrary: true } } }), null);
  assert.equal(catalogIdOf({ id: '789', attributes: { playParams: { id: '789', kind: 'song' } } }), '789');
  assert.equal(albumIdFromUrl('https://music.apple.com/fr/album/discovery/697194953?i=697195462'), '697194953');
  assert.equal(albumIdFromUrl(undefined), null);
});

test('resolve: one request per song, then cached', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({ data: [{ relationships: {
      artists: { data: [{ id: 'a1', attributes: { name: 'A' } }, { id: 'a2', attributes: { name: 'B' } }] },
      albums: { data: [{ id: 'al1' }] },
    } }] }), { status: 200 });
  };
  setAuth({ developerToken: 'd', userToken: 'u' });
  const t = { type: 'songs', id: '555' };
  const r1 = await resolveSong(t);
  const r2 = await resolveSong(t);
  assert.equal(calls, 1);
  assert.deepEqual(r1.artists.map((a) => a.id), ['a1', 'a2']);
  assert.deepEqual(r2.album, { id: 'al1', library: false });
});

import { withAddedDate } from '../renderer/src/api/library.js';

test('withAddedDate: own date first, else the library album date; relationships dropped', () => {
  const fromAlbum = withAddedDate({ id: 'i.1', type: 'library-songs', attributes: { name: 'A' },
    relationships: { albums: { data: [{ attributes: { dateAdded: '2024-05-01T10:00:00Z' } }] } } });
  assert.deepEqual(fromAlbum, { id: 'i.1', type: 'library-songs', attributes: { name: 'A', dateAdded: '2024-05-01T10:00:00Z' } });
  const own = withAddedDate({ id: 'i.2', type: 'library-songs', attributes: { dateAdded: '2025-01-01T00:00:00Z' },
    relationships: { albums: { data: [{ attributes: { dateAdded: '2020-01-01T00:00:00Z' } }] } } });
  assert.equal(own.attributes.dateAdded, '2025-01-01T00:00:00Z');
  assert.deepEqual(withAddedDate({ id: 'i.3', type: 'library-songs', attributes: { name: 'C' } }).attributes, { name: 'C' });
});

import { seedUserDir } from '../main/userfiles.js';

test('seedUserDir: copies the defaults once, never overwrites the user files', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'poc-seed-'));
  try {
    const defaults = path.join(tmp, 'defaults');
    const user = path.join(tmp, 'user');
    fs.mkdirSync(path.join(defaults, 'themes'), { recursive: true });
    fs.writeFileSync(path.join(defaults, 'config.json'), '{"theme":""}');
    fs.writeFileSync(path.join(defaults, 'themes', 'clair.css'), ':root{}');
    seedUserDir(defaults, user);
    assert.ok(fs.existsSync(path.join(user, 'themes', 'clair.css')));
    fs.writeFileSync(path.join(user, 'config.json'), '{"theme":"clair"}');
    seedUserDir(defaults, user);
    assert.equal(fs.readFileSync(path.join(user, 'config.json'), 'utf8'), '{"theme":"clair"}');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

import { withDateFallback } from '../renderer/src/api/library.js';
import { AuthError } from '../renderer/src/api/client.js';

test('withDateFallback: lightest query first, next variant on refusal, 401 never retried', async () => {
  const tried = [];
  const result = await withDateFallback(async (q) => {
    tried.push(q);
    if (q['fields[library-albums]']) throw new Error('400');
    return 'ok';
  });
  assert.equal(result, 'ok');
  assert.deepEqual(tried, [{ include: 'albums', 'fields[library-albums]': 'dateAdded' }, { include: 'albums' }]);
  let calls = 0;
  await assert.rejects(withDateFallback(async () => { calls++; throw new AuthError('401'); }), AuthError);
  assert.equal(calls, 1);
  await assert.rejects(withDateFallback(async () => { throw new Error('down'); }), /down/);
});

test('user files: a file that is not a JSON object is reported, the defaults apply', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'user-'));
  try {
    fs.writeFileSync(path.join(dir, 'config.json'), 'null');
    fs.writeFileSync(path.join(dir, 'layout.json'), '[]');
    const r = readUserFiles(dir);
    assert.deepEqual([r.config, r.layout, r.keybindings, r.errors.length], [{}, {}, {}, 2]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
