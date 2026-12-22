// Filters typed by the user: accents, case, word order and small typing mistakes do not matter.

const plain = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ß/g, 'ss');
const wordsOf = (s) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// Mistakes allowed in a typed word: none in a short one, where another word is always close.
const allowed = (word) => (word.length < 4 ? 0 : word.length < 6 ? 1 : 2);

// Mistakes (letter missing, added, wrong, or two swapped) between `typed` and the closest beginning of `word`.
export function mistakes(typed, word) {
  let before = [];
  let row = Array.from({ length: word.length + 1 }, (_, j) => j);
  for (let i = 1; i <= typed.length; i++) {
    const next = [i];
    for (let j = 1; j <= word.length; j++) {
      const same = typed[i - 1] === word[j - 1];
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row;
    row = next;
  }
  return Math.min(...row);
}

// In a typed word of 6 or 7 letters, two mistakes reach many unrelated words ("caparza" → "capra", "camara"):
// there, the word found must be at least as long, and its end counts too.
function wordDistance(typed, word) {
  const off = mistakes(typed, word);
  if (off < 2 || typed.length > 7) return off;
  if (word.length < typed.length || word.length > typed.length + 2) return Infinity;
  const reversed = (s) => [...s].reverse().join('');
  return Math.max(off, mistakes(reversed(typed), reversed(word)));
}

// Same thing for several words at once, against a name read from any of its words: "sa la lane" → "So La Lune".
function phraseMistakes(typed, words) {
  let best = Infinity;
  for (let i = 0; i < words.length && best > 0; i++) best = Math.min(best, mistakes(typed, words.slice(i).join(' ').slice(0, typed.length + 2)));
  return best;
}

const known = new WeakMap(); // words of an item's object, read once: one list per text, and all of them together
function itemWords(owner, texts) {
  if (!known.has(owner)) {
    const fields = texts.map(wordsOf);
    known.set(owner, { fields, all: fields.flat() });
  }
  return known.get(owner);
}

// textsOf: (item) => [name, artist…]. Every typed word must be found.
// Mistakes are only supposed when no item has every word as typed, at the beginning of its words. Then, in order:
// the whole text close to a name, words found inside others, and words close to the typed ones (fewest mistakes first).
export function filterItems(items, query, textsOf) {
  const typed = wordsOf(query);
  if (!typed.length) return items;
  const words = (item) => itemWords(item.attributes ?? item, textsOf(item));
  const starts = (q, w) => w.startsWith(q);
  const inside = (q, w) => w.includes(q);
  const keep = (testFor) => items.filter((item) => typed.every((q) => words(item).all.some((w) => testFor(q)(q, w))));

  const found = keep(() => inside);
  if (found.some((item) => typed.every((q) => words(item).all.some((w) => starts(q, w))))) return found;

  const phrase = typed.join(' ');
  if (typed.length > 1 && allowed(phrase)) {
    const seen = new Map(); // the same artists and albums come back in thousands of songs
    const distance = (field) => {
      const key = field.join(' ');
      if (!seen.has(key)) seen.set(key, phraseMistakes(phrase, field));
      return seen.get(key);
    };
    const distances = items.map((item) => Math.min(...words(item).fields.map(distance)));
    const best = distances.reduce((a, b) => Math.min(a, b), Infinity);
    if (best <= allowed(phrase)) return items.filter((_, i) => distances[i] === best);
  }
  if (found.length) return found;

  const seen = new Map();
  const wordMistakes = (q, w) => {
    const key = `${q} ${w}`;
    if (!seen.has(key)) seen.set(key, inside(q, w) ? 0 : allowed(q) ? wordDistance(q, w) : Infinity);
    return seen.get(key);
  };
  const unknown = new Set(typed.filter((q) => !items.some((item) => words(item).all.some((w) => inside(q, w)))));
  for (const max of [1, 2]) {
    const close = (q, w) => wordMistakes(q, w) <= Math.min(max, allowed(q));
    // First only in the words found nowhere as typed, then in any word.
    const corrected = unknown.size ? keep((q) => (unknown.has(q) ? close : inside)) : [];
    const result = corrected.length ? corrected : keep(() => close);
    if (result.length) return result;
  }
  return [];
}

// The names closest to a text that found nothing, shortest first.
export function closeNames(names, query, count = 3) {
  const typed = wordsOf(query).join(' ');
  if (!allowed(typed)) return [];
  const found = [...new Set(names)]
    .map((name) => ({ name, words: wordsOf(name) }))
    .map(({ name, words }) => ({ name, off: phraseMistakes(typed, words), length: words.join(' ').length }))
    .filter(({ off }) => off <= allowed(typed));
  const best = Math.min(...found.map(({ off }) => off));
  return found.filter(({ off }) => off === best)
    .sort((a, b) => a.length - b.length)
    .slice(0, count)
    .map(({ name }) => name);
}
