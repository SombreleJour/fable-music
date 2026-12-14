// Defaults for the three user files; anything in client/user/*.json overrides them key by key.

export const DEFAULTS = {
  config: {
    theme: '',
    language: 'fr-FR',
    audioQuality: 'HIGH', // MusicKit.PlaybackBitrate: STANDARD (64) or HIGH (256)
    autoSaveDelayMs: 1500, // 0 = save playlist edits only with Ctrl+S / the button
    newDays: 30,
    favoritesRefreshHours: 24,
    accent: '',
    fontSize: 14,
    startVolume: 0.8,
    rememberVolume: true,
    autoplay: false,
    audioEffects: null, // null = all effects off (see lib/effects.js)
    debug: false,
  },
  layout: {
    window: { width: 1280, height: 820 },
    sidebar: { position: 'left', width: 240 },
    artworkSize: 48,
    rowHeight: 52,
    queue: { width: 380 },
    trackColumns: [
      { id: 'index', width: 44 },
      { id: 'artwork', width: 56 },
      { id: 'title', width: '2fr' },
      { id: 'artist', width: '1.4fr' },
      { id: 'album', width: '1.4fr' },
      { id: 'dateAdded', width: 100 },
      { id: 'duration', width: 64 },
    ],
  },
  keybindings: {
    playPause: 'Space',
    next: 'Ctrl+ArrowRight',
    previous: 'Ctrl+ArrowLeft',
    selectAll: 'Ctrl+A',
    clearSelection: 'Escape',
    remove: 'Delete',
    moveUp: 'Alt+ArrowUp',
    moveDown: 'Alt+ArrowDown',
    toTop: 'Alt+Home',
    toBottom: 'Alt+End',
    back: ['Ctrl+Z', 'Alt+ArrowLeft'],
    undo: 'Ctrl+Alt+Z',
    redo: ['Ctrl+Alt+Shift+Z', 'Ctrl+Y'],
    save: 'Ctrl+S',
    search: 'Ctrl+F',
    zoomIn: ['Ctrl++', 'Ctrl+='],
    zoomOut: ['Ctrl+-'],
    zoomReset: ['Ctrl+0'],
    queue: 'Ctrl+L',
  },
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

export function deepMerge(base, over) {
  if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = deepMerge(base[k], v);
  return out;
}

// "Ctrl+Shift+Z" ↔ KeyboardEvent
// Symbols (+, -, =…) need Shift on some layouts (AZERTY "+"): Shift is ignored for them.
const isSymbol = (k) => k.length === 1 && !/[\p{L}\p{N}]/u.test(k);
// Physical keys, for layouts where the printed character differs (AZERTY "0" is "à", numpad).
const CODE_KEYS = { Digit0: '0', Numpad0: '0', NumpadAdd: '+', NumpadSubtract: '-', Equal: '=', Minus: '-' };

function combo(e, key) {
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey && !isSymbol(key)) parts.push('Shift');
  const k = key === ' ' ? 'Space' : key.length === 1 ? key.toUpperCase() : key;
  if (!['Control', 'Alt', 'Shift', 'Meta'].includes(k)) parts.push(k);
  return parts.join('+');
}

export function comboOf(e) {
  return combo(e, e.key);
}

export function actionFor(e, keybindings) {
  const combos = [comboOf(e)];
  if (CODE_KEYS[e.code]) combos.push(combo(e, CODE_KEYS[e.code]));
  const wanted = combos.map((c) => c.toLowerCase());
  for (const [action, keys] of Object.entries(keybindings)) {
    for (const k of [].concat(keys)) if (wanted.includes(String(k).toLowerCase())) return action;
  }
  return null;
}

const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
export function nextZoom(current, dir) {
  if (dir === 0) return 1;
  const i = ZOOM_STEPS.findIndex((z) => z >= current - 0.001);
  const at = i < 0 ? ZOOM_STEPS.length - 1 : i;
  const exact = Math.abs(ZOOM_STEPS[at] - current) < 0.001;
  const j = dir > 0 ? (exact ? at + 1 : at) : at - 1;
  return ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, j))];
}
