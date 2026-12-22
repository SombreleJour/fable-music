// Web Audio graph behind MusicKit's <audio id="apple-music-player">, built only when an effect is on.
// source → [enabled effects, in order] → analyser (meter) → speakers
import { writable, get } from 'svelte/store';
import { EQ_FREQS, dbToGain, normalizeChain, anyEnabled } from '../lib/effects.js';
import { player } from './musickit.js';

export const effectsStatus = writable({ blocked: false });

let ctx = null;
let element = null;
let source = null;
let analyser = null;
let nodes = [];
let chain = null;
const impulses = new Map();

function makeImpulse(decay) {
  const key = decay.toFixed(1);
  if (impulses.has(key)) return impulses.get(key);
  const len = Math.floor(ctx.sampleRate * decay);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  }
  impulses.set(key, buf);
  return buf;
}

// Each builder returns { input, output } (and registers every node it creates).
const BUILD = {
  equalizer(p, keep) {
    const pre = keep(ctx.createGain());
    pre.gain.value = dbToGain(p.preamp);
    let last = pre;
    EQ_FREQS.forEach((f, i) => {
      const b = keep(ctx.createBiquadFilter());
      b.type = i === 0 ? 'lowshelf' : i === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking';
      b.frequency.value = f;
      b.Q.value = 1.41;
      b.gain.value = p[`b${i}`];
      last.connect(b);
      last = b;
    });
    return { input: pre, output: last };
  },
  bass(p, keep) {
    const input = keep(ctx.createGain());
    const out = keep(ctx.createGain());
    const shelf = keep(ctx.createBiquadFilter());
    shelf.type = 'lowshelf';
    shelf.frequency.value = p.frequency;
    shelf.gain.value = p.amount;
    input.connect(shelf).connect(out);
    if (p.harmonics > 0) {
      const lp = keep(ctx.createBiquadFilter());
      lp.type = 'lowpass';
      lp.frequency.value = p.frequency;
      const shaper = keep(ctx.createWaveShaper());
      const curve = new Float32Array(1024);
      for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / 512) - 1) * 3);
      shaper.curve = curve;
      const g = keep(ctx.createGain());
      g.gain.value = p.harmonics * 0.5;
      input.connect(lp).connect(shaper).connect(g).connect(out);
    }
    return { input, output: out };
  },
  compressor(p, keep) {
    const c = keep(ctx.createDynamicsCompressor());
    c.threshold.value = p.threshold;
    c.ratio.value = p.ratio;
    c.knee.value = p.knee;
    c.attack.value = p.attack;
    c.release.value = p.release;
    const g = keep(ctx.createGain());
    g.gain.value = dbToGain(p.makeup);
    c.connect(g);
    return { input: c, output: g };
  },
  stereo(p, keep) {
    // Mid/side width: L' = L(1+w)/2 + R(1-w)/2, R' = R(1+w)/2 + L(1-w)/2 ; mono = width 0.
    const w = p.mono ? 0 : p.width;
    const split = keep(ctx.createChannelSplitter(2));
    const merge = keep(ctx.createChannelMerger(2));
    const gain = (v) => { const g = keep(ctx.createGain()); g.gain.value = v; return g; };
    const same = (1 + w) / 2;
    const cross = (1 - w) / 2;
    split.connect(gain(same), 0).connect(merge, 0, 0);
    split.connect(gain(cross), 1).connect(merge, 0, 0);
    split.connect(gain(same), 1).connect(merge, 0, 1);
    split.connect(gain(cross), 0).connect(merge, 0, 1);
    const pan = keep(ctx.createStereoPanner());
    pan.pan.value = p.balance;
    merge.connect(pan);
    return { input: split, output: pan };
  },
  crossfeed(p, keep) {
    // Each ear also gets a little of the other channel, low-passed and slightly delayed (headphones).
    const split = keep(ctx.createChannelSplitter(2));
    const merge = keep(ctx.createChannelMerger(2));
    const comp = 1 / (1 + p.amount * 0.5);
    for (const [from, to] of [[0, 0], [1, 1]]) {
      const g = keep(ctx.createGain());
      g.gain.value = comp;
      split.connect(g, from).connect(merge, 0, to);
    }
    for (const [from, to] of [[0, 1], [1, 0]]) {
      const lp = keep(ctx.createBiquadFilter());
      lp.type = 'lowpass';
      lp.frequency.value = p.cutoff;
      const d = keep(ctx.createDelay(0.01));
      d.delayTime.value = 0.0003;
      const g = keep(ctx.createGain());
      g.gain.value = p.amount * comp;
      split.connect(lp, from).connect(d).connect(g).connect(merge, 0, to);
    }
    return { input: split, output: merge };
  },
  reverb(p, keep) {
    const input = keep(ctx.createGain());
    const out = keep(ctx.createGain());
    const dry = keep(ctx.createGain());
    dry.gain.value = 1 - p.mix;
    const wet = keep(ctx.createGain());
    wet.gain.value = p.mix;
    const conv = keep(ctx.createConvolver());
    conv.buffer = makeImpulse(p.decay);
    input.connect(dry).connect(out);
    input.connect(conv).connect(wet).connect(out);
    return { input, output: out };
  },
  limiter(p, keep) {
    const c = keep(ctx.createDynamicsCompressor());
    c.threshold.value = p.ceiling;
    c.knee.value = 0;
    c.ratio.value = 20;
    c.attack.value = 0.001;
    c.release.value = p.release;
    return { input: c, output: c };
  },
  output(p, keep) {
    const g = keep(ctx.createGain());
    g.gain.value = dbToGain(p.gain);
    return { input: g, output: g };
  },
};

