// Collects every French UI text the app translates: arguments of t/$t/tr/confirmT/toast/ask/pickPlaylist/plural,
// menu `label:` values, and the label tables (columns, shortcuts, tabs, effects…).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = new URL('../../renderer/src/', import.meta.url).pathname;
const CALLS = /(?:\$t|\btr|confirmT|toast|\bask|pickPlaylist|plural|clearCache)\(/g;
const LIT = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g;
const TABLE = /(?:LABELS|ACTION_LABELS|COLUMN_LABELS|REPEAT_LABEL|TABS|SECTIONS|KIND|FAV_REFRESH)\s*=\s*([\[{][\s\S]*?[\]}]);/g;
const isText = (s) => /\p{L}/u.test(s) && !/^[\w./-]+$/.test(s) || /^[A-ZÀ-Ý][a-zà-ÿ]+$/.test(s);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === 'i18n' ? [] : walk(p);
    return /\.(js|svelte)$/.test(d.name) ? [p] : [];
  });
}

function argSpan(src, start) {
  let depth = 1, i = start;
  for (; i < src.length && depth; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')') depth--;
  }
  return src.slice(start, i - 1);
}

export function collectKeys() {
  const keys = new Set();
  const add = (s) => { if (s && isText(s)) keys.add(s.replace(/\\'/g, "'")); };
  for (const f of walk(ROOT)) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(CALLS)) {
      const span = argSpan(src, m.index + m[0].length);
      // t / $t / tr / confirmT: the whole first argument is UI text, even a single lowercase word.
      if (/^(?:\$t|tr|confirmT)\($/.test(m[0])) {
        let depth = 0, end = span.length;
        for (let i = 0; i < span.length; i++) {
          const c = span[i];
          if ('([{'.includes(c)) depth++;
          else if (')]}'.includes(c)) depth--;
          else if (c === ',' && depth === 0) { end = i; break; }
        }
        for (const l of span.slice(0, end).matchAll(LIT)) if (l[1] ?? l[2]) keys.add((l[1] ?? l[2]).replace(/\\'/g, "'"));
      }
      // only the first argument and options' placeholder/confirm: skip `vars` objects' values except those
      for (const l of span.matchAll(LIT)) add(l[1] ?? l[2]);
    }
    for (const m of src.matchAll(/label:\s*([^,}]+?)(?:,\s*(?:action|danger|disabled|params)|\s*})/g)) {
      for (const l of m[1].matchAll(LIT)) add(l[1] ?? l[2]);
    }
    // plural('morceau', 'morceaux'): every word is UI text; effect parameters: num('Préampli', …), bool('Mono')
    for (const m of src.matchAll(/plural\(/g)) {
      for (const l of argSpan(src, m.index + 7).matchAll(LIT)) keys.add(l[1] ?? l[2]);
    }
    for (const m of src.matchAll(/\b(?:num|bool)\(\s*'([^']+)'/g)) add(m[1]);
    // equalizer presets: `Rock: eq(…)`, `'Basses +': eq(…)`
    for (const m of src.matchAll(/^\s*'?([^'\n:]+?)'?:\s*eq\(/gm)) keys.add(m[1]);
    for (const m of src.matchAll(TABLE)) {
      for (const l of m[1].matchAll(LIT)) add(l[1] ?? l[2]);
    }
  }
  return [...keys].sort();
}

if (process.argv[1] && process.argv[1].endsWith('i18n-keys.js')) {
  console.log(JSON.stringify(collectKeys(), null, 0));
}
