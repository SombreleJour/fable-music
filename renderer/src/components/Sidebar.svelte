<script>
  import { route, go, playlists, pinned, togglePin } from '../stores/app.js';
  import { newPlaylist } from '../actions.js';
  import { t } from '../i18n/index.js';
  import ContextMenu from './ContextMenu.svelte';
  import Icon from './Icon.svelte';
  import { onMount } from 'svelte';

  let { onsignout, onswitch } = $props();
  let ctx = $state(null);
  let open = $state(false); // "Playlists" section, folded by default
  onMount(async () => { open = !!(await window.app.cacheGet('sidebar'))?.playlistsOpen; });
  function toggleOpen() {
    open = !open;
    window.app.cacheSet('sidebar', { playlistsOpen: open });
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

  async function create() {
    const p = await newPlaylist([]);
    if (p?.id) go('playlist', { id: p.id });
  }

  function menu(e, p) {
    e.preventDefault();
    const on = $pinned.includes(p.id);
    ctx = {
      x: e.clientX,
      y: e.clientY,
      items: [
        { label: 'Ouvrir', action: () => go('playlist', { id: p.id }) },
        { label: on ? 'Désépingler' : '📌 Épingler', action: () => togglePin(p.id) },
      ],
    };
  }
</script>

{#snippet item(p, isPinned)}
  <li>
    <button
      class:active={is('playlist', { id: p.id })}
      onclick={() => go('playlist', { id: p.id })}
      oncontextmenu={(e) => menu(e, p)}
      title={p.attributes.name}
    >{#if isPinned}<span class="pin" aria-hidden="true">📌</span>{/if}{p.attributes.name}</button>
  </li>
{/snippet}

<aside class="sidebar">
  <nav>
    <button class:active={is('new')} onclick={() => go('new')}>✦ NEW</button>
    <button class:active={is('library')} onclick={() => go('library', { tab: 'songs' })}>♫ {$t('Bibliothèque')}</button>
    <button class:active={is('search')} onclick={() => go('search')}>⌕ {$t('Rechercher')}</button>
  </nav>

  <div class="lists">
    {#if pinnedLists.length}
      <div class="section-head"><span>{$t('Épinglées')}</span></div>
      <ul class="playlists pinned">
        {#each pinnedLists as p (p.id)}{@render item(p, true)}{/each}
      </ul>
    {/if}

    <div class="section-head">
      <button class="fold" onclick={toggleOpen} aria-expanded={open}>{open ? '▾' : '▸'} {$t('Playlists')} <span class="count">{$playlists.length}</span></button>
      <button class="icon" onclick={create} title={$t('Nouvelle playlist')} aria-label={$t('Nouvelle playlist')}>＋</button>
    </div>
    {#if open}
      <ul class="playlists">
        {#each $playlists as p (p.id)}{@render item(p, false)}{/each}
      </ul>
    {/if}
  </div>
  <button class="options-btn" class:active={$route.name === 'settings'} onclick={options} aria-haspopup="menu"><Icon name="settings" size={18} /> {$t('Options')}</button>
</aside>

{#if ctx}
  <ContextMenu x={ctx.x} y={ctx.y} items={ctx.items} onclose={() => (ctx = null)} />
{/if}
