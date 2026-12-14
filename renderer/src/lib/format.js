import { tr, locale } from '../i18n/index.js';

export function artwork(attrs, size = 64) {
  const url = attrs?.artwork?.url;
  if (!url) return '';
  const px = Math.round(size * (globalThis.devicePixelRatio || 1));
  return url.replace('{w}', px).replace('{h}', px).replace('{f}', 'jpg').replace('{c}', 'bb');
}

export function duration(ms) {
  if (!ms && ms !== 0) return '';
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function clock(seconds) {
  return duration((seconds || 0) * 1000);
}

// Release dates are plain days ("2026-11-23", read at noon so no time zone shifts the day);
// dateAdded values are full timestamps ("2026-11-23T22:54:44Z").
export function date(iso) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
}

export function plural(n, one, many) {
  return `${n} ${tr(n > 1 ? many : one)}`;
}
