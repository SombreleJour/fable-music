<script>
  import { t } from '../i18n/index.js';
  import { go } from '../stores/app.js';
  import Interface from './settings/Interface.svelte';
  import Audio from './settings/Audio.svelte';
  import Effects from './settings/Effects.svelte';
  import Advanced from './settings/Advanced.svelte';

  let { tab = 'interface' } = $props();
  const TABS = [
    ['interface', 'Interface'],
    ['audio', 'Audio'],
    ['effects', 'Audio avancé'],
    ['advanced', 'Réglages avancés'],
  ];
</script>

<header class="page-head"><h1>{$t("Réglages")}</h1></header>
<nav class="settings-tabs" aria-label={$t("Sections des réglages")}>
  {#each TABS as [id, label]}
    <button class:active={tab === id} onclick={() => go('settings', { tab: id })}>{$t(label)}</button>
  {/each}
</nav>
<p class="muted small">{$t("Chaque changement est enregistré dans")} <code>~/.config/fable-music/user/</code> {$t("et s’applique immédiatement.")}</p>

{#if tab === 'audio'}<Audio />
{:else if tab === 'effects'}<Effects />
{:else if tab === 'advanced'}<Advanced />
{:else}<Interface />{/if}
