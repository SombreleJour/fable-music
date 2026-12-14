// App language. French is the source text: t('Lire') returns 'Lire' in French and the en.js entry in English.
// Shared sinks (toast, menus, dialogs, confirmT) translate their text themselves; templates use {name}.
import { writable, derived, get } from 'svelte/store';
import EN from './en.js';

const DICTS = { en: EN };
export const lang = writable('fr');

export function translate(l, s, vars) {
  let out = (l !== 'fr' && DICTS[l]?.[s]) || s;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
  return out;
}

export const t = derived(lang, (l) => (s, vars) => translate(l, s, vars));
export const tr = (s, vars) => translate(get(lang), s, vars);
export const setLanguage = (code) => lang.set(String(code || 'fr').slice(0, 2) === 'en' ? 'en' : 'fr');
export const locale = () => (get(lang) === 'en' ? 'en-US' : 'fr-FR');
export const confirmT = (s, vars) => confirm(tr(s, vars));
