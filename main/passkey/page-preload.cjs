// Runs in Apple's sign-in pages: answers their passkey requests, which Electron leaves pending for ever.
const { contextBridge, ipcRenderer } = require('electron');

// Runs in the page itself: it can only use its two arguments.
function answerInPage(ask, cancel) {
  const native = CredentialsContainer.prototype.get;
  const text = (data) => {
    const bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data);
    return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const buffer = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)).buffer;
  const build = (proto, values) => Object.create(proto, Object.fromEntries(
    Object.entries(values).map(([k, value]) => [k, { value, enumerable: true }]),
  ));
  const results = ({ prf, largeBlob }, as) => ({
    ...(prf && { prf: { results: Object.fromEntries(Object.entries(prf).map(([k, v]) => [k, as(v)])) } }),
    ...(largeBlob !== undefined && { largeBlob: { blob: as(largeBlob) } }),
  });
  const credential = (c) => build(PublicKeyCredential.prototype, {
    id: c.rawId,
    rawId: buffer(c.rawId),
    type: 'public-key',
    authenticatorAttachment: 'cross-platform',
    response: build(AuthenticatorAssertionResponse.prototype, {
      clientDataJSON: buffer(c.response.clientDataJSON),
      authenticatorData: buffer(c.response.authenticatorData),
      signature: buffer(c.response.signature),
      userHandle: c.response.userHandle ? buffer(c.response.userHandle) : null,
    }),
    getClientExtensionResults: () => results(c.extensions, buffer),
    toJSON: () => ({
      id: c.rawId, rawId: c.rawId, response: c.response, type: 'public-key', authenticatorAttachment: 'cross-platform',
      clientExtensionResults: results(c.extensions, (s) => s),
    }),
  });

  CredentialsContainer.prototype.get = async function get(options) {
    const key = options?.publicKey;
    // "conditional" only fills in a form field, without any window: left as it was.
    if (!key || options.mediation === 'conditional') return native.call(this, options);
    const { signal } = options;
    signal?.throwIfAborted();
    const id = crypto.randomUUID();
    const { prf, largeBlob } = key.extensions ?? {};
    const aborted = new Promise((_, reject) => {
      signal?.addEventListener('abort', () => { cancel(id); reject(signal.reason); }, { once: true });
    });
    const answer = await Promise.race([aborted, ask(id, {
      challenge: text(key.challenge),
      rpId: key.rpId,
      userVerification: key.userVerification,
      allowCredentials: (key.allowCredentials ?? []).map((c) => text(c.id)),
      extensions: {
        ...(prf?.eval?.first && { prf: { first: text(prf.eval.first), ...(prf.eval.second && { second: text(prf.eval.second) }) } }),
        ...(largeBlob?.read && { largeBlob: true }),
      },
    })]);
    if (!answer) throw new DOMException('The operation either timed out or was not allowed.', 'NotAllowedError');
    return credential(answer);
  };
}

if (location.protocol === 'https:' && /(^|\.)apple\.com$/.test(location.hostname)) {
  contextBridge.executeInMainWorld({
    func: answerInPage,
    args: [
      (id, options) => ipcRenderer.invoke('passkey:get', id, options),
      (id) => ipcRenderer.send('passkey:cancel', id),
    ],
  });
}
