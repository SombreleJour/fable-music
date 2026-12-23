<script>
  import { onMount, onDestroy } from 'svelte';
  import TrackList from '../components/TrackList.svelte';
  import ContextMenu from '../components/ContextMenu.svelte';
  import * as pl from '../api/playlists.js';
  import {
    withKeys, mergeKeys, createDraft, removeKeys, moveKeys, toTop, toBottom, undo, redo, sameOrder, replaceItems,
  } from '../lib/draft.js';
  import { selectAll, clearSelection, pruneSelection } from '../lib/selection.js';
  import { prefs, toast, playlists, reloadPlaylists, noteChange, viewKeys, pinned, touched } from '../stores/app.js';
  import { withNotedDates } from '../stores/library.js';
  import { player, playTracks } from '../player/musickit.js';
  import { trackMenu, playShuffled, safe } from '../actions.js';
  import { playlistMenu } from '../playlistActions.js';
  import { isPlayable } from '../lib/queue.js';
  import { sameTracks, noteWrite, awaitsAddition, isOldList, mergeRemote, inTurn } from '../lib/playlistsync.js';
  import { watchUnsaved } from '../lib/unsaved.js';
  import { autoRefresh } from '../lib/refresh.js';
  import { t, tr, confirmT } from '../i18n/index.js';
  import { artwork, plural, date } from '../lib/format.js';

  let { id: shownId } = $props();
  // Fixed for the life of the page: once the page is left, the prop already names the next playlist.
  // svelte-ignore state_referenced_locally
  const id = shownId;
  const readTracks = async (onPage) => withNotedDates(await pl.tracks(id, onPage));

  let meta = $state(null);
  let loaded = $state(false);
  let progress = $state(0);
  let loadError = $state('');
  let draft = $state.raw(createDraft([]));
  let saved = $state.raw([]);
  let selection = $state.raw(clearSelection());
  let saving = $state(false);
  let deleted = false; // set from outside too, see playlistActions
  let saveQueued = false;
  let running = null; // the save in progress, with the check that follows it
  let sending = false; // true until Apple has accepted the list
  let timer = null;
  let nameInput = $state('');
  let descInput = $state('');
  let nameEl = $state(null);
  let descEl = $state(null);
  let headMenu = $state(null);

  let canEdit = $derived(!!meta?.attributes?.canEdit && loaded);
  let dirty = $derived(!sameOrder(draft.items, saved));
  let autoSave = $derived($prefs.config.autoSaveDelayMs > 0);
  // The same as plain functions: a save may outlive the page, and $derived values stop with it.
  const isDirty = () => !sameOrder(draft.items, saved);
  const canSave = () => loaded && !deleted && !!meta?.attributes?.canEdit && isDirty();
  let count = $derived(selection.selected.size);
  let minutes = $derived(Math.round(draft.items.reduce((s, t) => s + (t.attributes?.durationInMillis || 0), 0) / 60000));

  onMount(async () => {
    try {
      const first = await pl.peek(id); // before the tracks: a change made meanwhile will show as a difference
      meta = first.meta;
      if (!meta?.attributes?.name) throw new Error(tr('Cette playlist n’existe plus.'));
      nameInput = meta.attributes.name;
      descInput = meta.attributes.description?.standard ?? '';
      // Every page is loaded before editing: the PUT replaces the whole list.
      const items = withKeys(await readTracks((p) => (progress = p.length)));
      saved = items;
      draft = createDraft(items);
      signature = first.signature;
      loaded = true;
    } catch (e) {
      loadError = e.message;
    }
    if (!closed) viewKeys.handler = onKey; // the next page may already have the keyboard
  });

  // --- Automatic refresh: changes made from another page, another device or Apple's side. ---
  let dragging = false;
  let reading = false;
  let savedAt = 0; // last write: tracks, name or description
  let signature = null;
  let closed = false;
  const REREAD_AFTER_ADD_MS = [0, 1500, 4000, 8000]; // Apple may need a few seconds to show an addition

  // Never over unsaved work, a drag in progress, or a save Apple may not show yet.
  const canRefresh = () => loaded && !closed && !deleted && !saving && !isDirty() && !dragging && !reading && Date.now() - savedAt > 5000;

  // full: read every track; otherwise only when the cheap check sees a difference. True when the list changed.
  async function refresh(full) {
    if (!canRefresh()) return false;
    reading = true;
    const before = draft;
    let changed = false;
    try {
      const now = await pl.peek(id);
      if (!now.meta?.attributes?.name) throw new Error(tr('Cette playlist n’existe plus.'));
      if (!full && now.signature === signature) return false;
      const read = await readTracks();
      reading = false;
      if (isOldList(id, read)) return false; // Apple does not show the last save yet
      const fresh = mergeKeys(before.items, read);
      if (draft !== before || !canRefresh()) return false; // edited meanwhile: next time
      signature = now.signature;
      const old = meta.attributes;
      const next = now.meta.attributes;
      // A field being typed in is left alone.
      if (nameInput === old.name) nameInput = next.name;
      if (descInput === (old.description?.standard ?? '')) descInput = next.description?.standard ?? '';
      meta = now.meta;
      changed = !sameOrder(before.items, fresh);
      if (changed) {
        // Undo history is dropped: going back would erase what was added elsewhere.
        draft = createDraft(fresh);
        selection = pruneSelection(selection, fresh.map((t) => t.key));
        saved = fresh;
      } else if (fresh.some((t, i) => isPlayable(t) !== isPlayable(before.items[i]))) {
        draft = { ...before, items: fresh };
        saved = fresh;
      }
    } catch (e) {
      console.warn('[playlist] relecture impossible :', e.message);
    } finally {
      reading = false;
    }
    return changed;
  }

  async function refreshAfterAdd() {
    for (const ms of REREAD_AFTER_ADD_MS) {
      await new Promise((r) => setTimeout(r, ms));
      if (closed || (await refresh(true))) return;
    }
  }

  const stopRefresh = autoRefresh(refresh);
  let firstTouch = true; // a store calls back once on subscription
  const stopTouched = touched.subscribe((c) => {
    if (firstTouch) { firstTouch = false; return; }
    if (c.id === id && c.deleted !== undefined) {
      deleted = c.deleted;
      if (deleted) clearTimeout(timer);
      else if (isDirty()) saveLater(); // not deleted after all: the changes it held back are still to be saved
      return;
    }
    if (c.id === id || c.id === null) refreshAfterAdd();
  });

  onDestroy(() => {
    closed = true;
    stopRefresh();
    stopTouched();
    if (viewKeys.handler === onKey) viewKeys.handler = null;
    leave().finally(stopWatching);
  });

  // Leaving the page: saves, or drops the changes when saving is manual and the answer is no.
  let dropped = false;
  async function leave() {
    clearTimeout(timer);
    if (!dropped && canSave()) {
      if ($prefs.config.autoSaveDelayMs > 0 || confirmT('Enregistrer les modifications de la playlist ?')) return save();
      dropped = true;
    }
    return running;
  }
  const stopWatching = watchUnsaved({
    pending: () => !dropped && !deleted && (sending || canSave()),
    saveSoon: () => { if ($prefs.config.autoSaveDelayMs > 0) save(); },
    leave,
  });

  function saveLater() {
    clearTimeout(timer);
    if (autoSave) timer = setTimeout(save, $prefs.config.autoSaveDelayMs);
  }

  function apply(next) {
    if (!canEdit || next === draft) return;
    draft = next;
    selection = pruneSelection(selection, draft.items.map((t) => t.key));
    saveLater();
  }

  // Resolves once everything is saved, including what was changed during the save.
  function save() {
    clearTimeout(timer);
    if (running) { saveQueued = true; return running; }
    if (!canSave()) return Promise.resolve();
    saving = true;
    running = (async () => {
      do { saveQueued = false; await saveOnce(); } while (saveQueued && canSave());
    })().finally(() => { running = null; saving = false; });
    return running;
  }

  async function saveOnce() {
    let target = null;
    sending = true;
    try {
      await inTurn(id, async () => {
        await takeRemoteChanges();
        if (!canSave()) return;
        const items = draft.items;
        await pl.replaceTracks(id, items);
        noteWrite(id, saved, items);
        saved = target = items; // Apple accepted it: a failed re-read below must not roll it back
        savedAt = Date.now();
      });
    } catch (e) {
      draft = replaceItems(draft, saved);
      toast(tr('Échec de l’enregistrement, retour au dernier état confirmé ({reason})', { reason: e.message }), 'error');
    } finally {
      sending = false;
    }
    if (target) await confirmSaved(target);
  }

  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  // New list from Apple under the changes on screen. Undo history is dropped: going back would erase what came from elsewhere.
  function rebase(items, base) {
    draft = createDraft(items);
    saved = base;
    selection = pruneSelection(selection, items.map((t) => t.key));
  }

  // The save replaces the whole list: first bring in what was changed elsewhere since the last read.
  async function takeRemoteChanges() {
    const now = await pl.peek(id);
    if (!now.meta?.attributes?.name) throw new Error(tr('Cette playlist n’existe plus.'));
    if (now.signature === signature && !awaitsAddition(id, saved)) return;
    let fresh;
    for (const ms of REREAD_AFTER_ADD_MS) {
      await pause(ms);
      fresh = await readTracks();
      if (!awaitsAddition(id, fresh)) break;
      fresh = null;
    }
    if (!fresh) throw new Error(tr('Apple n’affiche pas encore les morceaux tout juste ajoutés. Réessaie dans un instant.'));
    const merged = mergeRemote(id, saved, fresh, draft.items);
    if (merged.changed) rebase(merged.items, merged.saved);
    signature = now.signature;
  }

  // Apple may show the old list for a few seconds: only a difference that lasts counts.
  const CONFIRM_AFTER_MS = [0, 1500, 4000];
  async function confirmSaved(target) {
    let fresh;
    for (const ms of CONFIRM_AFTER_MS) {
      await pause(ms);
      if (closed || deleted || saveQueued) return; // nothing to show, or a newer save follows
      try {
        const now = await pl.peek(id);
        fresh = await readTracks();
        signature = now.signature;
      } catch (e) {
        console.warn('[playlist] enregistrée, relecture impossible :', e.message);
        return;
      }
      if (sameTracks(fresh, target)) return;
    }
    if (isOldList(id, fresh)) return console.warn('[playlist] enregistrée, Apple montre encore l’ancienne liste');
    const merged = mergeRemote(id, target, fresh, draft.items);
    const onlyAdded = merged.saved.length > target.length && sameTracks(merged.saved, fresh);
    if (draft.items !== target) {
      if (merged.changed) rebase(merged.items, merged.saved);
    } else {
      const items = mergeKeys(target, fresh);
      saved = items;
      draft = onlyAdded ? createDraft(items) : replaceItems(draft, items);
      selection = pruneSelection(selection, items.map((t) => t.key));
    }
    if (!onlyAdded) toast('Apple a renvoyé une liste différente : la playlist a été rechargée.', 'error');
  }

  const sel = () => selection.selected;
  const selectedIdx = () => draft.items.flatMap((t, i) => (sel().has(t.key) ? [i] : []));
  const remove = () => count && apply(removeKeys(draft, sel()));
  function moveUp() {
    const i = selectedIdx();
    if (i.length && i[0] > 0) apply(moveKeys(draft, sel(), i[0] - 1));
  }
  function moveDown() {
    const i = selectedIdx();
    if (i.length && i.at(-1) < draft.items.length - 1) apply(moveKeys(draft, sel(), i.at(-1) + 2));
  }

  function onKey(action) {
    const keys = draft.items.map((t) => t.key);
    const map = {
      selectAll: () => (selection = selectAll(keys)),
      clearSelection: () => (selection = clearSelection()),
      remove,
      moveUp,
      moveDown,
      toTop: () => count && apply(toTop(draft, sel())),
      toBottom: () => count && apply(toBottom(draft, sel())),
      undo: () => apply(undo(draft)),
      redo: () => apply(redo(draft)),
      save,
    };
    if (!map[action]) return false;
    map[action]();
    return true;
  }

  function menu(tracks) {
    if (!canEdit) return trackMenu(tracks);
    return trackMenu(tracks, [
      { label: 'Monter d’un cran', action: moveUp },
      { label: 'Descendre d’un cran', action: moveDown },
      { label: 'Mettre en haut', action: () => apply(toTop(draft, sel())) },
      { label: 'Mettre en bas', action: () => apply(toBottom(draft, sel())) },
      { separator: true },
      { label: tr('Retirer de la playlist ({n})', { n: tracks.length }), danger: true, action: remove },
    ]);
  }

  // Playlist "⋯" menu, like Apple Music's: destructive actions live here, not on the page.
  function openHeadMenu(e) {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const parentId = $playlists.find((p) => p.id === id)?.parentId;
    headMenu = {
      x: r.left,
      y: r.bottom + 4,
      items: playlistMenu({ ...meta, parentId, attributes: { ...meta.attributes, canEdit } }, {
        tracks: draft.items, rename: () => nameEl?.select(), describe: () => descEl?.focus(),
      }),
    };
  }

  const commitName = safe(async () => {
    const n = nameInput.trim();
    if (!n || n === meta.attributes.name) return void (nameInput = meta.attributes.name);
    await pl.rename(id, n);
    savedAt = Date.now();
    meta.attributes.name = n;
    noteChange(id, { name: n });
    toast('Playlist renommée');
    reloadPlaylists();
  });

  const commitDescription = safe(async () => {
    const d = descInput.trim();
    if (d === (meta.attributes.description?.standard ?? '')) return;
    await pl.describe(id, d);
    savedAt = Date.now();
    meta.attributes.description = { standard: d };
    toast('Description modifiée');
  });

  const play = safe((i) => playTracks(draft.items, i));
  const shuffle = () => playShuffled(draft.items);
