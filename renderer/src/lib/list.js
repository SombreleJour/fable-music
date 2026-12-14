// Fisher–Yates: every order equally likely. `random` is injectable for tests.
export function shuffled(list, random = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Context menus: drop empty entries and separators at the edges or doubled.
export function cleanMenu(items) {
  const out = [];
  for (const it of items) {
    if (!it) continue;
    if (it.separator && (!out.length || out.at(-1).separator)) continue;
    out.push(it);
  }
  while (out.at(-1)?.separator) out.pop();
  return out;
}

// Moves the items at `indexes` (keeping their order) so they land before position `to` of the original list.
export function moveIndexes(list, indexes, to) {
  const sel = new Set(indexes);
  const moving = list.filter((_, i) => sel.has(i));
  const rest = list.filter((_, i) => !sel.has(i));
  const before = list.slice(0, Math.max(0, to)).filter((_, i) => !sel.has(i)).length;
  return [...rest.slice(0, before), ...moving, ...rest.slice(before)];
}
