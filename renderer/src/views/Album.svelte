<script>
  import { onMount } from 'svelte';
  import TrackList from '../components/TrackList.svelte';
  import * as library from '../api/library.js';
  import * as catalog from '../api/catalog.js';
  import { withKeys } from '../lib/draft.js';
  import { clearSelection } from '../lib/selection.js';
  import { prefs, storefront } from '../stores/app.js';
  import { player, playTracks } from '../player/musickit.js';
  import { trackMenu, playShuffled, addToPlaylist, addCatalogToLibrary, openArtist, safe } from '../actions.js';
  import { go } from '../stores/app.js';
  import { t } from '../i18n/index.js';
  import { artwork, date } from '../lib/format.js';

  let { id, library: isLibrary = false } = $props();
  let album = $state(null);
  let tracks = $state.raw([]);
  let error = $state('');
  let selection = $state.raw(clearSelection());

  onMount(async () => {
    try {
      if (isLibrary) {
        album = await library.album(id);
        tracks = withKeys(await library.albumTracks(id));
      } else {
        album = await catalog.album($storefront, id);
        tracks = withKeys(await catalog.albumTracks($storefront, id));
      }
    } catch (e) {
      error = e.message;
    }
  });
</script>

{#if error}
  <p class="error">{error}</p>
{:else if !album}
  <p class="muted">{$t('Chargement…')}</p>
{:else}
  <header class="collection-head">
    <img class="cover" src={artwork(album.attributes, 180)} alt="" />
    <div class="info">
      <p class="eyebrow">{$t(album.attributes.isSingle ? 'Single' : 'Album')}</p>
      <h1>{album.attributes.name}</h1>
      <p>
        <button class="link" onclick={(e) => {
          const artistId = !isLibrary && album.relationships?.artists?.data?.[0]?.id;
          if (artistId) go('artist', { id: artistId }); else if (tracks[0]) openArtist(tracks[0], e);
        }}>{album.attributes.artistName}</button> · {date(album.attributes.releaseDate)}
      </p>
      <div class="buttons">
        <button class="primary" onclick={safe(() => playTracks(tracks))} disabled={!tracks.length}>▶ {$t('Lire')}</button>
        <button onclick={() => playShuffled(tracks)} disabled={!tracks.length}>⤮ {$t('Aléatoire')}</button>
        <button onclick={() => addToPlaylist(tracks)} disabled={!tracks.length}>{$t('Ajouter à une playlist…')}</button>
        {#if !isLibrary}<button onclick={() => addCatalogToLibrary([{ id, type: 'albums' }])}>＋ {$t('Bibliothèque')}</button>{/if}
      </div>
    </div>
  </header>
  <TrackList
    {tracks}
    columns={$prefs.layout.trackColumns.filter((c) => c.id !== 'album' && (isLibrary || c.id !== 'dateAdded'))}
    artSize={$prefs.layout.artworkSize}
    bind:selection
    linkAlbum={false}
    nowPlayingId={$player.item?.id}
    menu={trackMenu}
    onplay={safe((i) => playTracks(tracks, i))}
  />
{/if}
