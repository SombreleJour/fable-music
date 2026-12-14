// "Which artist / which album is this song?" — resolved on click, then kept in memory.
import { get } from 'svelte/store';
import { am } from './client.js';
import { storefront } from '../stores/app.js';

const cache = new Map();

// Catalog id of a song from any source: catalog list, library list, MusicKit's now-playing item.
export function catalogIdOf(t) {
  if (t?.type === 'songs') return t.id;
  const pp = t?.attributes?.playParams;
  if (pp?.catalogId) return pp.catalogId;
  if (pp && !pp.isLibrary && /^\d+$/.test(pp.id || '')) return pp.id;
  return /^\d+$/.test(t?.id || '') ? t.id : null;
}

// Album id straight from a catalog URL (…/album/<slug>/<id>?i=<song>), no request needed.
export const albumIdFromUrl = (url) => url?.match(/\/album\/[^/]+\/(\d+)/)?.[1] || null;

export function resolveSong(t) {
  const cid = catalogIdOf(t);
  const key = cid ? `c:${cid}` : `l:${t.id}`;
  if (!cache.has(key)) {
    const p = (async () => {
      if (cid) {
        const j = await am(`/v1/catalog/${get(storefront)}/songs/${cid}`, { query: { include: 'artists,albums' } });
        const s = j?.data?.[0];
        const al = s?.relationships?.albums?.data?.[0];
        return {
          artists: (s?.relationships?.artists?.data || []).map((a) => ({ id: a.id, name: a.attributes?.name })),
          album: al ? { id: al.id, library: false } : null,
        };
      }
      // Uploaded song (no catalog twin): library album; the artist falls back to a search.
      const j = await am(`/v1/me/library/songs/${t.id}`, { query: { include: 'albums,artists' } });
      const s = j?.data?.[0];
      const al = s?.relationships?.albums?.data?.[0];
      return {
        artists: (s?.relationships?.artists?.data || []).map((a) => ({ id: null, name: a.attributes?.name })),
        album: al ? { id: al.id, library: true } : null,
      };
    })();
    cache.set(key, p);
    p.catch(() => cache.delete(key)); // retry next time
  }
  return cache.get(key);
}
