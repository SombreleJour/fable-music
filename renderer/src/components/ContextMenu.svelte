<script>
  import { t } from '../i18n/index.js';
  import { stepFocus, trapTab, returnFocus } from '../lib/focus.js';
  let { x, y, items, onclose } = $props();
  const W = 260;
  let height = $derived(items.length * 32 + 12);
  let left = $derived(Math.min(x, window.innerWidth - W - 8));
  let top = $derived(Math.max(8, Math.min(y, window.innerHeight - height - 8)));

  let box = $state(null);
  const origin = document.activeElement;
  // The menu takes the focus, not its first entry: Space then keeps playing and pausing after a mouse click.
  const enter = (el) => {
    const byKeyboard = origin?.matches?.(':focus-visible');
    if (byKeyboard) stepFocus(el, 1); else el.focus({ preventScroll: true });
  };
  // Before the action: a dialog it opens will give the focus back to the same place.
  function close() {
    returnFocus(origin, box);
    onclose();
  }
  function onkeydown(e) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) stepFocus(box, step);
    else if (e.key === 'Escape') close();
    else return trapTab(e, box);
    e.preventDefault();
    e.stopPropagation();
  }
</script>

<svelte:window onclick={onclose} onblur={onclose} onkeydown={(e) => e.key === 'Escape' && close()} />

<div class="menu" role="menu" tabindex="-1" bind:this={box} use:enter {onkeydown} style="left:{left}px; top:{top}px; width:{W}px">
  {#each items as it}
    {#if it.separator}
      <hr />
    {:else}
      <button
        role="menuitem"
        class:danger={it.danger}
        disabled={it.disabled}
        onclick={(e) => { e.stopPropagation(); close(); it.action(); }}
      >{$t(it.label)}</button>
    {/if}
  {/each}
</div>
