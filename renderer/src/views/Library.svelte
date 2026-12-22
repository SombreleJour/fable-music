<script module>
  // Albums kept between visits; songs live in the shared librarySongs store (actions update it).
  const cache = { albums: null };
</script>

<script>
  import { onMount, onDestroy } from 'svelte';
  import TrackList from '../components/TrackList.svelte';
  import * as library from '../api/library.js';
  import { selectAll, clearSelection } from '../lib/selection.js';
  import { prefs, go, viewKeys, librarySongs, toast } from '../stores/app.js';
  import { player, playTracks } from '../player/musickit.js';
  import { trackMenu, playShuffled, safe } from '../actions.js';
  import { ensureLibrary, libraryStatus } from '../stores/library.js';
  import { t, tr } from '../i18n/index.js';
  import { artwork } from '../lib/format.js';
  import { filterItems } from '../lib/search.js';

  let { tab = 'songs' } = $props();
  let songs = $derived($librarySongs || []);
  let albums = $state.raw(cache.albums || []);
  let loading = $state('');
  let filter = $state('');
  let selection = $state.raw(clearSelection());
  const ALBUM_LIMIT = 600;

  const texts = ({ attributes: a }) => [a?.name, a?.artistName, a?.albumName];
  let shownSongs = $derived(filterItems(songs, filter, texts));
  let shownAlbums = $derived(filterItems(albums, filter, texts));

  async function load(force = false) {
    if (tab === 'songs') await ensureLibrary({ force });
    if (tab === 'albums' && (force || !cache.albums)) {
      loading = tr('Chargement des albums…');
      try {
        cache.albums = albums = await library.albums((p) => { loading = `${tr('Chargement des albums…')} ${p.length}`; });
      } finally {
        loading = '';
      }
    }
  }

  // Shuffle the WHOLE library (not just what is shown or filtered).
  const shuffleAll = safe(async () => {
    const all = $librarySongs || (await ensureLibrary());
    if (!all.length) return;
    // shortcut: the full library goes into one MusicKit queue; cap it if very large libraries turn out slow to start.
    await playShuffled(all);
    toast(tr('Lecture aléatoire de {n} morceaux', { n: all.length }));
  });

  const onKey = (action) => {
    if (action === 'selectAll') { selection = selectAll(shownSongs.map((t) => t.key)); return true; }
    if (action === 'clearSelection') { selection = clearSelection(); return true; }
    return false;
  };
  onMount(() => { viewKeys.handler = onKey; safe(load)(); });
  onDestroy(() => { if (viewKeys.handler === onKey) viewKeys.handler = null; });
</script>

<header class="page-head">
  <h1>{$t('Bibliothèque')}</h1>
  <button class="primary" onclick={shuffleAll} disabled={!!loading || (!$librarySongs && !!$libraryStatus)} title={$t('Lire toute la bibliothèque en aléatoire')}>⤮ {$t('Aléatoire')}</button>
  <nav class="tabs">
    <button class:active={tab === 'songs'} onclick={() => go('library', { tab: 'songs' })}>{$t('Morceaux')}</button>
    <button class:active={tab === 'albums'} onclick={() => go('library', { tab: 'albums' })}>{$t('Albums')}</button>
  </nav>
  <input class="filter" bind:value={filter} placeholder={$t('Filtrer…')} aria-label={$t('Filtrer la bibliothèque')} />
  <button onclick={safe(() => load(true))} disabled={!!loading || !!$libraryStatus} title={$t('Recharger depuis Apple')}>⟳</button>
</header>
{#if loading || $libraryStatus}<p class="muted">{loading || $libraryStatus}</p>{/if}

{#if tab === 'songs'}
  <TrackList
    tracks={shownSongs}
    columns={$prefs.layout.trackColumns}
    artSize={$prefs.layout.artworkSize}
    bind:selection
    limit={500}
    nowPlayingId={$player.item?.id}
    menu={trackMenu}
    onplay={safe((i) => playTracks(shownSongs, i))}
  />
{:else}
  <div class="grid">
    {#each shownAlbums.slice(0, ALBUM_LIMIT) as a (a.id)}
      <button class="card" onclick={() => go('album', { id: a.id, library: true })}>
        <img src={artwork(a.attributes, 180)} alt="" loading="lazy" />
        <strong>{a.attributes.name}</strong>
        <span class="muted">{a.attributes.artistName}</span>
      </button>
    {/each}
  </div>
  {#if shownAlbums.length > ALBUM_LIMIT}
    <p class="more">{$t('{n} albums de plus : affine le filtre pour les voir.', { n: shownAlbums.length - ALBUM_LIMIT })}</p>
  {/if}
{/if}
