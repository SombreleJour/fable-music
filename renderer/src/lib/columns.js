// Names of the track list columns, shared by the lists and Settings → Interface.
export const COLUMN_LABELS = {
  index: '#', artwork: 'Pochette', title: 'Titre', artist: 'Artiste', album: 'Album', duration: 'Durée',
  genreNames: 'Genre', releaseDate: 'Date de sortie', dateAdded: 'Ajouté le', trackNumber: 'N° de piste', composerName: 'Compositeur',
};
export const DEFAULT_WIDTH = {
  dateAdded: 100, index: 44, artwork: 48, title: '2fr', artist: '1.4fr', album: '1.4fr', duration: 64,
  genreNames: '1fr', releaseDate: 110, trackNumber: 60, composerName: '1fr',
};

export const hiddenColumns = (cols) => Object.keys(COLUMN_LABELS).filter((id) => !cols.some((c) => c.id === id));
export const showColumn = (cols, id) => [...cols, { id, width: DEFAULT_WIDTH[id] }];
export const hideColumn = (cols, id) => (id === 'title' ? cols : cols.filter((c) => c.id !== id));

// Puts column `id` just before or after column `target`.
export function moveColumn(cols, id, target, after = false) {
  const moved = cols.find((c) => c.id === id);
  if (!moved || id === target) return cols;
  const rest = cols.filter((c) => c.id !== id);
  const at = rest.findIndex((c) => c.id === target);
  return at < 0 ? cols : rest.toSpliced(at + (after ? 1 : 0), 0, moved);
}
