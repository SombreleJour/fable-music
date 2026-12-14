// Audio effect chain, EasyEffects-style: an ordered list of effects, each one on/off with its parameters.
// Pure data and validation here (tested); the Web Audio graph lives in player/effects.js.

export const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const hz = (f) => (f >= 1000 ? `${f / 1000} kHz` : `${f} Hz`);

const num = (label, min, max, step, def, unit = '') => ({ kind: 'number', label, min, max, step, def, unit });
const bool = (label, def = false) => ({ kind: 'bool', label, def });

export const EFFECTS = {
  equalizer: {
    label: 'Égaliseur 10 bandes',
    params: {
      preamp: num('Préampli', -12, 12, 0.5, 0, 'dB'),
      ...Object.fromEntries(EQ_FREQS.map((f, i) => [`b${i}`, num(hz(f), -12, 12, 0.5, 0, 'dB')])),
    },
  },
  bass: {
    label: 'Renfort de basses',
    params: {
      amount: num('Renfort', 0, 12, 0.5, 4, 'dB'),
      frequency: num('Fréquence', 40, 200, 5, 100, 'Hz'),
      harmonics: num('Harmoniques', 0, 1, 0.05, 0.2),
    },
  },
  compressor: {
    label: 'Compresseur',
    params: {
      threshold: num('Seuil', -60, 0, 1, -24, 'dB'),
      ratio: num('Ratio', 1, 20, 0.5, 4, ':1'),
      knee: num('Genou', 0, 40, 1, 20, 'dB'),
      attack: num('Attaque', 0.001, 1, 0.001, 0.01, 's'),
      release: num('Relâchement', 0.01, 1, 0.01, 0.25, 's'),
      makeup: num('Gain de compensation', 0, 24, 0.5, 0, 'dB'),
    },
  },
  stereo: {
    label: 'Outils stéréo',
    params: {
      balance: num('Balance', -1, 1, 0.05, 0),
      width: num('Largeur', 0, 2, 0.05, 1, '×'),
      mono: bool('Mono'),
    },
  },
  crossfeed: {
    label: 'Crossfeed (casque)',
    params: {
      amount: num('Intensité', 0, 1, 0.05, 0.3),
      cutoff: num('Coupure', 300, 1500, 10, 700, 'Hz'),
    },
  },
  reverb: {
    label: 'Réverbération',
    params: {
      mix: num('Dosage', 0, 1, 0.01, 0.15),
      decay: num('Durée', 0.3, 6, 0.1, 2, 's'),
    },
  },
  limiter: {
    label: 'Limiteur',
    params: {
      ceiling: num('Plafond', -12, 0, 0.5, -1, 'dB'),
      release: num('Relâchement', 0.01, 1, 0.01, 0.1, 's'),
    },
  },
  output: {
    label: 'Gain de sortie',
    params: { gain: num('Gain', -24, 12, 0.5, 0, 'dB') },
  },
};

export const DEFAULT_ORDER = ['equalizer', 'bass', 'compressor', 'stereo', 'crossfeed', 'reverb', 'limiter', 'output'];

const eq = (...g) => Object.fromEntries(g.map((v, i) => [`b${i}`, v]));
export const EQ_PRESETS = {
  Plat: eq(0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
  Rock: eq(4, 3, 2, 0, -1, -1, 1, 2, 3, 4),
  Pop: eq(-1, 1, 3, 4, 3, 0, -1, -1, 1, 2),
  Classique: eq(3, 2, 1, 0, 0, 0, -1, -1, 1, 3),
  Jazz: eq(3, 2, 1, 2, -1, -1, 0, 1, 2, 3),
  Électro: eq(5, 4, 1, 0, -2, 1, 0, 1, 4, 5),
  'Basses +': eq(6, 5, 4, 2, 0, 0, 0, 0, 0, 0),
  'Aigus +': eq(0, 0, 0, 0, 0, 1, 2, 4, 5, 6),
  Voix: eq(-2, -1, 0, 2, 4, 4, 3, 1, 0, -1),
};

export const dbToGain = (db) => 10 ** (db / 20);

export function defaultEffect(type) {
  const params = Object.fromEntries(Object.entries(EFFECTS[type].params).map(([k, p]) => [k, p.def]));
  return { type, enabled: false, params };
}

export const defaultChain = () => DEFAULT_ORDER.map(defaultEffect);

// Clamp to the allowed range and step grid; unknown keys are dropped, missing ones get their default.
export function clampParams(type, params = {}) {
  const out = {};
  for (const [k, p] of Object.entries(EFFECTS[type].params)) {
    const v = params[k];
    if (p.kind === 'bool') { out[k] = typeof v === 'boolean' ? v : p.def; continue; }
    const n = Number(v);
    if (!Number.isFinite(n)) { out[k] = p.def; continue; }
    const clamped = Math.min(p.max, Math.max(p.min, n));
    out[k] = Number((Math.round((clamped - p.min) / p.step) * p.step + p.min).toFixed(4));
  }
  return out;
}

// Any stored chain (config, preset file, older version) → a full valid chain in the FIXED order
// (DEFAULT_ORDER): known effects only, first occurrence wins, missing effects added (off).
export function normalizeChain(chain) {
  const byType = new Map();
  for (const e of Array.isArray(chain) ? chain : []) {
    if (e && EFFECTS[e.type] && !byType.has(e.type)) byType.set(e.type, e);
  }
  return DEFAULT_ORDER.map((t) => {
    const e = byType.get(t);
    return e ? { type: t, enabled: e.enabled === true, params: clampParams(t, e.params) } : defaultEffect(t);
  });
}

export const anyEnabled = (chain) => Array.isArray(chain) && chain.some((e) => e?.enabled);

