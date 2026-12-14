<script>
  import { dialog, closeDialog, editablePlaylists } from '../stores/app.js';
  import { t } from '../i18n/index.js';

  let value = $state('');
  let filter = $state('');
  $effect(() => {
    if ($dialog?.kind === 'ask') value = $dialog.value;
    filter = '';
  });
  let lists = $derived($dialog?.kind === 'pick'
    ? editablePlaylists().filter((p) => p.attributes.name.toLowerCase().includes(filter.toLowerCase()))
    : []);
  const focus = (el) => el.focus();
</script>

{#if $dialog}
  <div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && closeDialog(null)}>
    <div class="dialog" role="dialog" aria-modal="true" aria-label={$t($dialog.title)}>
      <h2>{$t($dialog.title)}</h2>
      {#if $dialog.kind === 'ask'}
        <form onsubmit={(e) => { e.preventDefault(); closeDialog(value.trim() || null); }}>
          <input bind:value placeholder={$t($dialog.placeholder)} use:focus />
          <div class="actions">
            <button type="button" onclick={() => closeDialog(null)}>{$t('Annuler')}</button>
            <button type="submit" class="primary">{$t($dialog.confirm)}</button>
          </div>
        </form>
      {:else}
        <input bind:value={filter} placeholder={$t('Filtrer les playlists…')} use:focus />
        <ul class="picker">
          <li><button class="primary" onclick={() => closeDialog({ create: true })}>＋ {$t('Nouvelle playlist…')}</button></li>
          {#each lists as p (p.id)}
            <li><button onclick={() => closeDialog(p)}>{p.attributes.name}</button></li>
          {/each}
        </ul>
        <div class="actions"><button onclick={() => closeDialog(null)}>{$t('Annuler')}</button></div>
      {/if}
    </div>
  </div>
{/if}

<svelte:window onkeydown={(e) => $dialog && e.key === 'Escape' && closeDialog(null)} />
