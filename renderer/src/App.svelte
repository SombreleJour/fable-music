<script>
  import { onMount } from 'svelte';
  import Sidebar from './components/Sidebar.svelte';
  import QueuePanel from './components/QueuePanel.svelte';
  import Icon from './components/Icon.svelte';
  import ContextMenu from './components/ContextMenu.svelte';
  import Artist from './views/Artist.svelte';
  import Settings from './views/Settings.svelte';
  import PlayerBar from './components/PlayerBar.svelte';
  import Dialog from './components/Dialog.svelte';
  import New from './views/New.svelte';
  import Library from './views/Library.svelte';
  import Playlist from './views/Playlist.svelte';
  import Folder from './views/Folder.svelte';
  import Album from './views/Album.svelte';
  import Search from './views/Search.svelte';
  import * as library from './api/library.js';
  import { boot, setQuality, applyPlaybackPrefs, toggle, next, previous } from './player/musickit.js';
  import { actionFor } from './lib/config.js';
  import { setAuth, setOnAuthError } from './api/client.js';
  import { ensureLibrary } from './stores/library.js';
  import { autoRefresh } from './lib/refresh.js';
  import { hasUnsaved, saveSoon, settleUnsaved } from './lib/unsaved.js';
  import {
    route, go, back, canGoBack, prefs, loadPrefs, loadPinned, userFileErrors, storefront, reloadPlaylists, toasts, toast, dialog,
    viewKeys, isSelfWrite, setZoom, stepZoom, popup, patchUserFile,
  } from './stores/app.js';
  import { applyEffectsConfig, startGuard } from './player/effects.js';
  import { t, tr, confirmT, setLanguage } from './i18n/index.js';
  import { readableFill } from './lib/color.js';

  let phase = $state(tr('Chargement…'));
  let fatal = $state('');
  let queueOpen = $state(false);
  let layout = $derived($prefs.layout);

  // Settings → Interface: accent color and text size, applied after the theme so they win.
  function accentCss(c) {
    const rules = [];
    if (/^#[0-9a-f]{6}$/i.test(c.accent || '')) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.accent.slice(i, i + 2), 16));
      rules.push(`--color-accent:${c.accent};--color-selected:rgba(${r},${g},${b},0.22);--color-drop:${c.accent};`);
    }
    if (Number(c.fontSize) >= 10 && Number(c.fontSize) <= 24) rules.push(`--font-size:${Number(c.fontSize)}px;`);
    return rules.length ? `:root{${rules.join('')}}` : '';
  }

  // User theme + accent, applied as text (never parsed as HTML), after the bundled CSS so they win.
  const userStyle = document.head.appendChild(document.createElement('style'));
  $effect(() => {
    userStyle.textContent = ($prefs.themeCss || '') + accentCss($prefs.config);
    // Buttons filled with the accent: darkened just enough for their text, whatever the theme or the chosen color.
    const css = getComputedStyle(document.documentElement);
    const fill = readableFill(css.getPropertyValue('--color-accent').trim(), css.getPropertyValue('--color-accent-text').trim());
    if (fill) document.documentElement.style.setProperty('--color-accent-fill', fill);
    else document.documentElement.style.removeProperty('--color-accent-fill');
  });

  onMount(async () => {
    const savedZoom = await window.app.cacheGet('zoom');
    if (savedZoom) setZoom(savedZoom, false);
    await loadPrefs();
    setLanguage($prefs.config.language);
    window.app.onUserFilesChanged(async () => {
      await loadPrefs();
      setLanguage($prefs.config.language);
      setQuality($prefs.config.audioQuality);
      applyPlaybackPrefs($prefs.config);
      setAuth({ language: $prefs.config.language, debug: $prefs.config.debug === true });
      applyEffectsConfig($prefs.config.audioEffects);
      if (!isSelfWrite()) toast('Personnalisation rechargée');
    });
    try {
      phase = tr('Connexion à Apple Music… (une fenêtre Apple s’ouvre si tu n’es pas connecté)');
      await boot($prefs.config);
      applyEffectsConfig($prefs.config.audioEffects);
      startGuard(async () => {
        // Chromium muted the protected stream once routed through Web Audio: effects off, offer a reload.
        const off = ($prefs.config.audioEffects || []).map((e) => ({ ...e, enabled: false }));
        await patchUserFile('config', { audioEffects: off });
        if (confirmT('Le son est coupé quand les effets audio sont actifs (protection DRM). Les effets ont été désactivés. Recharger maintenant pour retrouver le son ?')) location.reload();
      });
      phase = tr('Lecture du compte…');
      storefront.set((await library.storefront()) || 'fr');
      if (!(await library.subscriptionActive())) toast('Aucun abonnement Apple Music actif détecté : seuls les extraits seront lisibles.', 'error');
      phase = tr('Chargement des playlists…');
      await Promise.all([reloadPlaylists(), loadPinned()]);
      phase = '';
      autoRefresh(() => reloadPlaylists().catch((e) => console.warn('[playlists] relecture impossible :', e.message)));
      // Library refresh in the background, but only once start-up is over and the page is idle:
      // the first seconds belong to the audio buffer of the first track.
      setTimeout(() => requestIdleCallback(() => {
        ensureLibrary().catch((e) => console.warn('[bibliothèque] mise à jour impossible :', e.message));
      }), 10_000);
      // From here on, a 401 means Apple dropped the session mid-use: sign in again and restart the interface.
      // (Not earlier: boot() handles a refused session itself.)
      setOnAuthError(async () => {
        toast('Session Apple expirée : reconnexion…', 'error');
        try {
          const s = await window.app.signIn();
          // Unsaved changes may hold the reload back: they need the new session to be saved.
          setAuth({ developerToken: s.developerToken, userToken: s.cookies?.['media-user-token'] });
          location.reload();
        } catch (e) { fatal = e.message; }
      });
    } catch (e) {
      fatal = e.message || String(e);
    }
  });

  async function reconnect() {
    fatal = '';
    phase = tr('Connexion…');
    try { await window.app.signIn(); location.reload(); } catch (e) { fatal = e.message; }
  }

  async function switchAccount() {
    if (!confirmT('Changer de compte Apple ? Tu seras déconnecté, puis la fenêtre de connexion Apple s’ouvrira.')) return;
    await settleUnsaved(); // needs the session about to be closed
    await window.app.switchAccount();
    localStorage.clear();
    location.reload();
  }

  async function signOut() {
    if (!confirmT('Se déconnecter d’Apple Music dans ce client ?')) return;
    await settleUnsaved();
    await window.app.signOut();
    localStorage.clear();
    location.reload();
  }

  // Closing or reloading: the main process then asks whether to leave (see will-prevent-unload).
  function onBeforeUnload(e) {
    if (!hasUnsaved()) return;
    saveSoon();
    e.preventDefault();
  }

  let clicked = null; // the button that got the focus from the mouse (:focus-visible also turns on at the first key)
  // Menus and dialogs give the focus back to that button: what happens inside them does not count.
  const inOverlay = (e) => !!e.target.closest?.('.menu, .backdrop, .color-panel');
  const onPointerDown = (e) => { if (!inOverlay(e)) clicked = e.target.closest?.('button') ?? null; };
  const onFocusIn = (e) => { if (!inOverlay(e) && e.target !== clicked) clicked = null; };

  function onKeydown(e) {
    const action = actionFor(e, $prefs.keybindings);
    // Zoom works everywhere, even while typing.
    const zoomDir = { zoomIn: 1, zoomOut: -1, zoomReset: 0 }[action];
    if (zoomDir !== undefined) { e.preventDefault(); stepZoom(zoomDir); return; }
    const { tagName, isContentEditable } = e.target;
    if (tagName === 'INPUT' || tagName === 'TEXTAREA' || isContentEditable) return;
    if ($dialog) return;
    if (!action) return;
    // Reached with the keyboard, a button keeps Space and Enter for itself; after a mouse click, Space still plays.
    if ((e.key === ' ' || e.key === 'Enter') && (tagName === 'SELECT' || (tagName === 'BUTTON' && e.target !== clicked))) return;
    if (action === 'queue') { e.preventDefault(); queueOpen = !queueOpen; return; }
    if (viewKeys.handler?.(action)) return e.preventDefault();
    const global = { playPause: toggle, next, previous, back, search: () => go('search') };
    if (global[action]) { e.preventDefault(); global[action](); }
  }
