<script module>
  const last = { data: null, at: 0, artists: 0, days: 0 };
</script>

<script>
  import { onMount } from 'svelte';
  import * as news from '../api/new.js';
  import { filterKind } from '../lib/releases.js';
  import { prefs, storefront, go, toast } from '../stores/app.js';
  import { artwork, date } from '../lib/format.js';
  import { t, tr, locale } from '../i18n/index.js';

  let tab = $state('all');
  let data = $state.raw(last.data);
  let favoritesAt = $state(last.at);
  let artistCount = $state(last.artists);
  let status = $state('');
  let showUpcoming = $state(false);

  const KIND = { album: 'Album', single: 'Single', ep: 'EP' };
  let shown = $derived(data ? filterKind(data.recent, tab) : []);

  async function load({ force = false } = {}) {
    try {
      status = tr(force ? 'Lecture de tes artistes favoris (environ 1 min 30)…' : 'Chargement…');
      const fav = await news.favoriteArtists({
        force,
        maxAgeHours: $prefs.config.favoritesRefreshHours,
        onProgress: (n) => (status = tr('Lecture de tes artistes favoris… {n} artistes parcourus', { n })),
      });
      await show(fav.list, fav.at);
      if (fav.refresh) {
        status = tr('Liste des favoris en cours de rafraîchissement…');
        await show(await fav.refresh, Date.now());
      }
      status = '';
    } catch (e) {
      status = '';
      toast(e.message, 'error');
    }
  }

  async function show(artists, at) {
    const days = $prefs.config.newDays;
    data = await news.releases($storefront, artists, days);
    favoritesAt = at;
    artistCount = artists.length;
    Object.assign(last, { data, at, artists: artists.length, days });
  }

  onMount(() => { if (!last.data || last.days !== $prefs.config.newDays) load(); });
</script>

<header class="page-head">
  <h1>NEW</h1>
  <nav class="tabs">
    <button class:active={tab === 'all'} onclick={() => (tab = 'all')}>{$t('Tout')}</button>
    <button class:active={tab === 'albums'} onclick={() => (tab = 'albums')}>{$t('Albums')}</button>
    <button class:active={tab === 'singles'} onclick={() => (tab = 'singles')}>{$t('Singles et EP')}</button>
  </nav>
  <button onclick={() => load({ force: true })} disabled={!!status} title={$t('Relire la liste de tes artistes favoris')}>⟳ {$t('Favoris')}</button>
</header>
<p class="muted">
  {#if status}{status}{:else if data}
    {$t('{n} artistes favoris · {days} derniers jours · favoris lus le {when}', { n: artistCount, days: $prefs.config.newDays, when: new Date(favoritesAt).toLocaleString(locale()) })}
  {/if}
</p>

{#if data}
  {#if !shown.length}<p class="muted">{$t('Aucune sortie sur la période.')}</p>{/if}
  <div class="grid">
    {#each shown as r (r.id)}
      <div class="card-wrap">
        <button class="card" onclick={() => go('album', { id: r.id })}>
          <img src={artwork(r.attributes, 180)} alt="" loading="lazy" />
          <strong>{r.attributes.name}</strong>
        </button>
        <button class="link" onclick={() => go('artist', { id: r.artist.id })}>{r.attributes.artistName}</button>
        <span class="badge">{$t(KIND[r.kind])} · {date(r.attributes.releaseDate)}</span>
      </div>
    {/each}
  </div>

  <section class="upcoming">
    <button class="tab-toggle" onclick={() => (showUpcoming = !showUpcoming)} aria-expanded={showUpcoming}>
      {showUpcoming ? '▾' : '▸'} {$t('À venir ({n})', { n: data.upcoming.length })}
    </button>
    {#if showUpcoming}
      {#if data.upcoming.length}
        <div class="grid">
          {#each data.upcoming as r (r.id)}
            <div class="card-wrap">
        <button class="card" onclick={() => go('album', { id: r.id })}>
          <img src={artwork(r.attributes, 180)} alt="" loading="lazy" />
          <strong>{r.attributes.name}</strong>
        </button>
        <button class="link" onclick={() => go('artist', { id: r.artist.id })}>{r.attributes.artistName}</button>
        <span class="badge">{$t(KIND[r.kind])} · {date(r.attributes.releaseDate)}</span>
      </div>
          {/each}
        </div>
      {:else}
        <p class="muted">{$t('Aucune sortie annoncée trouvée. Apple ne publie pas toujours les précommandes par cette voie.')}</p>
      {/if}
    {/if}
  </section>
{/if}
