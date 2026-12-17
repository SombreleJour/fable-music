// The single door to Apple: every amp-api call goes through am() / all().
import { tr } from '../i18n/index.js';
const BASE = 'https://amp-api.music.apple.com';

let auth = { developerToken: '', userToken: '', language: 'fr-FR' };
export const setAuth = (a) => { auth = { ...auth, ...a }; };

export class AuthError extends Error {}
export class TimeoutError extends Error {}

// Longest wait for a complete answer. Writes get more: Apple may be applying a long track list.
const READ_TIMEOUT_MS = 30_000;
const WRITE_TIMEOUT_MS = 60_000;

// Called once when Apple answers 401 (session revoked or expired): the app reconnects.
let onAuthError = null;
let authErrorPending = false;
export const setOnAuthError = (fn) => { onAuthError = fn; };

// Apple's `next` keeps only offset-like params: add back the original query (limit, include, extend…).
export function buildUrl(path, query = {}) {
  const url = new URL(path, BASE);
  for (const [k, v] of Object.entries(query)) {
    if (v != null && !url.searchParams.has(k)) url.searchParams.set(k, v);
  }
  return url;
}

export async function am(path, { method = 'GET', timeoutMs = method === 'GET' ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS, ...options } = {}) {
  try {
    return await request(path, { ...options, method, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    if (e?.name !== 'TimeoutError') throw e;
    console.warn('[api] délai dépassé :', method, buildUrl(path).pathname);
    throw new TimeoutError(method === 'GET'
      ? tr('Apple ne répond pas. Vérifie ta connexion, puis réessaie.')
      // A write cut short may still have been applied on Apple's side.
      : tr('Apple n’a pas confirmé à temps. La modification a peut-être été enregistrée : vérifie avant de recommencer.'));
  }
}

async function request(path, { method, body, query, signal }) {
  const url = buildUrl(path, query);
  if (auth.language && !url.searchParams.has('l')) url.searchParams.set('l', auth.language);
  if (auth.debug) console.log('[api]', method, url.pathname + url.search);
  const r = await fetch(url, {
    method,
    headers: {
      authorization: `Bearer ${auth.developerToken}`,
      'media-user-token': auth.userToken,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal, // also covers reading the body
  });
  if (r.status === 401) {
    if (onAuthError && !authErrorPending) { authErrorPending = true; onAuthError(); }
    throw new AuthError(tr('Session Apple expirée ({path})', { path: url.pathname }));
  }
  if (!r.ok) {
    let detail = '';
    try { detail = (await r.json()).errors?.[0]?.detail || ''; } catch { /* no body */ }
    throw Object.assign(new Error(`${method} ${url.pathname} → ${r.status} ${detail}`.trim()), { status: r.status, detail });
  }
  if (r.status === 204) return null;
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}

// Follows every `next` page. onPage lets a view show results while the rest loads.
export async function all(path, query = {}, onPage) {
  const out = [];
  let next = path;
  while (next) {
    const j = await am(next, { query });
    out.push(...(j?.data || []));
    onPage?.(out);
    next = j?.next || null;
  }
  return out;
}

// For the content of a playlist or a folder: Apple answers 404 "No related resources" when it is empty.
// Any other 404 is still an error, and so is this one once a page has arrived: the list would look shorter than it is.
export async function allOrEmpty(path, query, onPage) {
  let started = false;
  try { return await all(path, query, (p) => { started = true; onPage?.(p); }); } catch (e) {
    if (!started && e.status === 404 && /no related resources/i.test(e.detail)) return [];
    throw e;
  }
}

// Same result as all(), but reads meta.total first and fetches the other pages in parallel.
// Falls back to following `next` when Apple gives no total.
export async function allParallel(path, query = {}, onProgress, { pageSize = 100, concurrency = 6 } = {}) {
  const first = await am(path, { query: { ...query, limit: pageSize, offset: 0 } });
  const total = first?.meta?.total;
  const head = first?.data || [];
  if (!total || !first?.next) {
    if (!first?.next) return head;
    const rest = await all(first.next, { ...query, limit: pageSize }, (p) => onProgress?.(head.length + p.length, null));
    return [...head, ...rest];
  }
  const offsets = [];
  for (let o = pageSize; o < total; o += pageSize) offsets.push(o);
  let done = head.length;
  let timedOut = null; // Apple stopped answering: skip the remaining pages instead of waiting for each one
  const pages = await pool(offsets, concurrency, async (offset) => {
    if (timedOut) throw timedOut;
    const j = await am(path, { query: { ...query, limit: pageSize, offset } }).catch((e) => {
      if (e instanceof TimeoutError) timedOut = e;
      throw e;
    });
    done += j?.data?.length || 0;
    onProgress?.(done, total);
    await new Promise((r) => setTimeout(r)); // give the event loop back (audio buffering) between pages
    return j?.data || [];
  });
  const failed = pages.find((p) => p?.error);
  if (failed) throw failed.error;
  return [...head, ...pages.flat()];
}

// Runs fn over items with at most `limit` calls in flight.
export async function pool(items, limit, fn) {
  const results = new Array(items.length);
  let i = 0;
  const worker = async () => {
    while (i < items.length) {
      const n = i++;
      try { results[n] = await fn(items[n]); } catch (e) { results[n] = { error: e }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
