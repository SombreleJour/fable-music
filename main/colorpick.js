import { execFile } from 'node:child_process';

// Chromium's own eyedropper has to read the screen itself, which Wayland does not allow.
// The desktop portal does it for us. Its answer is a D-Bus signal sent only to the caller,
// so one process has to both ask and listen: gjs, which comes with GNOME.
const SCRIPT = `
const { Gio, GLib } = imports.gi;
const bus = Gio.DBus.session;
const loop = GLib.MainLoop.new(null, false);
const NAME = 'org.freedesktop.portal.Desktop';
const token = 'pick' + GLib.random_int();
const sender = bus.get_unique_name().slice(1).replace(/\\./g, '_');
let failure = null;
bus.signal_subscribe(NAME, 'org.freedesktop.portal.Request', 'Response',
  '/org/freedesktop/portal/desktop/request/' + sender + '/' + token, null, Gio.DBusSignalFlags.NONE,
  (_bus, _from, _path, _iface, _signal, params) => {
    const [status, results] = params.recursiveUnpack();
    print(JSON.stringify({ status, color: results.color }));
    loop.quit();
  });
bus.call(NAME, '/org/freedesktop/portal/desktop', 'org.freedesktop.portal.Screenshot', 'PickColor',
  new GLib.Variant('(sa{sv})', ['', { handle_token: new GLib.Variant('s', token) }]),
  null, Gio.DBusCallFlags.NONE, -1, null, (_bus, res) => {
    try { bus.call_finish(res); } catch (e) { failure = e; loop.quit(); }
  });
loop.run();
if (failure) throw failure;
`;

let child = null;
process.once('exit', () => child?.kill());

const runGjs = () => new Promise((resolve, reject) => {
  child = execFile('gjs', ['-c', SCRIPT], (error, stdout) => {
    child = null;
    if (error) reject(error);
    else resolve(stdout);
  });
});

// '#rrggbb' from the portal's answer, null when the user cancelled.
export function parseAnswer(text) {
  const { status, color } = JSON.parse(text);
  if (status === 1) return null;
  const valid = status === 0 && Array.isArray(color) && color.length === 3
    && color.every((x) => typeof x === 'number' && x >= 0 && x <= 1);
  if (!valid) throw new Error('réponse inattendue du système');
  return `#${color.map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`;
}

let pending = null;

// One eyedropper at a time: a second call waits for the first one's color.
// { color } (null = cancelled) or { unavailable: true }.
export function pickColor(run = runGjs) {
  pending ??= (async () => {
    try {
      return { color: parseAnswer(await run()) };
    } catch (e) {
      console.warn('[pipette]', e.message);
      return { unavailable: true };
    } finally {
      pending = null;
    }
  })();
  return pending;
}
