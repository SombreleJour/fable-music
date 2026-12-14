// File-manager style selection: click, Ctrl+click (toggle), Shift+click (range from the anchor).

export function clickSelect(state, keys, key, { ctrl = false, shift = false } = {}) {
  const { selected, anchor } = state;
  if (shift && anchor != null && keys.includes(anchor)) {
    const [a, b] = [keys.indexOf(anchor), keys.indexOf(key)].sort((x, y) => x - y);
    const range = keys.slice(a, b + 1);
    const next = ctrl ? new Set([...selected, ...range]) : new Set(range);
    return { selected: next, anchor };
  }
  if (ctrl) {
    const next = new Set(selected);
    next.has(key) ? next.delete(key) : next.add(key);
    return { selected: next, anchor: key };
  }
  return { selected: new Set([key]), anchor: key };
}

export const selectAll = (keys) => ({ selected: new Set(keys), anchor: keys[0] ?? null });
export const clearSelection = () => ({ selected: new Set(), anchor: null });

// Keep only keys that still exist (after a removal, an undo or a reload).
export function pruneSelection(state, keys) {
  const set = new Set(keys);
  return {
    selected: new Set([...state.selected].filter((k) => set.has(k))),
    anchor: set.has(state.anchor) ? state.anchor : null,
  };
}
