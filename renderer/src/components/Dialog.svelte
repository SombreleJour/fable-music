<script>
  import { tick as settled } from 'svelte';
  import { dialog, closeDialog, editablePlaylists } from '../stores/app.js';
  import { t } from '../i18n/index.js';
  import { filterItems } from '../lib/search.js';
  import { trapTab, returnFocus } from '../lib/focus.js';

  let value = $state('');
  let filter = $state('');
  let ticked = $state.raw([]);
  $effect(() => {
    if ($dialog?.kind === 'ask') value = $dialog.value;
    if ($dialog?.kind === 'many') ticked = $dialog.options.filter((o) => o.checked).map((o) => o.value);
    filter = '';
  });
  let lists = $derived($dialog?.kind === 'pick'
    ? filterItems(editablePlaylists(), filter, (p) => [p.attributes.name])
    : []);
  let many = $derived($dialog?.kind === 'many'
    ? filterItems($dialog.options, filter, (o) => [o.label])
    : []);
  const tick = (v) => { ticked = ticked.includes(v) ? ticked.filter((x) => x !== v) : [...ticked, v]; };
  const focus = (el) => el.focus();
  // Runs before the field inside takes the focus: remembers where to give it back.
  let box = $state(null);
  let origin = null;
  $effect.pre(() => {
    if ($dialog && !origin) origin = document.activeElement;
    else if (!$dialog && origin) {
      const from = origin;
      origin = null;
      settled().then(() => returnFocus(from));
    }
  });
  let pressedOutside = false; // only a click that starts and ends outside closes the dialog
</script>

{#if $dialog}
  <div
    class="backdrop"
    role="presentation"
    onpointerdown={(e) => (pressedOutside = e.target === e.currentTarget)}
    onpointerup={(e) => (pressedOutside &&= e.target === e.currentTarget)}
    onclick={(e) => pressedOutside && e.target === e.currentTarget && closeDialog(null)}
  >
    <div class="dialog" bind:this={box} role="dialog" aria-modal="true" aria-label={$t($dialog.title)}>
      <h2>{$t($dialog.title)}</h2>
      {#if $dialog.kind === 'ask'}
        <form onsubmit={(e) => { e.preventDefault(); closeDialog(value.trim() || ($dialog.multiline ? '' : null)); }}>
          {#if $dialog.multiline}
            <textarea bind:value rows="4" placeholder={$t($dialog.placeholder)} aria-label={$t($dialog.title)} use:focus></textarea>
          {:else}
            <input bind:value placeholder={$t($dialog.placeholder)} use:focus />
          {/if}
          <div class="actions">
            <button type="button" onclick={() => closeDialog(null)}>{$t('Annuler')}</button>
            <button type="submit" class="primary">{$t($dialog.confirm)}</button>
          </div>
        </form>
      {:else if $dialog.kind === 'choose'}
        {#if $dialog.text}<p>{$dialog.text}</p>{/if}
        <ul class="picker">
          {#each $dialog.options as o (o.value)}
            <li><button class:danger={o.danger} onclick={() => closeDialog(o.value)}>{o.label}</button></li>
          {/each}
        </ul>
        <div class="actions"><button onclick={() => closeDialog(null)} use:focus>{$t('Annuler')}</button></div>
      {:else if $dialog.kind === 'many'}
        <input bind:value={filter} placeholder={$t('Filtrer les playlists…')} use:focus />
        <ul class="picker">
          {#each many as o (o.value)}
            <li><label class="tick"><input type="checkbox" checked={ticked.includes(o.value)} onchange={() => tick(o.value)} /> <span>{o.label}</span>{#if o.hint}<span class="muted">{o.hint}</span>{/if}</label></li>
          {/each}
        </ul>
        <div class="actions">
          <button onclick={() => closeDialog(null)}>{$t('Annuler')}</button>
          <button class="primary" onclick={() => closeDialog(ticked)}>{$t('Valider')}</button>
        </div>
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

<svelte:window onkeydown={(e) => {
  if (!$dialog) return;
  if (e.key === 'Escape') closeDialog(null);
  else if (box) trapTab(e, box);
}} />