function teardown() {
  source?.disconnect();
  nodes.forEach((n) => { try { n.disconnect(); } catch { /* already */ } });
  nodes = [];
}

function rebuild() {
  const el = document.getElementById('apple-music-player');
  if (!el) return; // MusicKit creates it at first playback; nowPlayingItemDidChange calls us again
  if (!ctx) ctx = new AudioContext();
  if (el !== element) {
    // One MediaElementSource per element, for its whole life.
    element = el;
    source = ctx.createMediaElementSource(el);
  }
  teardown();
  analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  let last = source;
  for (const e of chain.filter((x) => x.enabled)) {
    const { input, output } = BUILD[e.type](e.params, (n) => (nodes.push(n), n));
    last.connect(input);
    last = output;
  }
  last.connect(analyser);
  analyser.connect(ctx.destination);
  nodes.push(analyser);
  if (ctx.state === 'suspended') ctx.resume();
}

let pending = false;
export function applyEffectsConfig(stored) {
  chain = normalizeChain(stored);
  // Nothing on and no graph yet: never touch the audio element (keeps plain playback untouched).
  if (!anyEnabled(chain) && !source) return;
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; rebuild(); });
}

// MusicKit may swap its <audio> element between tracks.
export function onTrackChange() {
  if (chain && (anyEnabled(chain) || source)) rebuild();
}

// Output level in dBFS (−Infinity when silent), for the meter.
export function level() {
  if (!analyser) return -Infinity;
  const buf = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(buf);
  let sum = 0;
  for (const v of buf) sum += v * v;
  return 10 * Math.log10(sum / buf.length);
}

// DRM guard: protected audio routed through Web Audio may come out as pure zeros in some Chromium builds.
// 4 s of exact silence while a track is playing → report it (the caller turns effects off and offers a reload).
let silentSince = 0;
export function startGuard(onBlocked) {
  const timer = setInterval(() => {
    const p = get(player);
    // Volume 0 is silent here too: it says nothing about the DRM.
    if (!source || !p.playing || p.time < 1 || p.volume === 0) { silentSince = 0; return; }
    if (level() > -140) { silentSince = 0; return; }
    if (!silentSince) silentSince = Date.now();
    else if (Date.now() - silentSince > 4000) {
      clearInterval(timer);
      effectsStatus.set({ blocked: true });
      onBlocked();
    }
  }, 500);
}
