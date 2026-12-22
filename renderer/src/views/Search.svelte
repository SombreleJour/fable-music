<script module>
  const last = { term: '', results: null };
</script>

<script>
  import TrackList from '../components/TrackList.svelte';
  import * as catalog from '../api/catalog.js';
  import { withKeys } from '../lib/draft.js';
  import { clearSelection } from '../lib/selection.js';
  import { prefs, storefront, go } from '../stores/app.js';
  import { player, playTracks } from '../player/musickit.js';
  import { trackMenu, safe } from '../actions.js';
  import { artwork } from '../lib/format.js';
  import { t } from '../i18n/index.js';

  let { term: initial = '' } = $props();
  // svelte-ignore state_referenced_locally
  let term = $state(initial || last.term);
  let results = $state.raw(last.results);
  let busy = $state(false);
  let selection = $state.raw(clearSelection());
  let timer;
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
      Object.assign(last, { term, results });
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
  {#if results.artists.length}
    <h2>{$t('Artistes')}</h2>
    <p class="chips">
      {#each results.artists.slice(0, 8) as a (a.id)}
        <button class="chip" onclick={() => { term = a.attributes.name; run(); }}>{a.attributes.name}</button>
      {/each}
    </p>
  {/if}
  {#if results.albums.length}
    <h2>{$t('Albums')}</h2>
    <div class="grid">
      {#each results.albums as a (a.id)}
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
