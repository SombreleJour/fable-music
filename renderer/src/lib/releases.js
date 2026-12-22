// "NEW" page: merge the views of every favorite artist into recent and upcoming releases.

export function releaseKind(album) {
  const a = album.attributes || {};
  if (a.isSingle) return 'single';
  if (/\s-\sEP$/i.test(a.name || '')) return 'ep';
  return 'album';
}

// The user's own day: in UTC, a release of the day would still be "upcoming" just after midnight in France.
const isoDay = (ms) => {
  const d = new Date(ms);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

// artistViews: [{ artist: {id, name}, albums: [album, ...] }] (albums from every view, duplicates allowed)
export function mergeReleases(artistViews, { now = Date.now(), days = 30 } = {}) {
  const today = isoDay(now);
  const since = isoDay(now - days * 86_400_000);
  const seen = new Map();
  for (const { artist, albums } of artistViews) {
    for (const al of albums) {
      if (!al?.id || seen.has(al.id)) continue;
      const date = al.attributes?.releaseDate;
      if (!date) continue;
      const upcoming = date > today || al.attributes?.isPrerelease === true;
      if (!upcoming && date < since) continue;
      seen.set(al.id, { ...al, kind: releaseKind(al), artist, upcoming });
    }
  }
  const all = [...seen.values()];
  const byDateDesc = (a, b) => b.attributes.releaseDate.localeCompare(a.attributes.releaseDate);
  const byDateAsc = (a, b) => a.attributes.releaseDate.localeCompare(b.attributes.releaseDate);
  return {
    recent: all.filter((r) => !r.upcoming).sort(byDateDesc),
    upcoming: all.filter((r) => r.upcoming).sort(byDateAsc),
  };
}

export function filterKind(releases, tab) {
  if (tab === 'albums') return releases.filter((r) => r.kind === 'album');
  if (tab === 'singles') return releases.filter((r) => r.kind !== 'album');
  return releases;
}