</script>

<svelte:window ondragstart={() => (dragging = true)} ondragend={() => (dragging = false)} ondrop={() => (dragging = false)} />

{#if loadError}
  <p class="error">{loadError}</p>
{:else if !meta}
  <p class="muted">{$t('Chargement…')}</p>
{:else}
  <header class="collection-head">
    {#if meta.attributes.artwork}<img class="cover" src={artwork(meta.attributes, 180)} alt="" />{:else}<div class="cover placeholder">♪</div>{/if}
    <div class="info">
      <p class="eyebrow">{#if $pinned.includes(id)}<span class="pin">📌</span>{/if}{$t('Playlist')}</p>
      {#if meta.attributes.canEdit}
        <input class="title-input" bind:this={nameEl} bind:value={nameInput} onblur={commitName} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} aria-label={$t('Nom de la playlist')} />
        <textarea class="desc-input" bind:this={descEl} bind:value={descInput} onblur={commitDescription} placeholder={$t('Ajouter une description…')} rows="2" aria-label={$t('Description')}></textarea>
      {:else}
        <h1>{meta.attributes.name}</h1>
        <p class="muted">{descInput}</p>
      {/if}
      <p class="muted">
        {#if meta.attributes.dateAdded}{$t('Créée le {date}', { date: date(meta.attributes.dateAdded) })} · {/if}
        {loaded ? `${plural(draft.items.length, 'morceau', 'morceaux')} · ${minutes} min` : `${$t('Chargement des morceaux…')} ${progress}`}
      </p>
      <div class="buttons">
        <button class="primary" onclick={() => play()} disabled={!loaded || !draft.items.length}>▶ {$t('Lire')}</button>
        <button onclick={shuffle} disabled={!loaded || !draft.items.length}>⤮ {$t('Aléatoire')}</button>
        {#if canEdit}
          <button onclick={() => apply(undo(draft))} disabled={!draft.past.length} title={$t('Annuler la modification (Ctrl+Alt+Z)')} aria-label={$t('Annuler')}>↶</button>
          <button onclick={() => apply(redo(draft))} disabled={!draft.future.length} title={$t('Rétablir (Ctrl+Alt+Maj+Z)')} aria-label={$t('Rétablir')}>↷</button>
        {/if}
        <button class="more-btn always" onclick={openHeadMenu} disabled={!loaded} title={$t('Options de la playlist')} aria-label={$t('Options de la playlist')}>⋯</button>
      </div>
      {#if canEdit}
        <p class="save-state" class:dirty>
          {#if saving}{$t('Enregistrement…')}{:else if dirty}{$t(autoSave ? 'Modifications en attente…' : 'Modifications non enregistrées')}
            {#if !autoSave}<button class="primary small" onclick={save}>{$t('Enregistrer (Ctrl+S)')}</button>{/if}
          {:else}{$t('Enregistré')}{/if}
        </p>
      {/if}
    </div>
  </header>

  {#if loaded}
    <TrackList
      tracks={draft.items}
      columns={$prefs.layout.trackColumns}
      artSize={$prefs.layout.artworkSize}
      bind:selection
      editable={canEdit}
      nowPlayingId={$player.item?.id}
      {menu}
      onplay={play}
      ondrop={(keys, to) => apply(moveKeys(draft, keys, to))}
    />
  {/if}
{/if}

{#if headMenu}
  <ContextMenu x={headMenu.x} y={headMenu.y} items={headMenu.items} onclose={() => (headMenu = null)} />
{/if}
