<script>
  import { artwork, duration, date } from '../lib/format.js';
  import { clickSelect } from '../lib/selection.js';
  import { isPlayable } from '../lib/queue.js';
  import ContextMenu from './ContextMenu.svelte';
  import Icon from './Icon.svelte';
  import { dragStack } from '../lib/dragstack.js';
  import { openArtist, openAlbum } from '../actions.js';
  import { t } from '../i18n/index.js';

  let {
    tracks, // [{ key, id, type, attributes }]
    columns, // layout.trackColumns
    selection = $bindable({ selected: new Set(), anchor: null }),
    editable = false, // drag and drop to reorder
    nowPlayingId = null,
    linkArtist = true, // false on the artist's own page (no link to the page already open)
    linkAlbum = true, // false on the album's own page
    artSize = 40,
    limit = Infinity, // shortcut: no virtual list, long lists render the first `limit` rows; virtualize if 10k+ rows get slow
    menu = () => [], // (selectedTracks) => [{ label, action, danger, disabled } | { separator: true }]
    onplay = () => {}, // (index)
    ondrop = () => {}, // (keys: Set, toIndex)
  } = $props();

  const LABELS = { index: '#', artwork: '', title: 'Titre', artist: 'Artiste', album: 'Album', dateAdded: 'Ajouté le', duration: 'Durée' };
  let keys = $derived(tracks.map((t) => t.key));
  let shown = $derived(tracks.slice(0, limit));
  // Fixed columns around the user's ones: hover play button first, "⋯" options last.
  let grid = $derived('28px ' + columns.map((c) => (typeof c.width === 'number' ? `${c.width}px` : c.width)).join(' ') + ' 36px');
  let dropIndex = $state(-1);
  let dragging = $state(false);
  let ctx = $state(null);

  function click(e, key) {
    selection = clickSelect(selection, keys, key, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
  }
  function openMenu(e, key) {
    e.preventDefault();
    e.stopPropagation();
    if (!selection.selected.has(key)) selection = clickSelect(selection, keys, key);
    const chosen = tracks.filter((t) => selection.selected.has(t.key));
    // From the ⋯ button the menu opens under it; from a right click, at the pointer.
    const r = e.type === 'click' ? e.currentTarget.getBoundingClientRect() : null;
    ctx = { x: r ? r.right - 260 : e.clientX, y: r ? r.bottom + 4 : e.clientY, items: menu(chosen) };
  }
  function dragstart(e, key) {
    if (!selection.selected.has(key)) selection = clickSelect(selection, keys, key);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `${selection.selected.size}`);
    if (selection.selected.size > 1) {
      const grabbed = e.currentTarget;
      const others = [...grabbed.parentElement.querySelectorAll('.row.selected')].filter((r) => r !== grabbed);
      const covers = [grabbed, ...others].map((r) => r.querySelector('.artwork img'));
      e.dataTransfer.setDragImage(dragStack(covers, selection.selected.size), 20, 20);
    }
    // After the browser has taken its picture: changing the rows during dragstart can cancel the drag.
    setTimeout(() => (dragging = true));
  }
  function dragover(e, i) {
    if (!editable) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    dropIndex = e.clientY < r.top + r.height / 2 ? i : i + 1;
  }
  function drop(e) {
    e.preventDefault();
    if (dropIndex >= 0) ondrop(new Set(selection.selected), dropIndex);
    dropIndex = -1;
  }
  function dragend() {
    dropIndex = -1;
    setTimeout(() => (dragging = false)); // after a dragstart timer still waiting
  }
</script>

<div class="tracklist" role="listbox" aria-multiselectable="true" style="--cols: {grid}">
  <div class="row head">
    <span></span>
    {#each columns as c}<span class="cell {c.id}">{$t(LABELS[c.id] ?? c.id)}</span>{/each}
    <span></span>
  </div>
  {#each shown as track, i (track.key)}
    {@const a = track.attributes || {}}
    <div
      class="row"
      class:selected={selection.selected.has(track.key)}
      class:playing={nowPlayingId && (track.id === nowPlayingId || a.playParams?.id === nowPlayingId || a.playParams?.catalogId === nowPlayingId)}
      class:drag-source={dragging && selection.selected.has(track.key)}
      class:unavailable={!isPlayable(track)}
      class:drop-before={dropIndex === i}
      class:drop-after={dropIndex === i + 1 && i === shown.length - 1}
      role="option"
      aria-selected={selection.selected.has(track.key)}
      title={isPlayable(track) ? undefined : $t('Morceau indisponible sur Apple Music')}
      tabindex="-1"
      draggable={editable}
      onclick={(e) => click(e, track.key)}
      ondblclick={() => onplay(i)}
      onkeydown={(e) => e.key === 'Enter' && onplay(i)}
      oncontextmenu={(e) => openMenu(e, track.key)}
      ondragstart={(e) => dragstart(e, track.key)}
      ondragover={(e) => dragover(e, i)}
      ondragleave={() => (dropIndex = -1)}
      ondrop={drop}
      ondragend={dragend}
    >
      <button
        class="icon hover-play"
        aria-label={$t('Lire {name}', { name: a.name ?? '' })}
        title={$t('Lire')}
        onclick={(e) => { e.stopPropagation(); onplay(i); }}
        ondblclick={(e) => e.stopPropagation()}
      ><Icon name="play" size={14} /></button>
      {#each columns as c}
        <span class="cell {c.id}">
          {#if c.id === 'index'}{i + 1}
          {:else if c.id === 'artwork'}{#if a.artwork}<img src={artwork(a, artSize)} alt="" width={artSize} height={artSize} loading="lazy" />{/if}
          {:else if c.id === 'title'}{a.name ?? ''}
          {:else if c.id === 'artist'}{#if linkArtist && a.artistName}<button class="link" onclick={(e) => { e.stopPropagation(); openArtist(track, e); }} ondblclick={(e) => e.stopPropagation()}>{a.artistName}</button>{:else}{a.artistName ?? ''}{/if}
          {:else if c.id === 'album'}{#if linkAlbum && a.albumName}<button class="link" onclick={(e) => { e.stopPropagation(); openAlbum(track); }} ondblclick={(e) => e.stopPropagation()}>{a.albumName}</button>{:else}{a.albumName ?? ''}{/if}
          {:else if c.id === 'duration'}{duration(a.durationInMillis)}
          {:else if c.id === 'dateAdded'}{date(a.dateAdded)}
          {:else}{a[c.id] ?? ''}{/if}
        </span>
      {/each}
      <button
        class="icon more-btn"
        aria-label={$t('Options pour {name}', { name: a.name ?? '' })}
        title={$t('Options')}
        onclick={(e) => openMenu(e, track.key)}
        ondblclick={(e) => e.stopPropagation()}
      >⋯</button>
    </div>
  {:else}
    <p class="empty">{$t('Aucun morceau.')}</p>
  {/each}
  {#if tracks.length > shown.length}
    <p class="more">{$t('{n} morceaux de plus : affine le filtre pour les voir.', { n: tracks.length - shown.length })}</p>
  {/if}
</div>

{#if ctx}
  <ContextMenu x={ctx.x} y={ctx.y} items={ctx.items} onclose={() => (ctx = null)} />
{/if}
