// Apple never announces a change made elsewhere: re-read when the window comes back, and on a timer while visible.
// run(full): full is true on return to the window, false on the timer (a cheap check is enough).
export function autoRefresh(run, { everyMs = 60_000, minGapMs = 5_000 } = {}) {
  let last = Date.now();
  const read = (full) => {
    if (document.visibilityState !== 'visible') return;
    last = Date.now();
    run(full);
  };
  const back = () => { if (Date.now() - last > minGapMs) read(true); };
  const timer = setInterval(() => read(false), everyMs);
  window.addEventListener('focus', back);
  document.addEventListener('visibilitychange', back);
  return () => {
    clearInterval(timer);
    window.removeEventListener('focus', back);
    document.removeEventListener('visibilitychange', back);
  };
}
