// Playback goes through Apple's own MusicKit JS (amp build, the one the web player uses).
import { writable } from 'svelte/store';
import { setAuth, am, AuthError } from '../api/client.js';
import { moveIndexes } from '../lib/list.js';
import { toQueue, trackId, withAppleId } from '../lib/queue.js';
import { onTrackChange } from './effects.js';
import { tr } from '../i18n/index.js';
import { toast } from '../stores/app.js';

export const player = writable({
  playing: false, item: null, time: 0, duration: 0, volume: 1, shuffle: false, repeat: 0, error: '',
});

// The MusicKit queue as the UI sees it: every item, and the index of the one playing.
export const queue = writable({ items: [], position: -1 });

let mk = null;
let playbackPrefs = {};
let volumeTimer = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(tr('MusicKit JS n’a pas pu être chargé (réseau ?)')));
    document.head.appendChild(s);
  });
}

// Session check before MusicKit starts: a cheap call that needs both tokens.
async function sessionWorks() {
  try { await am('/v1/me/storefront'); return true; } catch (e) { if (e instanceof AuthError) return false; throw e; }
}

// Resolves once MusicKit is configured with a working Apple session.
export async function boot(config) {
  const { language, audioQuality } = config;
  // The Apple session is a persistent cookie (≈ 6 months): sign-in only opens when it is missing or refused.
  let s = await window.app.auth();
  if (!s.cookies['media-user-token']) s = await window.app.signIn();
  setAuth({ developerToken: s.developerToken, userToken: s.cookies['media-user-token'], language, debug: config.debug === true });
  if (!(await sessionWorks())) {
    // First suspect the developer token (Apple may rotate it before its expiry date)…
    s.developerToken = await window.app.refreshDeveloperToken();
    setAuth({ developerToken: s.developerToken });
    if (!(await sessionWorks())) {
      // …then the user session.
      s = await window.app.signIn();
      setAuth({ developerToken: s.developerToken, userToken: s.cookies['media-user-token'] });
    }
  }
  // MusicKit amp reads the web player's session from these keys (same as Cider 1).
  for (const [k, v] of Object.entries(s.cookies)) localStorage.setItem(`music.ampwebplay.${k}`, v);

  const loaded = new Promise((r) => document.addEventListener('musickitloaded', r, { once: true }));
  await loadScript('https://js-cdn.music.apple.com/musickit/v3/amp/musickit.js');
  if (!window.MusicKit?.configure) await loaded;
  mk = (await MusicKit.configure({
    developerToken: s.developerToken,
    app: { name: 'Apple Music', build: '2646.9.0' },
    sourceType: 24,
    suppressErrorDialog: true,
  })) || MusicKit.getInstance();
  setQuality(audioQuality);
  useAppleIds(mk.services?.itemLoader);
  wire();
  await applyPlaybackPrefs(config, { startup: true });
}

// Autoplay sends the ids of the last queue items to Apple, which does not know our "<id>~2" (repeated songs).
function useAppleIds(loader) {
  if (!loader?.createAutoplayStation) return console.warn('[queue] lecture automatique : MusicKit a changé, doublons non corrigés');
  const create = loader.createAutoplayStation.bind(loader);
  loader.createAutoplayStation = (items, options) => create(items.map(withAppleId), options);
}

// Audio settings (simple tab): start volume, remembered volume, autoplay at the end of the queue.
export async function applyPlaybackPrefs(config, { startup = false } = {}) {
  playbackPrefs = config;
  if (!mk) return;
  if ('autoplayEnabled' in mk) mk.autoplayEnabled = config.autoplay === true;
  if (startup) {
    const saved = config.rememberVolume ? await window.app.cacheGet('volume') : null;
    mk.volume = typeof saved === 'number' ? saved : (config.startVolume ?? 1);
  }
}

export function setQuality(q) {
  if (mk) mk.bitrate = MusicKit.PlaybackBitrate?.[q] ?? 256;
}

const failure = (e) => tr('Lecture impossible : {reason}', { reason: e?.errorCode || e?.message || tr('erreur inconnue') });

