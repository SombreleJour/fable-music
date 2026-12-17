<script>
  import { route, go, playlists, folders, pinned } from '../stores/app.js';
  import { createPlaylistIn, createFolder, moveTo, folderMenu } from '../folderActions.js';
  import { playlistMenu } from '../playlistActions.js';
  import { ROOT, buildTree, canMove } from '../lib/folders.js';
  import { pointerDrag } from '../lib/pointerdrag.js';
  import { t } from '../i18n/index.js';
  import ContextMenu from './ContextMenu.svelte';
  import Icon from './Icon.svelte';
  import { onMount } from 'svelte';

  let { onsignout, onswitch } = $props();
  let ctx = $state(null);
  let open = $state(false); // "Playlists" section, folded by default
  let unfolded = $state.raw([]); // ids of the unfolded folders
  onMount(async () => {
    const saved = await window.app.cacheGet('sidebar');
    open = !!saved?.playlistsOpen;
    unfolded = saved?.openFolders || [];
  });
  const remember = () => window.app.cacheSet('sidebar', { playlistsOpen: open, openFolders: unfolded });
  function toggleOpen() {
    open = !open;
    remember();
  }
  function toggleFolder(id) {
    unfolded = unfolded.includes(id) ? unfolded.filter((x) => x !== id) : [...unfolded, id];
    remember();
  }
  // Name of a folder: unfolds it, then opens its page, then folds it. The arrow only folds and unfolds.
  function clickFolder(id) {
    if (unfolded.includes(id) && !is('folder', { id })) go('folder', { id });
    else toggleFolder(id);
  }

  function options(e) {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const items = [
      { label: 'Réglages', action: () => go('settings') },
      { label: 'Changer de compte…', action: onswitch },
      { separator: true },
      { label: 'Se déconnecter', danger: true, action: onsignout },
    ];
    ctx = { x: r.left, y: r.top - (items.length * 32 + 16), items };
  }

  const is = (name, params = {}) =>
    $route.name === name && Object.entries(params).every(([k, v]) => $route.params[k] === v);

  // Pinned order = pin order; playlists deleted elsewhere simply drop out.
  let pinnedLists = $derived($pinned.map((id) => $playlists.find((p) => p.id === id)).filter(Boolean));
  let tree = $derived(buildTree($folders, $playlists));

  function menu(e, p) {
    e.preventDefault();
    ctx = { x: e.clientX, y: e.clientY, items: playlistMenu(p) };
  }
  function openFolderMenu(e, folder) {
    e.preventDefault();
    ctx = { x: e.clientX, y: e.clientY, items: folderMenu(folder) };
  }

  // Filing by drag and drop: onto a folder (or a playlist inside it), or onto the top level to take it out.
  let dragged = $state.raw(null); // the playlist or folder being dragged
  let over = $state(null); // id of the folder that would receive it
  let listsEl = $state(null);
  const grab = (item) => (e) => pointerDrag(e, {
    label: item.attributes.name,
    scroller: listsEl,
    onstart: () => { dragged = item; },
    onmove: (id) => { over = canMove($folders, item, id) ? id : null; },
    onend: (id) => {
      dragged = over = null;
      if (id) moveTo(item, id);
    },
  });
</script>

{#snippet item(p, isPinned)}
  <li>
    <button
      class:active={is('playlist', { id: p.id })}
      class:dragged={dragged?.id === p.id}
      onclick={() => go('playlist', { id: p.id })}
      oncontextmenu={(e) => menu(e, p)}
      onpointerdown={grab(p)}
      title={p.attributes.name}
    >{#if isPinned}<span class="pin" aria-hidden="true">📌</span>{/if}{p.attributes.name}</button>
  </li>
{/snippet}

{#snippet level(node)}
  {#each node.folders as child (child.folder.id)}
    {@const f = child.folder}
    {@const shown = unfolded.includes(f.id)}
    <li class="folder" class:drop-into={over === f.id} data-drop={f.id}>
      <div class="folder-row" class:active={is('folder', { id: f.id })} class:dragged={dragged?.id === f.id}>
        <button
          class="folder-arrow"
          onclick={() => toggleFolder(f.id)}
          aria-expanded={shown}
          aria-label={$t(shown ? 'Replier {name}' : 'Déplier {name}', { name: f.attributes.name })}
        >{shown ? '▾' : '▸'}</button>
        <button
          class="folder-name"
          onclick={() => clickFolder(f.id)}
          oncontextmenu={(e) => openFolderMenu(e, f)}
      onpointerdown={grab(f)}
          title={f.attributes.name}
        ><Icon name="folder" size={15} /> {f.attributes.name}</button>
      </div>
      {#if shown}
        <ul class="playlists">
          {@render level(child)}
          {#if !child.folders.length && !child.playlists.length}<li class="folder-empty">{$t('Dossier vide')}</li>{/if}
        </ul>
      {/if}
    </li>
  {/each}
  {#each node.playlists as p (p.id)}{@render item(p, false)}{/each}
{/snippet}

<aside class="sidebar">
  <nav>
    <button class:active={is('new')} onclick={() => go('new')}>✦ NEW</button>
    <button class:active={is('library')} onclick={() => go('library', { tab: 'songs' })}>♫ {$t('Bibliothèque')}</button>
    <button class:active={is('search')} onclick={() => go('search')}>⌕ {$t('Rechercher')}</button>
  </nav>

  <div class="lists" bind:this={listsEl}>
    {#if pinnedLists.length}
      <div class="section-head"><span>{$t('Épinglées')}</span></div>
      <ul class="playlists pinned">
        {#each pinnedLists as p (p.id)}{@render item(p, true)}{/each}
      </ul>
    {/if}

    <div class="top-level" class:drop-into={over === ROOT} role="group" aria-label={$t('Playlists')} data-drop={ROOT}>
      <div class="section-head">
        <button class="fold" onclick={toggleOpen} aria-expanded={open}>{open ? '▾' : '▸'} {$t('Playlists')} <span class="count">{$playlists.length}</span></button>
        <span class="section-actions">
          <button class="icon" onclick={() => createFolder()} title={$t('Nouveau dossier')} aria-label={$t('Nouveau dossier')}><Icon name="folderAdd" size={15} /></button>
          <button class="icon" onclick={() => createPlaylistIn()} title={$t('Nouvelle playlist')} aria-label={$t('Nouvelle playlist')}>＋</button>
        </span>
      </div>
      {#if open}
        <ul class="playlists">{@render level(tree)}</ul>
      {/if}
    </div>
  </div>
  <button class="options-btn" class:active={$route.name === 'settings'} onclick={options} aria-haspopup="menu"><Icon name="settings" size={18} /> {$t('Options')}</button>
</aside>

{#if ctx}
  <ContextMenu x={ctx.x} y={ctx.y} items={ctx.items} onclose={() => (ctx = null)} />
{/if}
