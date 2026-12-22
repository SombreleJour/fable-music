// What an Apple page asks for a sign-in with a phone, checked before anything reaches the phone. No Electron here (tested alone).
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';

export function isApplePage(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'apple.com' || u.hostname.endsWith('.apple.com'));
  } catch { return false; }
}

const isBase64Url = (s, max) => typeof s === 'string' && s.length > 0 && s.length <= max && /^[\w-]+$/.test(s);
const under = (host, domain) => host === domain || host.endsWith(`.${domain}`);

// "prf": the phone receives a hash of what the site gives, never the value itself (WebAuthn, § prf extension).
const salt = (input) => createHash('sha256').update('WebAuthn PRF\0').update(Buffer.from(input, 'base64url')).digest('base64url');

function cleanExtensions({ prf, largeBlob } = {}) {
  const out = {};
  if (prf != null) {
    if (!isBase64Url(prf.first, 8192) || (prf.second != null && !isBase64Url(prf.second, 8192))) throw new Error('option prf illisible');
    out.prf = { eval: { first: salt(prf.first), ...(prf.second != null && { second: salt(prf.second) }) } };
  }
  if (largeBlob === true) out.largeBlob = { read: true };
  return out;
}

const MAX_BLOB = 1024 * 1024;

// The phone's answer, with its optional data as a browser gives it: the blob comes compressed.
export function cleanAnswer({ rawId, response, extensions: { prf, largeBlob } = {} }) {
  const out = {};
  if (prf) out.prf = { first: prf.first, ...(prf.second && { second: prf.second }) };
  if (largeBlob && largeBlob.originalSize <= MAX_BLOB) {
    try {
      const blob = inflateRawSync(Buffer.from(largeBlob.blob, 'base64url'), { maxOutputLength: MAX_BLOB });
      if (blob.length === largeBlob.originalSize) out.largeBlob = blob.toString('base64url');
    } catch { /* unreadable: left out, as if the phone had none */ }
  }
  return { rawId, response, extensions: out };
}

// url: address of the frame that asks, given by Electron (never by the page).
// Only known fields are kept.
export function cleanRequest(url, options) {
  if (!isApplePage(url)) throw new Error('page inattendue');
  const { origin, hostname } = new URL(url);
  const rpId = options?.rpId ?? hostname;
  if (typeof rpId !== 'string' || !under(hostname, rpId) || !under(rpId, 'apple.com')) throw new Error('rpId refusé');
  if (!isBase64Url(options.challenge, 8192)) throw new Error('défi illisible');
  const ids = options.allowCredentials ?? [];
  if (!Array.isArray(ids) || ids.length > 64 || !ids.every((id) => isBase64Url(id, 2048))) throw new Error('liste de clés illisible');
  return {
    origin,
    publicKey: {
      rpId,
      challenge: options.challenge,
      userVerification: ['required', 'preferred', 'discouraged'].includes(options.userVerification) ? options.userVerification : 'preferred',
      allowCredentials: ids.map((id) => ({ type: 'public-key', id })),
      extensions: cleanExtensions(options.extensions ?? {}),
    },
  };
}
