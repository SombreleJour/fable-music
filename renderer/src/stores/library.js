// Library songs: shown at once from the disk cache, then refreshed from Apple in the background.
import { writable, get } from 'svelte/store';
import { allParallel } from '../api/client.js';
import { withKeys } from '../lib/draft.js';
import { librarySongs } from './app.js';
import { withDateFallback, withAddedDate } from '../api/library.js';
import { tr } from '../i18n/index.js';

const CACHE_KEY = 'library-songs';
export const libraryStatus = writable(''); // progress text, '' when idle

let loading = null;
let refreshedThisSession = false;

export function ensureLibrary({ force = false } = {}) {
  if (loading) return loading;
  loading = (async () => {
    if (!get(librarySongs)) {
      const cached = await window.app.cacheGet(CACHE_KEY);
      if (cached?.list?.length) librarySongs.set(withKeys(cached.list));
    }
    if (force || !refreshedThisSession || !get(librarySongs)) {
      const hadCache = !!get(librarySongs);
      const label = tr(hadCache ? 'Mise à jour de la bibliothèque…' : 'Chargement de la bibliothèque…');
      libraryStatus.set(label);
      const started = performance.now();
      // 2 pages at a time (not 6): the refresh runs while music plays, on the same thread as MusicKit.
      const list = await withDateFallback((query) => allParallel('/v1/me/library/songs', query, (n, total) => {
        libraryStatus.set(`${label} ${n}${total ? ` / ${total}` : ''}`);
      }, { concurrency: 2 }));
      const plain = list.map(withAddedDate); // also drops the included albums: the cache stays small
      await window.app.cacheSet(CACHE_KEY, { at: Date.now(), list: plain });
      librarySongs.set(withKeys(plain));
      refreshedThisSession = true;
      console.log(`[bibliothèque] ${plain.length} morceaux relus en ${Math.round(performance.now() - started)} ms`);
    }
    return get(librarySongs);
  })().finally(() => {
    loading = null;
    libraryStatus.set('');
  });
  return loading;
}

// After adding to the library: the next visit re-reads Apple (the cached list stays shown meanwhile).
export function markLibraryStale() {
  refreshedThisSession = false;
}
