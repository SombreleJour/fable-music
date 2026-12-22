import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeReleases, filterKind, releaseKind } from '../renderer/src/lib/releases.js';

const now = Date.parse('2026-12-14T12:00:00Z');
const al = (id, releaseDate, extra = {}) => ({ id, attributes: { name: id, releaseDate, ...extra } });
const artist = { id: '1', name: 'A' };

test('dedupe, window, sort and upcoming', () => {
  const r = mergeReleases([{ artist, albums: [
    al('x', '2026-12-09', { isSingle: true }),
    al('x', '2026-12-09', { isSingle: true }), // same album in latest-release and singles
    al('y', '2026-11-20'),
    al('old', '2026-10-01'),
    al('soon', '2027-01-10'),
    al('pre', '2026-12-14', { isPrerelease: true }),
  ] }], { now, days: 30 });
  assert.deepEqual(r.recent.map((a) => a.id), ['x', 'y']);
  assert.deepEqual(r.upcoming.map((a) => a.id), ['pre', 'soon']);
});

test('kinds and tabs', () => {
  assert.equal(releaseKind(al('a', '', { name: 'Truc - EP' })), 'ep');
  assert.equal(releaseKind(al('a', '', { isSingle: true })), 'single');
  const list = [{ kind: 'album' }, { kind: 'single' }, { kind: 'ep' }];
  assert.equal(filterKind(list, 'albums').length, 1);
  assert.equal(filterKind(list, 'singles').length, 2);
  assert.equal(filterKind(list, 'all').length, 3);
});

import { shuffled, cleanMenu } from '../renderer/src/lib/list.js';

test('shuffled keeps every item and does not touch the input', () => {
  const list = [1, 2, 3, 4, 5, 6, 7, 8];
  const out = shuffled(list);
  assert.deepEqual([...out].sort((a, b) => a - b), list);
  assert.deepEqual(list, [1, 2, 3, 4, 5, 6, 7, 8]);
  let i = 0; const seq = [0.1, 0.9, 0.5, 0.3, 0.7, 0.2, 0.6];
  assert.notDeepEqual(shuffled(list, () => seq[i++ % seq.length]), list);
});

test('cleanMenu drops empty entries and stray separators', () => {
  const s = { separator: true };
  const out = cleanMenu([s, { label: 'a' }, false, s, s, null, { label: 'b' }, s]);
  assert.deepEqual(out.map((x) => x.label ?? '-'), ['a', '-', 'b']);
});

import { date } from '../renderer/src/lib/format.js';

test('date(): plain days and full timestamps, invalid → empty', () => {
  assert.match(date('2026-11-23'), /23/);
  assert.match(date('2026-11-23T10:54:44Z'), /23/);
  assert.equal(date('pas une date'), '');
  assert.equal(date(undefined), '');
});

test('a release of the day is out from midnight, local time', () => {
  const tz = process.env.TZ;
  process.env.TZ = 'Europe/Paris';
  try {
    const r = mergeReleases([{ artist, albums: [al('today', '2026-12-18')] }], { now: Date.parse('2026-12-18T00:30:00+01:00') });
    assert.deepEqual([r.recent.length, r.upcoming.length], [1, 0]);
  } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
});
