// Library songs: shown at once from the disk cache, then refreshed from Apple in the background.
import { writable, get } from 'svelte/store';
import { allParallel } from '../api/client.js';
import { withKeys } from '../lib/draft.js';
import { librarySongs } from './app.js';
import { withDateFallback, withAddedDate } from '../api/library.js';
import { noteFirstSeen, withFirstSeen } from '../lib/firstseen.js';
import { tr } from '../i18n/index.js';

const CACHE_KEY = 'library-songs';
const SEEN_KEY = 'first-seen';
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
      const dated = list.map(withAddedDate); // also drops the included albums: the cache stays small
      // Compared with the list on disk, not the one on screen: actions change the latter.
      const [prior, seen] = [await window.app.cacheGet(CACHE_KEY), await window.app.cacheGet(SEEN_KEY)];
      const notes = noteFirstSeen(dated, prior?.list, seen, new Date().toISOString());
      await window.app.cacheSet(SEEN_KEY, notes);
      const plain = withFirstSeen(dated, notes);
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

// The tracks of a playlist, with the days noted here for those Apple does not date.
export const withNotedDates = async (tracks) => (
  tracks.every((t) => t.attributes?.dateAdded) ? tracks : withFirstSeen(tracks, await window.app.cacheGet(SEEN_KEY))
);
