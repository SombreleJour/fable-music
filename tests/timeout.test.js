import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { am, allParallel, TimeoutError } from '../renderer/src/api/client.js';
import { withDateFallback } from '../renderer/src/api/library.js';
import { releases } from '../renderer/src/api/new.js';

const realFetch = globalThis.fetch;
const realTimeout = AbortSignal.timeout;
afterEach(() => { globalThis.fetch = realFetch; AbortSignal.timeout = realTimeout; });

// Never answers; only the abort signal ends the call, as with a dead connection.
const hang = (signal) => new Promise((_, reject) => {
  const alive = setTimeout(() => {}, 5000); // AbortSignal.timeout alone does not keep Node running
  signal.addEventListener('abort', () => { clearTimeout(alive); reject(signal.reason); });
});
const shortTimeouts = () => { AbortSignal.timeout = () => realTimeout.call(AbortSignal, 20); };

test('a silent Apple ends in a clear message, not an endless wait', async () => {
  globalThis.fetch = (_url, { signal }) => hang(signal);
  await assert.rejects(am('/v1/x', { timeoutMs: 20 }), (e) => e instanceof TimeoutError && /Apple ne répond pas/.test(e.message));
});

test('the limit also covers an answer whose body never ends', async () => {
  globalThis.fetch = async (_url, { signal }) => ({ ok: true, status: 200, text: () => hang(signal) });
  await assert.rejects(am('/v1/x', { timeoutMs: 20 }), TimeoutError);
});

test('a write cut short says the change may have been saved', async () => {
  globalThis.fetch = (_url, { signal }) => hang(signal);
  await assert.rejects(am('/v1/x', { method: 'PUT', body: {}, timeoutMs: 20 }), /peut-être été enregistrée/);
});

test('reads wait 30 s, writes 60 s; other errors are left as they are', async () => {
  const waits = [];
  AbortSignal.timeout = (ms) => { waits.push(ms); return new AbortController().signal; };
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(am('/v1/x'), TypeError);
  await assert.rejects(am('/v1/x', { method: 'POST' }), TypeError);
  assert.deepEqual(waits, [30_000, 60_000]);
});

test('a timeout is not retried with the other date queries', async () => {
  let calls = 0;
  await assert.rejects(withDateFallback(async () => { calls++; throw new TimeoutError('x'); }), TimeoutError);
  assert.equal(calls, 1);
});

test('parallel pages: the first timeout stops the remaining pages', async () => {
  shortTimeouts();
  let calls = 0;
  globalThis.fetch = async (url, { signal }) => {
    calls++;
    if (url.searchParams.get('offset') !== '0') return hang(signal);
    return { ok: true, status: 200, text: async () => JSON.stringify({ data: [{ id: 1 }], next: '/n', meta: { total: 5000 } }) };
  };
  await assert.rejects(allParallel('/v1/x', {}, null, { concurrency: 2 }), TimeoutError);
  assert.equal(calls, 3); // first page + the two in flight
});

test('new releases: unreachable Apple is an error; one silent artist is only left out', async () => {
  shortTimeouts();
  const artists = Array.from({ length: 40 }, (_, i) => ({ id: String(i), name: `a${i}` }));
  let calls = 0;
  globalThis.fetch = (_url, { signal }) => { calls++; return hang(signal); };
  await assert.rejects(releases('fr', artists, 30), TimeoutError);
  assert.equal(calls, 8);
  globalThis.fetch = async (url, { signal }) => (url.pathname.endsWith('/3') ? hang(signal)
    : { ok: true, status: 200, text: async () => '{"data":[]}' });
  await releases('fr', artists, 30);
});
