// Application log: ~/.config/fable-music/logs/app.log (main process + interface console), read by Settings → Diagnostics.
import fs from 'node:fs';
import path from 'node:path';

const MAX_BYTES = 1_000_000;
const text = (a) => (a instanceof Error ? a.stack : typeof a === 'string' ? a : JSON.stringify(a));

export function createLog(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try { if (fs.statSync(file).size > MAX_BYTES) fs.renameSync(file, `${file}.1`); } catch { /* first run */ }
  const write = (level, args) =>
    fs.appendFile(file, `${new Date().toISOString()} [${level}] ${args.map(text).join(' ')}\n`, () => {});
  for (const level of ['log', 'warn', 'error']) {
    const original = console[level];
    console[level] = (...args) => { original(...args); write(level, args); };
  }
  return { write };
}
