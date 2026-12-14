// Library songs: shown at once from the disk cache, then refreshed from Apple in the background.
import { writable, get } from 'svelte/store';
import { allParallel } from '../api/client.js';
import { withKeys } from '../lib/draft.js';
import { librarySongs } from './app.js';
import { ADDED_DATE_QUERY, withAddedDate } from '../api/library.js';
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
      libraryStatus.set(tr(hadCache ? 'Mise à jour de la bibliothèque…' : 'Chargement de la bibliothèque…'));
      const list = await allParallel('/v1/me/library/songs', ADDED_DATE_QUERY, (n, total) => {
        libraryStatus.set(`${tr(hadCache ? 'Mise à jour de la bibliothèque…' : 'Chargement de la bibliothèque…')} ${n}${total ? ` / ${total}` : ''}`);
      });
      const plain = list.map(withAddedDate); // also drops the included albums: the cache stays small
      await window.app.cacheSet(CACHE_KEY, { at: Date.now(), list: plain });
      librarySongs.set(withKeys(plain));
      refreshedThisSession = true;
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
