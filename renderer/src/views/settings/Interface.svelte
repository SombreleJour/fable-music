<script>
  import { t, tr } from '../../i18n/index.js';
  import { onMount } from 'svelte';
  import { prefs, patchUserFile, zoom, setZoom, stepZoom } from '../../stores/app.js';
  import { comboOf, DEFAULTS } from '../../lib/config.js';
  import { safe } from '../../actions.js';

  let themes = $state([]);
  onMount(async () => { themes = (await window.app.userList()).themes; });

  const c = $derived($prefs.config);
  const l = $derived($prefs.layout);
  const k = $derived($prefs.keybindings);
  const setConfig = safe((patch) => patchUserFile('config', patch));
  const setLayout = safe((patch) => patchUserFile('layout', patch));

  // Track list columns
  const COLUMN_LABELS = {
    index: '#', artwork: 'Pochette', title: 'Titre', artist: 'Artiste', album: 'Album', duration: 'Durée',
    genreNames: 'Genre', releaseDate: 'Date de sortie', dateAdded: 'Ajouté le', trackNumber: 'N° de piste', composerName: 'Compositeur',
  };
  const DEFAULT_WIDTH = { dateAdded: 100, index: 44, artwork: 48, title: '2fr', artist: '1.4fr', album: '1.4fr', duration: 64, genreNames: '1fr', releaseDate: 110, trackNumber: 60, composerName: '1fr' };
  let cols = $derived(l.trackColumns);
  const hidden = $derived(Object.keys(COLUMN_LABELS).filter((id) => !cols.some((x) => x.id === id)));
  const saveCols = (next) => setLayout({ trackColumns: next });
  function moveCol(i, d) {
    const next = [...cols];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    saveCols(next);
  }
  const removeCol = (i) => saveCols(cols.filter((_, x) => x !== i));
  const addCol = (id) => saveCols([...cols, { id, width: DEFAULT_WIDTH[id] }]);
  function setWidth(i, raw) {
    const v = String(raw).trim();
    const width = /^\d+$/.test(v) ? Number(v) : /^\d+(\.\d+)?fr$/.test(v) ? v : null;
    if (width === null) return;
    saveCols(cols.map((x, n) => (n === i ? { ...x, width } : x)));
  }

  const FAV_REFRESH = [[6, 'toutes les 6 heures'], [12, 'toutes les 12 heures'], [24, 'tous les jours'], [72, 'tous les 3 jours'], [168, 'toutes les semaines']];

  // Keyboard shortcuts: click the field, press the combination.
  const ACTION_LABELS = {
    back: 'Page précédente', playPause: 'Lecture / pause', next: 'Morceau suivant', previous: 'Morceau précédent',
    search: 'Rechercher', queue: 'File d’attente', selectAll: 'Tout sélectionner', clearSelection: 'Désélectionner',
    remove: 'Retirer de la playlist', moveUp: 'Monter d’un cran', moveDown: 'Descendre d’un cran', toTop: 'Mettre en haut',
    toBottom: 'Mettre en bas', undo: 'Annuler la modification', redo: 'Rétablir', save: 'Enregistrer la playlist',
    zoomIn: 'Zoomer', zoomOut: 'Dézoomer', zoomReset: 'Zoom 100 %',
  };
  const show = (v) => [].concat(v ?? []).join(tr('  ou  '));
  function capture(e, action) {
    if (['Tab'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Escape') return e.currentTarget.blur();
    const combo = comboOf(e);
    if (['Ctrl', 'Alt', 'Shift', 'Ctrl+Alt', 'Ctrl+Shift', 'Alt+Shift', 'Ctrl+Alt+Shift'].includes(combo)) return;
    patchUserFile('keybindings', { [action]: combo });
    e.currentTarget.blur();
  }
  const resetKey = (action) => patchUserFile('keybindings', { [action]: DEFAULTS.keybindings[action] });
</script>

<div class="form">
  <h3>{$t("Apparence")}</h3>
  <label for="theme">{$t("Thème")}</label>
  <select id="theme" value={c.theme} onchange={(e) => setConfig({ theme: e.currentTarget.value })}>
    <option value="">{$t("Par défaut")}</option>
    {#each themes as t}<option value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>{/each}
  </select>

  <label for="accent">{$t("Couleur d’accent")}</label>
  <div class="row-ctl">
    <input id="accent" type="color" value={c.accent || '#fa586a'} onchange={(e) => setConfig({ accent: e.currentTarget.value })} />
    {#if c.accent}<button class="small" onclick={() => setConfig({ accent: '' })}>{$t("Couleur du thème")}</button>{/if}
  </div>

  <label for="font">{$t("Taille du texte")}</label>
  <div class="row-ctl">
    <input id="font" type="range" min="11" max="20" step="1" value={c.fontSize} onchange={(e) => setConfig({ fontSize: +e.currentTarget.value })} />
    <span>{c.fontSize} px</span>
  </div>

  <label for="zoom">{$t("Zoom")}</label>
  <div class="row-ctl">
    <button class="small" onclick={() => stepZoom(-1)} aria-label={$t("Dézoomer")}>−</button>
    <span id="zoom">{Math.round($zoom * 100)} %</span>
    <button class="small" onclick={() => stepZoom(1)} aria-label={$t("Zoomer")}>+</button>
    <button class="small" onclick={() => setZoom(1)}>100 %</button>
  </div>

  <h3>{$t("Disposition")}</h3>
  <label for="density">{$t("Densité des listes")}</label>
  <select id="density" value={String(l.rowHeight)} onchange={(e) => setLayout({ rowHeight: +e.currentTarget.value })}>
    <option value="40">{$t("Compacte")}</option>
    <option value="52">{$t("Normale")}</option>
    <option value="64">{$t("Aérée")}</option>
  </select>

  <label for="side">{$t("Barre latérale")}</label>
  <div class="row-ctl">
    <select id="side" value={l.sidebar.position} onchange={(e) => setLayout({ sidebar: { position: e.currentTarget.value } })}>
      <option value="left">{$t("À gauche")}</option>
      <option value="right">{$t("À droite")}</option>
    </select>
    <input type="range" min="180" max="380" step="10" value={l.sidebar.width} onchange={(e) => setLayout({ sidebar: { width: +e.currentTarget.value } })} aria-label={$t("Largeur de la barre latérale")} />
    <span>{l.sidebar.width} px</span>
  </div>

  <label for="art">{$t("Taille des pochettes")}</label>
  <div class="row-ctl">
    <input id="art" type="range" min="24" max="72" step="4" value={l.artworkSize} onchange={(e) => setLayout({ artworkSize: +e.currentTarget.value })} />
    <span>{l.artworkSize} px</span>
  </div>

  <span>{$t("Colonnes des listes")}</span>
  <div class="columns-editor">
    {#each cols as col, i (col.id)}
      <div class="colrow">
        <button class="small" onclick={() => moveCol(i, -1)} disabled={i === 0} aria-label={$t('Monter {name}', { name: $t(COLUMN_LABELS[col.id] ?? col.id) })}>↑</button>
        <button class="small" onclick={() => moveCol(i, 1)} disabled={i === cols.length - 1} aria-label={$t('Descendre {name}', { name: $t(COLUMN_LABELS[col.id] ?? col.id) })}>↓</button>
        <span style="min-width: 120px">{$t(COLUMN_LABELS[col.id] ?? col.id)}</span>
        <input type="text" value={col.width} onchange={(e) => setWidth(i, e.currentTarget.value)} aria-label={$t("Largeur (px ou fr)")} title={$t("Largeur : 64 (pixels) ou 1.5fr (proportion)")} />
        <button class="small" onclick={() => removeCol(i)} disabled={col.id === 'title'} aria-label={$t('Masquer {name}', { name: $t(COLUMN_LABELS[col.id] ?? col.id) })}>{$t("Masquer")}</button>
      </div>
    {/each}
    {#if hidden.length}
      <div class="row-ctl">
        <span class="muted">{$t("Ajouter :")}</span>
        {#each hidden as id}<button class="small" onclick={() => addCol(id)}>＋ {$t(COLUMN_LABELS[id])}</button>{/each}
      </div>
    {/if}
  </div>

  <h3>{$t("Comportement")}</h3>
  <label for="autosave">{$t("Enregistrement des playlists")}</label>
  <select id="autosave" value={String(c.autoSaveDelayMs)} onchange={(e) => setConfig({ autoSaveDelayMs: +e.currentTarget.value })}>
    <option value="800">{$t("Automatique, rapide (0,8 s)")}</option>
    <option value="1500">{$t("Automatique (1,5 s)")}</option>
    <option value="4000">{$t("Automatique, lent (4 s)")}</option>
    <option value="0">{$t("Manuel (Ctrl+S)")}</option>
  </select>

  <label for="newdays">{$t("Page NEW : période")}</label>
  <select id="newdays" value={String(c.newDays)} onchange={(e) => setConfig({ newDays: +e.currentTarget.value })}>
    {#each [7, 14, 30, 60, 90] as d}<option value={String(d)}>{$t('{n} jours', { n: d })}</option>{/each}
  </select>

  <label for="favh">{$t("Page NEW : relire les favoris")}</label>
  <select id="favh" value={String(c.favoritesRefreshHours)} onchange={(e) => setConfig({ favoritesRefreshHours: +e.currentTarget.value })}>
    {#each FAV_REFRESH as [h, label]}<option value={String(h)}>{$t(label)}</option>{/each}
  </select>

  <label for="lang">{$t("Langue")}</label>
  <select id="lang" value={c.language} onchange={(e) => setConfig({ language: e.currentTarget.value })}>
    <option value="fr-FR">{$t("Français")}</option>
    <option value="en-US">{$t("English")}</option>
  </select>

  <h3>{$t("Raccourcis clavier")}</h3>
  {#each Object.keys(ACTION_LABELS) as action}
    <label for="kb-{action}">{$t(ACTION_LABELS[action])}</label>
    <div class="row-ctl">
      <input id="kb-{action}" class="kbd" readonly value={show(k[action])} onkeydown={(e) => capture(e, action)} title={$t("Clique puis appuie sur la combinaison voulue (Échap pour annuler)")} />
      <button class="small" onclick={() => resetKey(action)}>{$t("Par défaut")}</button>
    </div>
  {/each}
</div>
