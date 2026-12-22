// Keyboard focus inside a menu or a dialog.
const FOCUSABLE = 'button, input, textarea, select, a[href]';
const items = (box) => [...box.querySelectorAll(FOCUSABLE)].filter((el) => !el.disabled);

// Moves the focus by `step` among the controls of `box`, looping at both ends.
export function stepFocus(box, step) {
  const list = items(box);
  if (!list.length) return;
  const at = list.indexOf(document.activeElement);
  const next = at < 0 ? (step > 0 ? 0 : list.length - 1) : (at + step + list.length) % list.length;
  list[next].focus();
}

// Tab stays inside `box`.
export function trapTab(e, box) {
  if (e.key !== 'Tab') return;
  const list = items(box);
  const edge = e.shiftKey ? list[0] : list.at(-1);
  if (box.contains(document.activeElement) && document.activeElement !== edge && document.activeElement !== box) return;
  e.preventDefault();
  (e.shiftKey ? list.at(-1) : list[0])?.focus();
}

// Gives the focus back, unless it has already moved on to something else.
export function returnFocus(origin, box) {
  const now = document.activeElement;
  if (now && now !== document.body && !box?.contains(now)) return;
  if (origin?.isConnected) origin.focus({ preventScroll: true });
}
