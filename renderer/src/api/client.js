// The single door to Apple: every amp-api call goes through am() / all().
import { tr } from '../i18n/index.js';
const BASE = 'https://amp-api.music.apple.com';

let auth = { developerToken: '', userToken: '', language: 'fr-FR' };
export const setAuth = (a) => { auth = { ...auth, ...a }; };

export class AuthError extends Error {}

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

export async function am(path, { method = 'GET', body, query } = {}) {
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
  });
  if (r.status === 401) {
    if (onAuthError && !authErrorPending) { authErrorPending = true; onAuthError(); }
    throw new AuthError(tr('Session Apple expirée ({path})', { path: url.pathname }));
  }
  if (!r.ok) {
    let detail = '';
    try { detail = (await r.json()).errors?.[0]?.detail || ''; } catch { /* no body */ }
    throw new Error(`${method} ${url.pathname} → ${r.status} ${detail}`.trim());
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
  const pages = await pool(offsets, concurrency, async (offset) => {
    const j = await am(path, { query: { ...query, limit: pageSize, offset } });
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
