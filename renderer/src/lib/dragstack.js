// Drag image for several tracks: up to 4 stacked covers and the number of tracks.
// covers: the <img> elements already on screen (null when a row has none), the grabbed one first.
export function dragStack(covers, count) {
  const box = document.createElement('div');
  box.className = 'drag-stack';
  covers.slice(0, 4).forEach((img, i) => {
    const el = img ? img.cloneNode() : document.createElement('span');
    if (img) { el.loading = 'eager'; el.decoding = 'sync'; } else el.textContent = '♪';
    el.style.cssText = `left:${i * 12}px; top:${i * 8}px; z-index:${4 - i}`;
    box.append(el);
  });
  const badge = document.createElement('b');
  badge.textContent = count;
  box.append(badge);
  document.body.append(box);
  setTimeout(() => box.remove()); // the browser takes its picture during dragstart
  return box;
}
