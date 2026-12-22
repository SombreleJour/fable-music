import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { cleanAnswer, cleanRequest, isApplePage } from '../main/passkey/request.js';

const SIGN_IN = 'https://idmsa.apple.com/appleauth/auth/signin?x=1';
const ok = { challenge: 'AQID', rpId: 'apple.com', userVerification: 'required' };

test('passkey: only Apple pages, for Apple accounts', () => {
  assert.deepEqual(cleanRequest(SIGN_IN, { ...ok, extensions: { appid: 'x' } }), {
    origin: 'https://idmsa.apple.com',
    publicKey: { rpId: 'apple.com', challenge: 'AQID', userVerification: 'required', allowCredentials: [], extensions: {} },
  });
  assert.equal(cleanRequest(SIGN_IN, { challenge: 'AQID' }).publicKey.rpId, 'idmsa.apple.com');
  for (const url of ['https://badapple.com/', 'https://apple.com.evil.fr/', 'http://idmsa.apple.com/', 'about:blank', undefined]) {
    assert.equal(isApplePage(url), false);
    assert.throws(() => cleanRequest(url, ok), /page inattendue/);
  }
  for (const rpId of ['com', 'google.com', 'e.com', 'music.apple.com', '', 5]) assert.throws(() => cleanRequest(SIGN_IN, { ...ok, rpId }), /rpId/);
});

test('passkey: unreadable content is refused', () => {
  assert.throws(() => cleanRequest(SIGN_IN, null));
  for (const challenge of [undefined, '', 'a b', {}, 'a'.repeat(9000)]) assert.throws(() => cleanRequest(SIGN_IN, { ...ok, challenge }), /défi/);
  for (const allowCredentials of ['x', [1], ['é'], Array(65).fill('AQID')]) assert.throws(() => cleanRequest(SIGN_IN, { ...ok, allowCredentials }), /clés/);
  assert.equal(cleanRequest(SIGN_IN, { ...ok, userVerification: 'x' }).publicKey.userVerification, 'preferred');
});

test('passkey: optional data, asked and read as a browser does', () => {
  const ask = (extensions) => cleanRequest(SIGN_IN, { ...ok, extensions }).publicKey.extensions;
  const first = createHash('sha256').update(Buffer.from('WebAuthn PRF\0\x01\x02\x03', 'latin1')).digest('base64url');
  assert.deepEqual(ask({ prf: { first: 'AQID' }, largeBlob: true }), { prf: { eval: { first } }, largeBlob: { read: true } });
  assert.throws(() => ask({ prf: { first: 'é' } }), /prf/);
  const blob = (text, originalSize) => cleanAnswer({ rawId: 'AQ', response: {}, extensions: { largeBlob: { blob: deflateRawSync(text).toString('base64url'), originalSize } } }).extensions;
  assert.equal(Buffer.from(blob('{"a":1}', 7).largeBlob, 'base64url').toString(), '{"a":1}');
  assert.deepEqual(blob('{"a":1}', 6), {});
  assert.deepEqual(cleanAnswer({ rawId: 'AQ', response: {}, extensions: { largeBlob: { blob: '____', originalSize: 3 } } }).extensions, {});
});

test('passkey: optional data given to the page', async () => {
  const { get, calls } = page(SIGN_IN, Promise.resolve({ ...signed, extensions: { prf: { first: 'Bw' }, largeBlob: 'e30' } }));
  const c = await get({ publicKey: { ...publicKey, extensions: { prf: { eval: { first: new Uint8Array([1, 2, 3]) } }, largeBlob: { read: true } } } });
  assert.equal(JSON.stringify(calls[0][2].extensions), '{"prf":{"first":"AQID"},"largeBlob":true}');
  const r = c.getClientExtensionResults();
  assert.deepEqual([...new Uint8Array(r.prf.results.first)], [7]);
  assert.equal(Buffer.from(r.largeBlob.blob).toString(), '{}');
  assert.equal(c.toJSON().clientExtensionResults.largeBlob.blob, 'e30');
});

// The real preload, in a page made of the few browser classes it uses.
function page(url, answer) {
  const calls = [];
  class CredentialsContainer { get() { return 'native'; } }
  const context = {
    location: new URL(url), CredentialsContainer, PublicKeyCredential: class {}, AuthenticatorAssertionResponse: class {},
    btoa, atob, crypto, DOMException,
    require: () => ({
      contextBridge: { executeInMainWorld: ({ func, args }) => func(...args) },
      ipcRenderer: {
        invoke: (channel, id, options) => { calls.push([channel, id, options]); return answer; },
        send: (channel, id) => calls.push([channel, id]),
      },
    }),
  };
  vm.runInNewContext(fs.readFileSync(new URL('../main/passkey/page-preload.cjs', import.meta.url), 'utf8'), context);
  return { get: (o) => new CredentialsContainer().get(o), calls, context };
}
const publicKey = { challenge: new Uint8Array([251, 255, 3]), rpId: 'apple.com', allowCredentials: [{ id: new Uint8Array([1, 2, 3]).buffer }] };
const signed = { id: 'AQID', rawId: 'AQID', response: { clientDataJSON: 'e30', authenticatorData: '-_8', signature: 'AQ', userHandle: null }, extensions: {} };

test('passkey: the page receives what a browser would give it', async () => {
  const { get, calls, context } = page(SIGN_IN, Promise.resolve(signed));
  const c = await get({ publicKey, mediation: 'optional' });
  assert.equal(calls[0][0], 'passkey:get');
  assert.equal(calls[0][2].challenge, '-_8D');
  assert.deepEqual([...calls[0][2].allowCredentials], ['AQID']);
  assert.ok(c instanceof context.PublicKeyCredential);
  assert.ok(c.response instanceof context.AuthenticatorAssertionResponse);
  assert.equal(c.id, 'AQID');
  assert.deepEqual([...new Uint8Array(c.response.authenticatorData)], [251, 255]);
  assert.equal(c.response.userHandle, null);
  assert.equal(Object.keys(c.getClientExtensionResults()).length, 0);
});

test('passkey: cancelled here or by the page, other requests untouched', async () => {
  await assert.rejects(page(SIGN_IN, Promise.resolve(null)).get({ publicKey }), { name: 'NotAllowedError' });
  const waiting = page(SIGN_IN, new Promise(() => {}));
  const stop = new AbortController();
  const asked = waiting.get({ publicKey, signal: stop.signal });
  stop.abort();
  await assert.rejects(asked, { name: 'AbortError' });
  assert.deepEqual(waiting.calls[1], ['passkey:cancel', waiting.calls[0][1]]);
  assert.equal(await waiting.get({ password: true }), 'native');
  assert.equal(await waiting.get({ publicKey, mediation: 'conditional' }), 'native');
  assert.equal(page('https://example.com/', null).get({ publicKey }), 'native');
});
