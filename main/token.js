// Developer token: the one music.apple.com's own web player ships in its main bundle.
import fs from 'node:fs/promises';
import path from 'node:path';

const JWT = /eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g;
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

const TIMEOUT_MS = 30_000;

const jwtPayload = (jwt) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString());

// The bundle holds several JWTs: keep the one valid for apple.com origins that expires last.
export function pickToken(text, now = Date.now()) {
  let best = null;
  for (const jwt of new Set(text.match(JWT) || [])) {
    let p;
    try { p = jwtPayload(jwt); } catch { continue; }
    const origins = [].concat(p.root_https_origin || []);
    if (!origins.some((o) => String(o).includes('apple.com'))) continue;
    if (!p.exp || p.exp * 1000 <= now) continue;
    if (!best || p.exp > best.exp) best = { token: jwt, exp: p.exp };
  }
  return best;
}

export function findBundlePath(html) {
  return html.match(/\/assets\/index[~-][\w-]+\.js/)?.[0] || null;
}

export async function getDeveloperToken(dataDir, { fetchImpl = fetch, force = false } = {}) {
  const cacheFile = path.join(dataDir, 'developer-token.json');
  let cached = null;
  if (!force) {
    try { cached = JSON.parse(await fs.readFile(cacheFile, 'utf8')); } catch { /* no cache yet */ }
    if (cached?.exp * 1000 > Date.now() + 86_400_000) return cached.token; // refetch one day before expiry
  }
  try { return await fetchToken(cacheFile, fetchImpl); } catch (e) {
    if (cached?.exp * 1000 > Date.now()) return cached.token; // still valid: good enough until Apple answers
    throw e;
  }
}

async function fetchToken(cacheFile, fetchImpl) {
  const get = async (url) => {
    const r = await fetchImpl(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!r.ok) throw new Error(`GET ${url} → ${r.status}`);
    return r.text();
  };
  const bundle = findBundlePath(await get('https://music.apple.com/'));
  if (!bundle) throw new Error('Bundle du lecteur web introuvable sur music.apple.com');
  const best = pickToken(await get('https://music.apple.com' + bundle));
  if (!best) throw new Error('Jeton développeur introuvable dans le bundle (Apple a peut-être changé son format)');
  await fs.writeFile(cacheFile, JSON.stringify(best));
  return best.token;
}
