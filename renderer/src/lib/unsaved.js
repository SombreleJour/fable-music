// Pages with changes Apple has not confirmed yet: asked before the window closes or reloads.
const pages = new Set();

// page: { pending(): boolean, saveSoon(): starts the automatic save, leave(): Promise, saves or drops the changes }
export function watchUnsaved(page) {
  pages.add(page);
  return () => pages.delete(page);
}
export const hasUnsaved = () => [...pages].some((p) => p.pending());
export const saveSoon = () => { for (const p of [...pages]) if (p.pending()) p.saveSoon(); };
export const settleUnsaved = () => Promise.all([...pages].filter((p) => p.pending()).map((p) => p.leave()));
