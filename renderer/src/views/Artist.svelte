<script>
  import { onMount } from 'svelte';
  import TrackList from '../components/TrackList.svelte';
  import * as catalog from '../api/catalog.js';
  import * as library from '../api/library.js';
  import { withKeys } from '../lib/draft.js';
  import { clearSelection } from '../lib/selection.js';
  import { prefs, storefront, go, toast } from '../stores/app.js';
  import { player, playTracks } from '../player/musickit.js';
  import { trackMenu, playShuffled, safe } from '../actions.js';
  import { artwork, date } from '../lib/format.js';
  import { t, tr } from '../i18n/index.js';

  let { id } = $props();
  let artist = $state(null);
  let views = $state.raw({});
  let top = $state.raw([]);
  let error = $state('');
  let selection = $state.raw(clearSelection());
  let favorite = $state(false);

  const SECTIONS = [
    ['latest-release', 'Dernière sortie'],
    ['full-albums', 'Albums'],
    ['singles', 'Singles et EP'],
    ['appears-on-albums', 'Apparaît sur'],
  ];

  onMount(async () => {
    try {
      const [a, v] = await Promise.all([
        catalog.artist($storefront, id),
        catalog.artistViews($storefront, id, ['latest-release', 'top-songs', 'full-albums', 'singles', 'appears-on-albums', 'similar-artists']),
      ]);
      if (!a) throw new Error(tr('Artiste introuvable'));
      artist = a;
      views = v;
      top = withKeys(v['top-songs'] || []);
    } catch (e) {
      error = e.message;
    }
  });

  const toggleFavorite = safe(async () => {
    await library.setFavorite('artists', [id], !favorite);
    favorite = !favorite;
    toast(favorite ? 'Artiste ajouté aux favoris ♥' : 'Artiste retiré des favoris');
  });
</script>

{#if error}
  <p class="error">{error}</p>
{:else if !artist}
  <p class="muted">{$t('Chargement…')}</p>
{:else}
  <header class="collection-head">
    {#if artist.attributes.artwork}<img class="cover artist-photo" src={artwork(artist.attributes, 180)} alt="" />{:else}<div class="cover artist-photo placeholder">♪</div>{/if}
    <div class="info">
      <p class="eyebrow">{$t('Artiste')}{artist.attributes.genreNames?.length ? ` · ${artist.attributes.genreNames.join(', ')}` : ''}</p>
      <h1>{artist.attributes.name}</h1>
      <div class="buttons">
        <button class="primary" onclick={safe(() => playTracks(top, 0))} disabled={!top.length}>▶ {$t('Lire')}</button>
        <button onclick={() => playShuffled(top)} disabled={!top.length}>⤮ {$t('Aléatoire')}</button>
        <button onclick={toggleFavorite} title={$t('Les favoris alimentent la page NEW')}>{favorite ? '♥ ' + $t('Retirer des favoris') : '♡ ' + $t('Favori')}</button>
      </div>
    </div>
  </header>

  {#if top.length}
    <section class="section">
      <h2>{$t('Titres populaires')}</h2>
      <TrackList
        tracks={top}
        columns={$prefs.layout.trackColumns.filter((c) => c.id !== 'artist' && c.id !== 'dateAdded')}
        artSize={$prefs.layout.artworkSize}
        bind:selection
        linkArtist={false}
        nowPlayingId={$player.item?.id}
        menu={trackMenu}
        onplay={safe((i) => playTracks(top, i))}
      />
    </section>
  {/if}

  {#each SECTIONS as [key, title]}
    {#if views[key]?.length}
      <section class="section">
        <h2>{$t(title)}</h2>
        <div class="grid">
          {#each views[key] as al (al.id)}
            <button class="card" onclick={() => go('album', { id: al.id })}>
              <img src={artwork(al.attributes, 180)} alt="" loading="lazy" />
              <strong>{al.attributes?.name}</strong>
              <span class="muted">{key === 'appears-on-albums' ? al.attributes?.artistName : date(al.attributes?.releaseDate)}</span>
            </button>
          {/each}
        </div>
      </section>
    {/if}
  {/each}

  {#if views['similar-artists']?.length}
    <section class="section">
      <h2>{$t('Artistes similaires')}</h2>
      <p class="chips">
        {#each views['similar-artists'] as s (s.id)}
          <button class="chip" onclick={() => go('artist', { id: s.id })}>{s.attributes?.name}</button>
        {/each}
      </p>
    </section>
  {/if}
{/if}
