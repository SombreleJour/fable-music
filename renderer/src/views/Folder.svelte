<script>
  import { untrack } from 'svelte';
  import { folders, playlists, go, popup } from '../stores/app.js';
  import { buildTree, contents } from '../lib/folders.js';
  import { createPlaylistIn, createFolder, renameFolder, deleteFolder, manageFolder, folderMenu } from '../folderActions.js';
  import { playlistMenu } from '../playlistActions.js';
  import { artwork, plural } from '../lib/format.js';
  import { t } from '../i18n/index.js';
  import Icon from '../components/Icon.svelte';

  let { id } = $props();
  let folder = $derived($folders.find((f) => f.id === id));
  let inside = $derived.by(() => {
    const find = (node) => (node.folder?.id === id ? node : node.folders.map(find).find(Boolean));
    return find(buildTree($folders, $playlists)) ?? { folders: [], playlists: [] };
  });
  const count = (f) => contents($folders, $playlists, f.id).playlists.length;

  let nameInput = $state('');
  let shown = { id: null, name: '' };
  $effect(() => {
    const name = folder?.attributes.name ?? '';
    // Folders are re-read regularly: a name being typed is left alone.
    if (id !== shown.id || untrack(() => nameInput) === shown.name) nameInput = name;
    shown = { id, name };
  });
  async function commitName() {
    const name = nameInput.trim();
    if (name && folder) await renameFolder(folder, name);
    nameInput = folder?.attributes.name ?? '';
  }
  const menu = (e, items) => { e.preventDefault(); popup.set({ x: e.clientX, y: e.clientY, items }); };
  function pageMenu(e) {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    popup.set({ x: r.left, y: r.bottom + 4, items: folderMenu(folder, true) });
  }
</script>

{#if !folder}
  <p class="muted">{$t('Ce dossier n’existe plus.')}</p>
{:else}
  <div class="folder-page" data-drop={id}>
  <header class="collection-head">
    <div class="cover placeholder"><Icon name="folder" size={84} /></div>
    <div class="info">
      <p class="eyebrow">{$t('Dossier')}</p>
      <input class="title-input" bind:value={nameInput} onblur={commitName} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} aria-label={$t('Nom du dossier')} />
      <p class="muted">{plural(count(folder), 'playlist', 'playlists')}</p>
      <div class="buttons">
        <button class="primary" onclick={() => manageFolder(folder)}>{$t('Ajouter ou retirer des playlists…')}</button>
        <button onclick={() => createPlaylistIn(id)}>＋ {$t('Nouvelle playlist')}</button>
        <button onclick={() => createFolder(id)}>＋ {$t('Nouveau dossier')}</button>
        <button class="danger" onclick={() => deleteFolder(folder)}>{$t('Supprimer le dossier…')}</button>
        <button class="more-btn always" onclick={pageMenu} title={$t('Options du dossier')} aria-label={$t('Options du dossier')}>⋯</button>
      </div>
    </div>
  </header>

  {#if inside.folders.length || inside.playlists.length}
    <div class="grid">
      {#each inside.folders as { folder: f } (f.id)}
        <button class="card" data-drop={f.id} onclick={() => go('folder', { id: f.id })} oncontextmenu={(e) => menu(e, folderMenu(f))}>
          <span class="card-cover"><Icon name="folder" size={64} /></span>
          <strong>{f.attributes.name}</strong>
          <span class="muted">{plural(count(f), 'playlist', 'playlists')}</span>
        </button>
      {/each}
      {#each inside.playlists as p (p.id)}
        <button class="card" onclick={() => go('playlist', { id: p.id })} oncontextmenu={(e) => menu(e, playlistMenu(p))}>
          {#if p.attributes.artwork}<img src={artwork(p.attributes, 180)} alt="" loading="lazy" />{:else}<span class="card-cover">♪</span>{/if}
          <strong>{p.attributes.name}</strong>
        </button>
      {/each}
    </div>
  {:else}
    <p class="empty">{$t('Ce dossier est vide : utilise « Ajouter ou retirer des playlists… », ou glisse une playlist ici.')}</p>
  {/if}
  </div>
{/if}
