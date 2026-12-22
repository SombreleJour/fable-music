<script module>
  let columnDrag = null; // id of the column header being dragged: the rows of every list must ignore it
</script>

<script>
  import { artwork, duration, date } from '../lib/format.js';
  import { clickSelect } from '../lib/selection.js';
  import { isPlayable } from '../lib/queue.js';
  import ContextMenu from './ContextMenu.svelte';
  import Icon from './Icon.svelte';
  import { dragStack } from '../lib/dragstack.js';
  import { openArtist, openAlbum, safe } from '../actions.js';
  import { t, tr } from '../i18n/index.js';
  import { COLUMN_LABELS, hiddenColumns, showColumn, hideColumn, moveColumn } from '../lib/columns.js';
  import { prefs, patchUserFile } from '../stores/app.js';
  import { player, toggle } from '../player/musickit.js';

  let {
    tracks, // [{ key, id, type, attributes }]
    columns, // layout.trackColumns
    selection = $bindable({ selected: new Set(), anchor: null }),
    fixedColumns = false, // true when `columns` does not come from the user's layout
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

  const isCurrent = ({ id, attributes: a }) => !!nowPlayingId && [id, a?.playParams?.id, a?.playParams?.catalogId].includes(nowPlayingId);
  let keys = $derived(tracks.map((t) => t.key));
  let shown = $derived(tracks.slice(0, limit));
  // Fixed columns around the user's ones: hover play button first, "⋯" options last.
  let grid = $derived('28px ' + columns.map((c) => (typeof c.width === 'number' ? `${c.width}px` : c.width)).join(' ') + ' 36px');
  let dropIndex = $state(-1);
  let dragging = $state(false);
  let ctx = $state(null);

  // Column headers: drag to reorder, right click to hide or show. Saved in the user's layout, like Settings → Interface.
  let colDrop = $state(null); // { id, after }
  const saveColumns = safe((change) => patchUserFile('layout', { trackColumns: change($prefs.layout.trackColumns) }));
  const columnName = (id) => tr(COLUMN_LABELS[id] ?? id);
  function columnMenu(e, id) {
    if (fixedColumns) return;
    e.preventDefault();
    const at = columns.findIndex((c) => c.id === id); // some pages leave a column out: neighbours are those on screen
    const move = (to, after) => () => saveColumns((cols) => moveColumn(cols, id, columns[to].id, after));
    const hidden = hiddenColumns($prefs.layout.trackColumns);
    ctx = { x: e.clientX, y: e.clientY, items: [
      { label: tr('Masquer « {name} »', { name: columnName(id) }), disabled: id === 'title', action: () => saveColumns((cols) => hideColumn(cols, id)) },
      { label: 'Déplacer à gauche', disabled: at <= 0, action: move(at - 1, false) },
      { label: 'Déplacer à droite', disabled: at === columns.length - 1, action: move(at + 1, true) },
      ...(hidden.length ? [{ separator: true }] : []),
      ...hidden.map((x) => ({ label: tr('Afficher « {name} »', { name: columnName(x) }), action: () => saveColumns((cols) => showColumn(cols, x)) })),
    ] };
  }
  function columnDragstart(e, id) {
    columnDrag = id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', columnName(id));
  }
  function columnDragover(e, id) {
    if (!columnDrag || fixedColumns) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    colDrop = { id, after: e.clientX > r.left + r.width / 2 };
  }
  function columnDropped(e) {
    if (!columnDrag || !colDrop) return;
    e.preventDefault();
    const [id, { id: target, after }] = [columnDrag, colDrop];
    if (id !== target) saveColumns((cols) => moveColumn(cols, id, target, after));
  }

  function click(e, key) {
    selection = clickSelect(selection, keys, key, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
  }
  // One row can be reached with Tab; Up and Down then move from row to row (with Shift: extend the selection).
  let tabKey = $derived(shown.some((t) => t.key === selection.anchor) ? selection.anchor : shown[0]?.key);
  function rowKeydown(e, i) {
    if (e.target !== e.currentTarget || e.ctrlKey || e.altKey || e.metaKey) return; // a button inside the row, or a shortcut
    if (e.key === 'Enter') { e.preventDefault(); return onplay(i); }
    const to = { ArrowUp: i - 1, ArrowDown: i + 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (!shown[to]) return;
    selection = clickSelect(selection, keys, shown[to].key, { shift: e.shiftKey });
    rows()[to]?.focus();
  }
  // Moving or removing rows takes the focus away from them: put it back, so the arrows keep working.
  let listEl = $state(null);
  let focusedAt = -1;
  const rows = () => [...(listEl?.querySelectorAll('[role="option"]') ?? [])];
  $effect.pre(() => { shown; focusedAt = rows().indexOf(document.activeElement); });
  $effect(() => {
    shown;
    if (focusedAt < 0 || document.activeElement !== document.body) return;
    const anchor = shown.findIndex((t) => t.key === selection.anchor);
    rows()[anchor >= 0 ? anchor : Math.min(focusedAt, shown.length - 1)]?.focus({ preventScroll: true });
    focusedAt = -1;
  });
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
    if (!editable || columnDrag) return;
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

<div class="tracklist" bind:this={listEl} role="listbox" aria-multiselectable="true" style="--cols: {grid}">
  <div class="row head">
    <span></span>
    {#each columns as c (c.id)}<span
      class="cell {c.id}"
      class:col-before={colDrop?.id === c.id && !colDrop.after}
      class:col-after={colDrop?.id === c.id && colDrop.after}
      role="columnheader"
      tabindex="-1"
      title={fixedColumns ? undefined : $t('Glisser pour déplacer, clic droit pour masquer ou ajouter une colonne')}
      draggable={!fixedColumns}
      oncontextmenu={(e) => columnMenu(e, c.id)}
      ondragstart={(e) => columnDragstart(e, c.id)}
      ondragover={(e) => columnDragover(e, c.id)}
      ondrop={columnDropped}
      ondragend={() => { columnDrag = null; colDrop = null; }}
    >{c.id === 'artwork' ? '' : $t(COLUMN_LABELS[c.id] ?? c.id)}</span>{/each}
    <span></span>
  </div>
  {#each shown as track, i (track.key)}
    {@const a = track.attributes || {}}
    {@const current = isCurrent(track)}
    {@const playing = current && $player.playing}
    <div
      class="row"
      class:selected={selection.selected.has(track.key)}
      class:playing={current}
      class:drag-source={dragging && selection.selected.has(track.key)}
      class:unavailable={!isPlayable(track)}
      class:drop-before={dropIndex === i}
      class:drop-after={dropIndex === i + 1 && i === shown.length - 1}
      role="option"
      aria-selected={selection.selected.has(track.key)}
      title={isPlayable(track) ? undefined : $t('Morceau indisponible sur Apple Music')}
      tabindex={track.key === tabKey ? 0 : -1}
      draggable={editable}
      onclick={(e) => click(e, track.key)}
      ondblclick={() => onplay(i)}
      onkeydown={(e) => rowKeydown(e, i)}
      oncontextmenu={(e) => openMenu(e, track.key)}
      ondragstart={(e) => dragstart(e, track.key)}
      ondragover={(e) => dragover(e, i)}
      ondragleave={() => (dropIndex = -1)}
      ondrop={drop}
      ondragend={dragend}
    >
      <button
        class="icon hover-play"
        aria-label={$t(playing ? 'Mettre en pause {name}' : 'Lire {name}', { name: a.name ?? '' })}
        title={$t(playing ? 'Pause' : 'Lire')}
        onclick={(e) => { e.stopPropagation(); if (current) toggle(); else onplay(i); }}
        ondblclick={(e) => e.stopPropagation()}
      ><Icon name={playing ? 'pause' : 'play'} size={14} /></button>
      {#each columns as c}
        <span class="cell {c.id}">
          {#if c.id === 'index'}{i + 1}
          {:else if c.id === 'artwork'}{#if a.artwork}<img src={artwork(a, artSize)} alt="" width={artSize} height={artSize} loading="lazy" />{/if}
          {:else if c.id === 'title'}{a.name ?? ''}
          {:else if c.id === 'artist'}{#if linkArtist && a.artistName}<button class="link" onclick={(e) => { e.stopPropagation(); openArtist(track, e); }} ondblclick={(e) => e.stopPropagation()}>{a.artistName}</button>{:else}{a.artistName ?? ''}{/if}
          {:else if c.id === 'album'}{#if linkAlbum && a.albumName}<button class="link" onclick={(e) => { e.stopPropagation(); openAlbum(track); }} ondblclick={(e) => e.stopPropagation()}>{a.albumName}</button>{:else}{a.albumName ?? ''}{/if}
          {:else if c.id === 'duration'}{duration(a.durationInMillis)}
          {:else if c.id === 'dateAdded' || c.id === 'releaseDate'}{date(a[c.id])}
          {:else if c.id === 'genreNames'}{a.genreNames?.[0] ?? ''}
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
