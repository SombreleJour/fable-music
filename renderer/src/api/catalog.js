import { all, am } from './client.js';

export async function search(sf, term) {
  const j = await am(`/v1/catalog/${sf}/search`, { query: { term, types: 'songs,albums,artists', limit: 25 } });
  const r = j?.results || {};
  return { songs: r.songs?.data || [], albums: r.albums?.data || [], artists: r.artists?.data || [] };
}

export const albumTracks = (sf, id) => all(`/v1/catalog/${sf}/albums/${id}/tracks`, { limit: 100 });

export const album = async (sf, id) => (await am(`/v1/catalog/${sf}/albums/${id}`))?.data?.[0];

export const song = async (sf, id, include) =>
  (await am(`/v1/catalog/${sf}/songs/${id}`, { query: include ? { include } : {} }))?.data?.[0];

export const artist = async (sf, id) => (await am(`/v1/catalog/${sf}/artists/${id}`))?.data?.[0];

// One request per view: a view Apple refuses (400) is simply left out.
export async function artistViews(sf, id, names) {
  const out = {};
  await Promise.all(names.map(async (v) => {
    try {
      // No `limit` here: Apple answers 400 "Limit may not be supplied on this request" (checked 14/12/2026).
      const j = await am(`/v1/catalog/${sf}/artists/${id}`, { query: { views: v } });
      const data = j?.data?.[0]?.views?.[v]?.data;
      if (data?.length) out[v] = data;
    } catch (e) { console.warn(`[artist] vue ${v} indisponible :`, e.message); }
  }));
  return out;
}
