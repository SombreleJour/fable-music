<script>
  import { t } from '../i18n/index.js';
  let { x, y, items, onclose } = $props();
  const W = 260;
  let height = $derived(items.length * 32 + 12);
  let left = $derived(Math.min(x, window.innerWidth - W - 8));
  let top = $derived(Math.max(8, Math.min(y, window.innerHeight - height - 8)));
</script>

<svelte:window onclick={onclose} onblur={onclose} onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="menu" role="menu" style="left:{left}px; top:{top}px; width:{W}px">
  {#each items as it}
    {#if it.separator}
      <hr />
    {:else}
      <button
        role="menuitem"
        class:danger={it.danger}
        disabled={it.disabled}
        onclick={(e) => { e.stopPropagation(); onclose(); it.action(); }}
      >{$t(it.label)}</button>
    {/if}
  {/each}
</div>
