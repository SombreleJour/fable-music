// Favorite artists have no list endpoint: scan library artists with extend=inFavorites (~80 s for 1 600 artists),
// so the result is cached and refreshed in the background.
import { all, am, pool, TimeoutError } from './client.js';
import { mergeReleases } from '../lib/releases.js';

const CACHE_KEY = 'favorite-artists';

async function scanFavorites(onProgress) {
  const artists = await all(
    '/v1/me/library/artists',
    { limit: 100, include: 'catalog', extend: 'inFavorites' },
    (sofar) => onProgress?.(sofar.length),
  );
  return artists
    .filter((a) => a.attributes?.inFavorites)
    .map((a) => ({ id: a.relationships?.catalog?.data?.[0]?.id, name: a.attributes?.name }))
    .filter((a) => a.id);
}

// Returns the cached list at once when there is one; `refresh` resolves with the fresh list.
export async function favoriteArtists({ maxAgeHours = 24, force = false, onProgress } = {}) {
  const cached = await window.app.cacheGet(CACHE_KEY);
  const fresh = cached && Date.now() - cached.at < maxAgeHours * 3_600_000;
  const refresh = () => scanFavorites(onProgress).then(async (list) => {
    await window.app.cacheSet(CACHE_KEY, { at: Date.now(), list });
    return list;
  });
  if (cached && fresh && !force) return { list: cached.list, at: cached.at, refresh: null };
  if (cached && !force) return { list: cached.list, at: cached.at, refresh: refresh() };
  const list = await refresh();
  return { list, at: Date.now(), refresh: null };
}

export async function releases(sf, artists, days) {
  let answered = false;
  let timedOut = null;
  const views = await pool(artists, 8, async (artist) => {
    if (timedOut && !answered) throw timedOut; // Apple is unreachable: do not wait for every artist
    const j = await am(`/v1/catalog/${sf}/artists/${artist.id}`, { query: { views: 'latest-release,full-albums,singles' } })
      .catch((e) => { if (e instanceof TimeoutError) timedOut = e; throw e; });
    answered = true;
    const v = j?.data?.[0]?.views || {};
    return { artist, albums: Object.values(v).flatMap((x) => x.data || []) };
  });
  if (timedOut && !answered) throw timedOut;
  return mergeReleases(views.filter((v) => !v.error), { days });
}