function wire() {
  const E = MusicKit.Events;
  const sync = () => player.update((p) => ({
    ...p,
    playing: mk.isPlaying,
    item: mk.nowPlayingItem ? { id: trackId(mk.nowPlayingItem.id), attributes: mk.nowPlayingItem.attributes } : null,
    duration: mk.currentPlaybackDuration || 0,
    volume: mk.volume,
    shuffle: mk.shuffleMode === 1,
    repeat: mk.repeatMode,
  }));
  mk.addEventListener(E.playbackStateDidChange, () => {
    sync();
    // Diagnostics: playback waiting for data = an audible gap.
    const S = MusicKit.PlaybackStates;
    if (mk.playbackState === S.waiting || mk.playbackState === S.stalled) console.warn('[lecture] en attente de données audio');
  });
  mk.addEventListener(E.nowPlayingItemDidChange, () => { sync(); onTrackChange(); });
  mk.addEventListener(E.playbackVolumeDidChange, () => {
    sync();
    if (!playbackPrefs.rememberVolume) return;
    clearTimeout(volumeTimer);
    volumeTimer = setTimeout(() => window.app.cacheSet('volume', mk.volume), 500);
  });
  mk.addEventListener(E.shuffleModeDidChange, sync);
  mk.addEventListener(E.repeatModeDidChange, sync);
  mk.addEventListener(E.playbackTimeDidChange, () => player.update((p) => ({
    ...p, time: mk.currentPlaybackTime || 0, duration: mk.currentPlaybackDuration || p.duration,
  })));
  const syncQueue = () => queue.set({
    items: mk.queue.items.map((it) => ({ id: trackId(it.id), type: it.type, attributes: it.attributes })),
    position: mk.queue.position,
  });
  mk.addEventListener(E.queueItemsDidChange, syncQueue);
  mk.addEventListener(E.queuePositionDidChange, syncQueue);
  syncQueue();
  mk.addEventListener(E.mediaPlaybackError, (e) => player.update((p) => ({
    ...p, error: failure(e),
  })));
  sync();
}

// Queue items for MusicKit; throws (shown as a toast, current playback untouched) when nothing can be played.
function prepare(tracks, index) {
  const { list, start } = toQueue(tracks, index);
  if (start < 0) throw new Error(tr('Morceau indisponible sur Apple Music'));
  return { list, start, items: list.map((t) => new MusicKit.MediaItem(t)) };
}

// index: the row to start from; left out, the list plays from its first available track.
export async function playTracks(tracks, index) {
  if (!mk || !tracks.length) return;
  const { list, start, items } = prepare(tracks, index);
  player.update((p) => ({ ...p, error: '' }));
  try {
    await mk.setQueue({ items, startWith: start });
  } catch (e) {
    // shortcut: if MusicKit refuses a mixed list, play the chosen track alone; upgrade if it happens often.
    console.warn('[queue] setQueue(items) refusé, lecture du seul morceau choisi :', e?.message || e);
    const pp = list[start].attributes.playParams;
    await mk.setQueue({ [pp.kind || 'song']: pp.id || trackId(list[start].id) });
  }
  await mk.play();
}

export const playNext = (tracks) => mk?.playNext({ items: prepare(tracks).items });
export const playLater = (tracks) => mk?.playLater({ items: prepare(tracks).items });
// Player buttons and shortcuts: a refusal is shown instead of being lost.
const shown = (fn) => async () => {
  try { await fn(); } catch (e) {
    if (e?.name === 'AbortError') return; // a play cut short by the next click
    console.warn('[lecture] commande refusée :', e?.message || e);
    toast(failure(e), 'error');
  }
};
export const toggle = shown(() => (mk?.isPlaying ? mk.pause() : mk?.play()));
export const next = shown(() => mk?.skipToNextItem());
export const previous = shown(() => (mk?.currentPlaybackTime > 3 ? mk.seekToTime(0) : mk?.skipToPreviousItem()));
export const seek = (t) => mk?.seekToTime(t);
export const setVolume = (v) => { if (mk) mk.volume = v; };
export const toggleShuffle = () => { if (mk) mk.shuffleMode = mk.shuffleMode === 1 ? 0 : 1; };
export const cycleRepeat = () => { if (mk) mk.repeatMode = (mk.repeatMode + 1) % 3; };

// --- Queue editing: only items AFTER the current one are touched (MusicKit does not shift the position). ---
const upcomingStart = () => mk.queue.position + 1;

export function queueJump(index) {
  return mk?.changeToMediaAtIndex(index);
}

// newOrder: the upcoming items (as MediaItems from mk.queue.items) in their new order, possibly fewer.
function replaceUpcoming(newOrder) {
  const start = upcomingStart();
  mk.queue.splice(start, mk.queue.length - start, newOrder);
}

export function queueRemove(indexes) {
  const drop = new Set(indexes);
  const start = upcomingStart();
  replaceUpcoming(mk.queue.items.slice(start).filter((_, i) => !drop.has(start + i)));
}

// Moves the upcoming items at `indexes` (absolute) so they land before absolute index `to`.
export function queueMove(indexes, to) {
  const start = upcomingStart();
  replaceUpcoming(moveIndexes(mk.queue.items.slice(start), indexes.map((i) => i - start), to - start));
}

export function queueClearUpcoming() {
  replaceUpcoming([]);
}
