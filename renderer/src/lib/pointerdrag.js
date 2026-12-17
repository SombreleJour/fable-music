// Drag and drop handled by the page itself. The system's own version can cancel a drop after a long drag through a
// scrolled list, and blocks the mouse wheel meanwhile.
const START_PX = 6; // below this, it is a click
const EDGE_PX = 40;
const SCROLL_PX = 14; // per frame, at the very edge

// Call on pointerdown. scroller: the list to scroll when the pointer nears its top or bottom edge.
// onmove(id): id of the element under the pointer marked data-drop, or null. onend(id): the same on release, null if cancelled.
export function pointerDrag(e, { label, scroller, onstart, onmove, onend }) {
  if (e.button !== 0) return;
  const from = { x: e.clientX, y: e.clientY };
  let at = from;
  let ghost = null;
  let frame = 0;

  const target = () => document.elementFromPoint(at.x, at.y)?.closest('[data-drop]')?.dataset.drop ?? null;
  function tick() {
    const r = scroller.getBoundingClientRect();
    if (at.x >= r.left && at.x <= r.right) {
      const up = Math.min(1, (r.top + EDGE_PX - at.y) / EDGE_PX);
      const down = Math.min(1, (at.y - r.bottom + EDGE_PX) / EDGE_PX);
      if (up > 0) scroller.scrollTop -= Math.ceil(up * SCROLL_PX);
      else if (down > 0) scroller.scrollTop += Math.ceil(down * SCROLL_PX);
    }
    onmove(target()); // the list may have moved under a still pointer
    frame = requestAnimationFrame(tick);
  }
  function move(ev) {
    at = { x: ev.clientX, y: ev.clientY };
    if (!ghost) {
      if (Math.hypot(at.x - from.x, at.y - from.y) < START_PX) return;
      ghost = document.createElement('div');
      ghost.className = 'drag-label';
      ghost.textContent = label;
      document.body.append(ghost);
      document.body.classList.add('dragging');
      onstart();
      tick();
    }
    ghost.style.transform = `translate(${at.x + 12}px, ${at.y + 10}px)`;
  }
  function finish(dropped) {
    for (const [type, fn] of listeners) window.removeEventListener(type, fn, true);
    if (!ghost) return;
    cancelAnimationFrame(frame);
    ghost.remove();
    document.body.classList.remove('dragging');
    // The release also counts as a click on what is under the pointer: swallow it.
    const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, true));
    onend(dropped ? target() : null);
  }
  const listeners = [
    ['pointermove', move],
    ['pointerup', (ev) => { move(ev); finish(true); }],
    ['pointercancel', () => finish(false)],
    ['blur', (ev) => ev.target === window && finish(false)],
    ['keydown', (ev) => { if (ev.key === 'Escape' && ghost) { ev.stopPropagation(); finish(false); } }],
  ];
  for (const [type, fn] of listeners) window.addEventListener(type, fn, true);
}
