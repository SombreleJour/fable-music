<script>
  import { t, tr, confirmT, locale } from '../../i18n/index.js';
  import { onMount } from 'svelte';
  import { am } from '../../api/client.js';
  import { prefs, patchUserFile, toast } from '../../stores/app.js';
  import { safe } from '../../actions.js';
  import { settleUnsaved } from '../../lib/unsaved.js';

  let diag = $state(null);
  let apiPath = $state('/v1/me/storefront');
  let apiResult = $state('');
  let fileName = $state('config');
  let fileText = $state('');
  let fileError = $state('');
  let files = $state({ themes: [], presets: [] });

  const refresh = safe(async () => { diag = await window.app.advanced.diagnostics(); });
  const day = (iso) => (iso ? new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' }) : tr('inconnue'));

  const testSession = safe(async () => {
    await am('/v1/me/storefront');
    toast('Session Apple valide ✓');
  });
  const clearCache = safe(async (what, label) => {
    await window.app.advanced.clearCache(what);
    toast(tr('{what} vidé', { what: tr(label) }));
  });
  const reinstallWidevine = safe(async () => {
    if (!confirmT('Réinstaller Widevine ? L’application va redémarrer et retélécharger le module (quelques secondes).')) return;
    await settleUnsaved(); // the restart does not wait
    await window.app.advanced.reinstallWidevine();
  });
  const resetUser = safe(async () => {
    if (!confirmT('Réinitialiser config.json, layout.json et keybindings.json ? Les fichiers actuels sont gardés en .bak.')) return;
    await window.app.advanced.resetUserFiles();
    toast('Réglages réinitialisés (sauvegarde .bak)');
  });

  // Read-only API console: GET on /v1/… only; tokens are added by the client and never shown.
  const runApi = safe(async () => {
    const path = apiPath.trim();
    if (!/^\/v1\/[\w\-./?=&%,:\[\]]*$/.test(path)) { apiResult = tr('Chemin refusé : il doit commencer par /v1/.'); return; }
    apiResult = tr('Requête…');
    try { apiResult = JSON.stringify(await am(path), null, 2); } catch (e) { apiResult = tr('Erreur : {reason}', { reason: e.message }); }
  });

  const fileKey = (n) => (n.startsWith('theme:') ? `themes/${n.slice(6)}.css` : n);
  const loadFile = safe(async () => {
    fileError = '';
    fileText = await window.app.userRead(fileKey(fileName));
  });
  const saveFile = safe(async () => {
    fileError = '';
    const key = fileKey(fileName);
    if (!key.endsWith('.css')) {
      try { JSON.parse(fileText || '{}'); } catch (e) { fileError = tr('JSON invalide : {reason}', { reason: e.message }); return; }
    }
    await window.app.userWrite(key, key.endsWith('.css') ? fileText : fileText || '{}');
    toast('Fichier enregistré');
  });

  const copyLog = safe(async () => { await navigator.clipboard.writeText(diag?.log || ''); toast('Journal copié'); });

  onMount(async () => {
    refresh();
    files = await window.app.userList();
    loadFile();
  });
</script>

<div class="admin-box">
  <h2>{$t("Diagnostic")}</h2>
  {#if diag}
    <dl class="diag">
      <dt>{$t("Session Apple")}</dt><dd>{$t('expire le {date}', { date: day(diag.userTokenExpires) })} <button class="small" onclick={testSession}>{$t("Tester")}</button></dd>
      <dt>{$t("Jeton développeur")}</dt><dd>{$t('expire le {date}', { date: day(diag.developerTokenExpires) })} ({$t('renouvelé automatiquement')})</dd>
      <dt>{$t("Widevine")}</dt><dd>{Object.values(diag.widevine || {})[0]?.version ?? $t('non installé')} ({Object.values(diag.widevine || {})[0]?.status ?? '—'})</dd>
      <dt>{$t("Versions")}</dt><dd>Electron {diag.versions.electron} · Chromium {diag.versions.chrome} · Node {diag.versions.node} · MusicKit {window.MusicKit?.version ?? '—'}</dd>
    </dl>
    <div class="row-ctl"><strong>{$t("Journal")}</strong> <button class="small" onclick={refresh}>{$t("Actualiser")}</button> <button class="small" onclick={copyLog}>{$t("Copier")}</button></div>
    <pre>{diag.log || $t('Journal vide.')}</pre>
  {:else}
    <p class="muted">{$t("Chargement…")}</p>
  {/if}

  <h2>{$t("Caches et données")}</h2>
  <div class="row-ctl">
    <button onclick={() => clearCache('library', 'Cache de la bibliothèque')}>{$t("Vider le cache de la bibliothèque")}</button>
    <button onclick={() => clearCache('favorites', 'Cache des favoris')}>{$t("Vider le cache des favoris (page NEW)")}</button>
    <button onclick={() => clearCache('http', 'Cache HTTP')}>{$t("Vider le cache HTTP (pochettes…)")}</button>
  </div>
  <div class="row-ctl">
    <button onclick={reinstallWidevine}>{$t("Réinstaller Widevine…")}</button>
    <button class="danger" onclick={resetUser}>{$t("Réinitialiser les réglages…")}</button>
  </div>

  <h2>{$t("Outils développeur")}</h2>
  <div class="row-ctl">
    <button onclick={() => window.app.advanced.devtools()}>{$t("Ouvrir les outils de développement")}</button>
    <label class="row-ctl"><input type="checkbox" checked={$prefs.config.debug} onchange={(e) => patchUserFile('config', { debug: e.currentTarget.checked })} /> {$t("Journal verbeux (requêtes Apple dans la console)")}</label>
  </div>
  <form class="row-ctl" onsubmit={(e) => { e.preventDefault(); runApi(); }}>
    <label for="api">{$t("Console API (lecture seule, GET)")}</label>
    <input id="api" bind:value={apiPath} style="flex: 1; min-width: 280px" spellcheck="false" />
    <button type="submit">{$t("Envoyer")}</button>
  </form>
  {#if apiResult}<pre>{apiResult}</pre>{/if}

  <h2>{$t("Fichiers de personnalisation")}</h2>
  <div class="row-ctl">
    <select bind:value={fileName} onchange={loadFile} aria-label={$t("Fichier à éditer")}>
      <option value="config">config.json</option>
      <option value="layout">layout.json</option>
      <option value="keybindings">keybindings.json</option>
      {#each files.themes as t}<option value="theme:{t}">themes/{t}.css</option>{/each}
    </select>
    <button onclick={loadFile}>{$t("Recharger")}</button>
    <button class="primary" onclick={saveFile}>{$t("Enregistrer")}</button>
  </div>
  {#if fileError}<p class="error">{fileError}</p>{/if}
  <textarea class="code" bind:value={fileText} spellcheck="false" aria-label={$t("Contenu du fichier")}></textarea>
</div>
