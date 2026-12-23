<script>
  import { onDestroy, tick } from 'svelte';
  import { t } from '../i18n/index.js';
  import { prefs, patchUserFile, toast } from '../stores/app.js';
  import { safe } from '../actions.js';
  import { trapTab } from '../lib/focus.js';
  import { hexToHsv, hsvToHex, normalizeHex } from '../lib/color.js';

  let { id } = $props();

  const COLOR_LABELS = {
    'ff3b30': 'Rouge', 'ff9500': 'Orange', 'ffcc00': 'Jaune', '34c759': 'Vert', '2ed3b7': 'Menthe', '30b0c7': 'Turquoise',
    '4fb3ff': 'Bleu ciel', '0a6cff': 'Bleu', '5856d6': 'Indigo', 'af52de': 'Violet', 'ff4d8d': 'Rose', '8e8e93': 'Gris',
  };
  const PRESETS = Object.entries(COLOR_LABELS).map(([code, label]) => ({ hex: `#${code}`, label }));

  let open = $state(false);
  let picking = $state(false);
  let hsv = $state.raw({ h: 0, s: 0, v: 0 }); // kept apart from the hexadecimal code: a gray has no hue of its own
  let before = $state('');
  let field = $state(null);
  let trigger = $state(null);
  let square = $state(null);
  const hex = $derived(hsvToHex(hsv));

  // The color on screen: the user's, else the theme's.
  const shown = () => normalizeHex(getComputedStyle(document.documentElement).getPropertyValue('--color-accent')) ?? '#fa586a';

  // Shown at once, written to config.json once the color stops moving.
  const write = safe((accent) => patchUserFile('config', { accent }));
  let timer = null;
  let unwritten = null;
  function flush() {
    clearTimeout(timer);
    if (unwritten !== null) write(unwritten);
    unwritten = null;
  }
  function apply(accent) {
    prefs.update((p) => ({ ...p, config: { ...p.config, accent } }));
    unwritten = accent;
    clearTimeout(timer);
    timer = setTimeout(flush, 300);
  }
  function setHsv(next) { hsv = next; apply(hsvToHex(next)); }
  const setHex = (value) => setHsv(hexToHsv(value));
  async function useTheme() {
    apply('');
    await tick();
    hsv = hexToHsv(shown());
  }

  function toggle() {
    if (open) return close();
    before = shown();
    hsv = hexToHsv(before);
    open = true;
  }
  function close() {
    flush();
    open = false;
    trigger?.focus({ preventScroll: true });
  }
  let destroyed = false;
  onDestroy(() => { destroyed = true; flush(); });

  async function pick() {
    picking = true;
    try {
      const { color, unavailable } = await window.app.pickColor();
      if (destroyed) return;
      if (unavailable) toast('La pipette du système n’est pas disponible. Choisis la couleur dans le panneau.', 'error');
      else if (color) setHex(color);
    } finally {
      picking = false;
    }
  }

  const clamp = (x) => Math.max(0, Math.min(100, x));
  function aim(e) {
    if (e.type === 'pointerdown') {
      if (e.button !== 0) return;
      square.setPointerCapture(e.pointerId);
    } else if (!square.hasPointerCapture(e.pointerId)) return;
    const r = square.getBoundingClientRect();
    setHsv({ h: hsv.h, s: clamp(((e.clientX - r.left) / r.width) * 100), v: clamp(100 - ((e.clientY - r.top) / r.height) * 100) });
  }
  function nudge(e) {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!move || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 2;
    setHsv({ h: hsv.h, s: clamp(hsv.s + move[0] * step), v: clamp(hsv.v + move[1] * step) });
  }
  function typed(e) {
    const value = normalizeHex(e.currentTarget.value);
    if (value) setHex(value);
    e.currentTarget.value = value ?? hex; // what is not a color is put back
  }

  function onpointerdown(e) {
    if (open && !picking && !field.contains(e.target) && !e.target.closest?.(`label[for="${id}"]`)) close();
  }
  function onkeydown(e) {
    if (!open || picking) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  }
  // Keys used in the panel do not trigger the shortcuts of the app (Ctrl and Alt ones still do).
  function panelKeys(e) {
    if (e.key === 'Escape') return;
    trapTab(e, e.currentTarget);
    if (!e.ctrlKey && !e.altKey) e.stopPropagation();
  }
  const enter = (el) => {
    // In a narrow window, moved left just enough to stay inside the page.
    const over = el.getBoundingClientRect().right + 12 - el.closest('.content').getBoundingClientRect().right;
    if (over > 0) el.style.left = `${-over}px`;
    el.scrollIntoView({ block: 'nearest' });
    square.focus({ preventScroll: true });
  };
</script>

<svelte:window onpointerdowncapture={onpointerdown} {onkeydown} />

<div class="color-field" bind:this={field}>
  <button {id} class="color-swatch" bind:this={trigger} onclick={toggle} aria-label={$t('Couleur secondaire')} aria-haspopup="dialog" aria-expanded={open}></button>
  {#if open}
    <div class="color-panel" role="dialog" tabindex="-1" aria-label={$t('Couleur secondaire')} onkeydown={panelKeys} use:enter style:--hue={hsvToHex({ h: hsv.h, s: 100, v: 100 })}>
      <div class="color-presets" role="group" aria-label={$t('Couleurs proposées')}>
        {#each PRESETS as p (p.hex)}
          <button class:on={p.hex === hex} style:background={p.hex} title={$t(p.label)} aria-label={$t(p.label)} aria-pressed={p.hex === hex} onclick={() => setHex(p.hex)}></button>
        {/each}
      </div>
      <div
        class="color-square" bind:this={square} role="slider" tabindex="0"
        aria-label={$t('Intensité et luminosité')} aria-valuenow={Math.round(hsv.s)}
        aria-valuetext={$t('Intensité {s} %, luminosité {v} %', { s: Math.round(hsv.s), v: Math.round(hsv.v) })}
        style:background="linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, var(--hue))"
        onpointerdown={aim} onpointermove={aim} onkeydown={nudge}
      ><span style:left="{hsv.s}%" style:top="{100 - hsv.v}%" style:background={hex}></span></div>
      <input class="color-hue" type="range" min="0" max="360" step="1" value={hsv.h} aria-label={$t('Teinte')} oninput={(e) => setHsv({ ...hsv, h: +e.currentTarget.value })} />
      <div class="color-values">
        <div class="color-compare" role="img" title={$t('Avant / après')} aria-label={$t('Avant / après')}><span style:background={before}></span><span style:background={hex}></span></div>
        <input type="text" value={hex} spellcheck="false" maxlength="7" aria-label={$t('Code de la couleur')} onchange={typed} />
      </div>
      <div class="color-actions">
        <button onclick={pick} disabled={picking}>{picking ? $t('Clique sur une couleur…') : $t('Pipette')}</button>
        <button onclick={useTheme} disabled={!$prefs.config.accent}>{$t('Couleur du thème')}</button>
        <button class="close" onclick={close}>{$t('Fermer')}</button>
      </div>
    </div>
  {/if}
</div>
