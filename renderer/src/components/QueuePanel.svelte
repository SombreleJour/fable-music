<script>
  import TrackList from './TrackList.svelte';
  import { queue, queueJump, queueRemove, queueMove, queueClearUpcoming } from '../player/musickit.js';
  import { clearSelection } from '../lib/selection.js';
  import { prefs, patchUserFile } from '../stores/app.js';
  import { addToPlaylist, safe } from '../actions.js';
  import { artwork } from '../lib/format.js';
  import { t, tr } from '../i18n/index.js';

  let { onclose } = $props();
  let selection = $state.raw(clearSelection());

  // Resizable from its left edge; the width is saved in user/layout.json (queue.width).
  let width = $state($prefs.layout.queue?.width ?? 380);
  const clampWidth = (w) => Math.round(Math.min(window.innerWidth * 0.7, Math.max(300, w)));
  function startResize(e) {
    e.preventDefault();
    const move = (ev) => (width = clampWidth(window.innerWidth - ev.clientX));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      patchUserFile('layout', { queue: { width } });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  function resizeKey(e) {
    const step = e.shiftKey ? 50 : 10;
    if (e.key === 'ArrowLeft') width = clampWidth(width + step);
    else if (e.key === 'ArrowRight') width = clampWidth(width - step);
    else return;
    e.preventDefault();
    patchUserFile('layout', { queue: { width } });
  }

  // Keys carry the absolute queue index: "q<index>".
  let current = $derived($queue.items[$queue.position]);
  let upcoming = $derived(
    $queue.items.slice($queue.position + 1).map((t, i) => ({ ...t, key: `q${$queue.position + 1 + i}` })),
  );
  const abs = (key) => Number(key.slice(1));
  const COLUMNS = [
    { id: 'artwork', width: 40 },
    { id: 'title', width: '1.3fr' },
    { id: 'artist', width: '1fr' },
  ];

  const remove = safe((keys) => { queueRemove([...keys].map(abs)); selection = clearSelection(); });

  // Keys are positions: once tracks have moved, the old selection would point at other tracks.
  const move = safe((keys, to) => { queueMove([...keys].map(abs), to); selection = clearSelection(); });

  function menu(tracks) {
    const keys = tracks.map((t) => t.key);
    return [
      tracks.length === 1 && { label: 'Lire maintenant', action: safe(() => queueJump(abs(keys[0]))) },
      { label: 'Mettre en tête de file', action: () => move(keys, $queue.position + 1) },
      { label: 'Ajouter à une playlist…', action: () => addToPlaylist(tracks) },
      { separator: true },
      { label: tr('Retirer de la file ({n})', { n: tracks.length }), danger: true, action: () => remove(new Set(keys)) },
    ].filter(Boolean);
  }

  function onKeydown(e) {
    if ((e.key === 'Delete' || e.key === 'Backspace') && selection.selected.size) {
      e.stopPropagation();
      remove(selection.selected);
    }
  }
</script>

<aside class="queue-panel" aria-label={$t('File d’attente')} style="width: {width}px">
  <button
    class="resize-handle"
    aria-label={$t('Redimensionner la file d’attente ({width} px) : glisser, ou flèches gauche/droite', { width })}
    title={$t('Glisser pour redimensionner')}
    onpointerdown={startResize}
    onkeydown={resizeKey}
  ></button>
  <div class="queue-body" role="presentation" onkeydown={onKeydown}>
  <header>
    <h2>{$t('File d’attente')}</h2>
    <button class="icon" onclick={onclose} aria-label={$t('Fermer la file d’attente')}>✕</button>
  </header>

  {#if current}
    <p class="eyebrow">{$t('En cours')}</p>
    <div class="queue-current">
      <img src={artwork(current.attributes, 48)} alt="" width="48" height="48" />
      <div><strong>{current.attributes?.name}</strong><span class="muted">{current.attributes?.artistName}</span></div>
    </div>
  {/if}

  <div class="queue-head">
    <p class="eyebrow">{$t('À suivre ({n})', { n: upcoming.length })}</p>
    {#if upcoming.length}<button class="small" onclick={safe(queueClearUpcoming)}>{$t('Effacer')}</button>{/if}
  </div>
  <div class="queue-scroll">
  {#if upcoming.length}
    <TrackList
      tracks={upcoming}
      columns={COLUMNS}
      fixedColumns
      artSize={36}
      bind:selection
      editable
      limit={300}
      {menu}
      onplay={safe((i) => queueJump($queue.position + 1 + i))}
      ondrop={(keys, to) => move(keys, $queue.position + 1 + to)}
    />
  {:else}
    <p class="muted">{$t('Rien à suivre. Utilise « Lire ensuite » ou « Lire en dernier » pour remplir la file.')}</p>
  {/if}
  </div>
  </div>
</aside>