</script>

<svelte:window onpointerdowncapture={onPointerDown} onfocusin={onFocusIn} onbeforeunload={onBeforeUnload} onkeydown={onKeydown} onmouseup={(e) => e.button === 3 && back()} />

{#if fatal}
  <div class="splash">
    <h1>{$t('Impossible de démarrer')}</h1>
    <p class="error">{fatal}</p>
    <button class="primary" onclick={reconnect}>{$t('Se reconnecter à Apple')}</button>
    <button onclick={() => location.reload()}>{$t('Réessayer')}</button>
  </div>
{:else if phase}
  <div class="splash"><p>{phase}</p></div>
{:else}
  <div
    class="shell"
    class:sidebar-right={layout.sidebar.position === 'right'}
    style="--sidebar-width: {layout.sidebar.width}px; --artwork-size: {layout.artworkSize}px; --row-height: {layout.rowHeight}px"
  >
    <Sidebar onsignout={signOut} onswitch={switchAccount} />
    <main class="content">
      <div class="topbar">
        <button class="ctl back" onclick={back} disabled={!$canGoBack} title={$t('Retour (Ctrl+Z)')} aria-label={$t('Retour')}><Icon name="back" /></button>
      </div>
      {#key $route}
        {#if $route.name === 'new'}<New />
        {:else if $route.name === 'library'}<Library tab={$route.params.tab} />
        {:else if $route.name === 'playlist'}<Playlist id={$route.params.id} />
        {:else if $route.name === 'folder'}<Folder id={$route.params.id} />
        {:else if $route.name === 'album'}<Album id={$route.params.id} library={$route.params.library} />
        {:else if $route.name === 'search'}<Search term={$route.params.term} />
        {:else if $route.name === 'artist'}<Artist id={$route.params.id} />
        {:else if $route.name === 'settings'}<Settings tab={$route.params.tab} />
        {/if}
      {/key}
    </main>
    <PlayerBar {queueOpen} ontogglequeue={() => (queueOpen = !queueOpen)} />
    {#if queueOpen}<QueuePanel onclose={() => (queueOpen = false)} />{/if}
  </div>
{/if}

{#if $userFileErrors.length}
  <div class="user-errors" role="alert">
    <p><strong>{$t('Erreur dans un fichier de personnalisation :')}</strong></p>
    {#each $userFileErrors as err}<p>{err}</p>{/each}
  </div>
{/if}

<div class="toasts" aria-live="polite">
  {#each $toasts as item (item.id)}<p class="toast {item.kind}">{item.text}</p>{/each}
</div>

<Dialog />
{#if $popup}<ContextMenu x={$popup.x} y={$popup.y} items={$popup.items} onclose={() => popup.set(null)} />{/if}
