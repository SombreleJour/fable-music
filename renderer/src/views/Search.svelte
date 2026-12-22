<script module>
  const last = { term: '', results: null, allAlbums: false, close: [] };
</script>

<script>
  import TrackList from '../components/TrackList.svelte';
  import * as catalog from '../api/catalog.js';
  import { withKeys } from '../lib/draft.js';
  import { clearSelection } from '../lib/selection.js';
  import { prefs, storefront, go, librarySongs } from '../stores/app.js';
  import { player, playTracks } from '../player/musickit.js';
  import { trackMenu, safe } from '../actions.js';
  import { artwork } from '../lib/format.js';
  import { closeNames } from '../lib/search.js';
  import { t } from '../i18n/index.js';

  let { term: initial = '' } = $props();
  // svelte-ignore state_referenced_locally
  let term = $state(initial || last.term);
  let results = $state.raw(last.results);
  let busy = $state(false);
  let selection = $state.raw(clearSelection());
  let timer;
  // Albums: one row, so the songs stay in sight, until the user asks for all of them.
  let allAlbums = $state(last.allAlbums);
  let gridEl = $state(null);
  let gridWidth = $state(0);
  let perRow = $derived(gridWidth && gridEl ? getComputedStyle(gridEl).gridTemplateColumns.split(' ').length : 1);
  let shownAlbums = $derived(allAlbums ? results.albums : results.albums.slice(0, perRow));
  function toggleAlbums() { last.allAlbums = allAlbums = !allAlbums; }
  let close = $state.raw(last.close); // names of the library close to a text Apple does not know
  let asked = 0; // only the latest search may show its results

  function onInput() {
    clearTimeout(timer);
    timer = setTimeout(run, 400);
  }

  const run = safe(async () => {
    const q = term.trim();
    const mine = ++asked;
    if (!q) return void (busy = false);
    busy = true;
    try {
      const r = await catalog.search($storefront, q);
      if (mine !== asked) return;
      results = { ...r, songs: withKeys(r.songs) };
      allAlbums = false;
      close = r.songs.length || r.albums.length || r.artists.length
        ? [] : closeNames(($librarySongs || []).map((s) => s.attributes?.artistName || ''), q);
      Object.assign(last, { term, results, allAlbums, close });
      selection = clearSelection();
    } finally {
      if (mine === asked) busy = false;
    }
  });

  const focus = (el) => el.focus();
  // "Aller à l’artiste" arrives here with the artist's name.
  // svelte-ignore state_referenced_locally
  if (initial && initial !== last.term) run();
</script>

<header class="page-head">
  <h1>{$t('Rechercher')}</h1>
  <input class="search" bind:value={term} oninput={onInput} onkeydown={(e) => e.key === 'Enter' && run()} placeholder={$t('Artistes, morceaux, albums…')} use:focus aria-label={$t('Rechercher dans Apple Music')} />
  {#if busy}<span class="muted">…</span>{/if}
</header>

{#if results}
  {#if close.length}
    <p class="chips">
      <span class="muted">{$t('Essaie avec :')}</span>
      {#each close as name (name)}
        <button class="chip" onclick={() => { term = name; run(); }}>{name}</button>
      {/each}
    </p>
  {/if}
  {#if results.artists.length}
    <h2>{$t('Artistes')}</h2>
    <p class="chips">
      {#each results.artists.slice(0, 8) as a (a.id)}
        <button class="chip artist" onclick={() => { term = a.attributes.name; run(); }}>
          {#if a.attributes.artwork}<img src={artwork(a.attributes, 40)} alt="" loading="lazy" />{:else}<span class="no-photo" aria-hidden="true">♪</span>{/if}
          {a.attributes.name}
        </button>
      {/each}
    </p>
  {/if}
  {#if results.albums.length}
    <div class="title-row">
      <h2>{$t('Albums')}</h2>
      {#if allAlbums || results.albums.length > perRow}
        <button class="small" onclick={toggleAlbums} aria-expanded={allAlbums}>{$t(allAlbums ? 'Réduire' : 'Tout afficher')}</button>
      {/if}
    </div>
    <div class="grid" bind:this={gridEl} bind:clientWidth={gridWidth}>
      {#each shownAlbums as a (a.id)}
        <button class="card" onclick={() => go('album', { id: a.id })}>
          <img src={artwork(a.attributes, 180)} alt="" loading="lazy" />
          <strong>{a.attributes.name}</strong>
          <span class="muted">{a.attributes.artistName}</span>
        </button>
      {/each}
    </div>
  {/if}
  <h2>{$t('Morceaux')}</h2>
  <TrackList
    tracks={results.songs}
    columns={$prefs.layout.trackColumns.filter((c) => c.id !== 'dateAdded')}
    artSize={$prefs.layout.artworkSize}
    bind:selection
    nowPlayingId={$player.item?.id}
    menu={trackMenu}
    onplay={safe((i) => playTracks(results.songs, i))}
  />
{/if}
