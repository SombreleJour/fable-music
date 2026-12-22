import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pickToken, findBundlePath, getDeveloperToken } from '../main/token.js';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (payload, header = { alg: 'ES256', typ: 'JWT' }) => `${b64(header)}.${b64(payload)}.sig_part-1`;
const now = Date.parse('2026-12-14T00:00:00Z') / 1000;

test('picks the apple.com token that expires last, whatever the header prefix', () => {
  const good = jwt({ iss: 'x', iat: now, exp: now + 70 * 86400, root_https_origin: ['apple.com'] });
  const shorter = jwt({ iss: 'x', iat: now, exp: now + 86400, root_https_origin: ['apple.com'] }, { kid: 'k', alg: 'ES256' });
  const other = jwt({ iss: 'x', exp: now + 999 * 86400, root_https_origin: ['example.com'] });
  const expired = jwt({ iss: 'x', exp: now - 10, root_https_origin: ['apple.com'] });
  const bundle = `const Do="2646.9.0-external",$a="${good}";x="${shorter}";y="${other}";z="${expired}"`;
  assert.equal(pickToken(bundle, now * 1000).token, good);
});

test('no valid token → null', () => {
  assert.equal(pickToken('nothing here'), null);
});

test('finds the bundle path in the page', () => {
  assert.equal(findBundlePath('<script type="module" src="/assets/index~BNq2E3hH4J.js"></script>'), '/assets/index~BNq2E3hH4J.js');
  assert.equal(findBundlePath('<script src="/assets/index-Ab12.js">'), '/assets/index-Ab12.js');
});

test('cached token: still used when Apple cannot be reached, until it expires', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'token-'));
  const cache = (hours) => fs.writeFileSync(path.join(dir, 'developer-token.json'), JSON.stringify({ token: 'cached', exp: Date.now() / 1000 + hours * 3600 }));
  const fetchImpl = async () => { throw new TypeError('fetch failed'); };
  try {
    cache(20);
    assert.equal(await getDeveloperToken(dir, { fetchImpl }), 'cached');
    await assert.rejects(getDeveloperToken(dir, { fetchImpl, force: true }), /fetch failed/);
    cache(-1);
    await assert.rejects(getDeveloperToken(dir, { fetchImpl }), /fetch failed/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
