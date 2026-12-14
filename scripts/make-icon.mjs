// Draws build/icon.png (512×512) from the same shapes as build/icon.svg, with no image tool installed:
// shapes are tested per sub-pixel (4×4 supersampling), then written as a PNG with node:zlib.
import fs from 'node:fs';
import zlib from 'node:zlib';

const SIZE = 512, SS = 4;
const TOP = [0x14, 0x61, 0x4a], BOTTOM = [0x0b, 0x3d, 0x2e], NOTE = [0xf2, 0xfb, 0xf6];

const inRoundRect = (x, y, x0, y0, x1, y1, r) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};
const inEllipse = (x, y, cx, cy, rx, ry, deg) => {
  const a = (deg * Math.PI) / 180, dx = x - cx, dy = y - cy;
  const u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a);
  return (u / rx) ** 2 + (v / ry) ** 2 <= 1;
};
const inPolygon = (x, y, pts) => pts.every(([ax, ay], i) => {
  const [bx, by] = pts[(i + 1) % pts.length];
  return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0;
});
// Two beamed eighth notes (same geometry as icon.svg).
const inNote = (x, y) =>
  inEllipse(x, y, 196, 372, 60, 42, -22) || inEllipse(x, y, 356, 332, 60, 42, -22) ||
  inPolygon(x, y, [[234, 156], [256, 156], [256, 372], [234, 372]]) ||
  inPolygon(x, y, [[394, 112], [416, 112], [416, 332], [394, 332]]) ||
  inPolygon(x, y, [[234, 156], [416, 112], [416, 168], [234, 212]]);

const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);
for (let py = 0; py < SIZE; py++) {
  raw[py * (SIZE * 4 + 1)] = 0; // PNG filter: none
  for (let px = 0; px < SIZE; px++) {
    let bg = 0, note = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const x = px + (sx + 0.5) / SS, y = py + (sy + 0.5) / SS;
      if (inRoundRect(x, y, 16, 16, 496, 496, 110)) { bg++; if (inNote(x, y)) note++; }
    }
    const t = (px + py) / (2 * SIZE), n = note / bg || 0;
    const o = py * (SIZE * 4 + 1) + 1 + px * 4;
    for (let c = 0; c < 3; c++) raw[o + c] = Math.round((TOP[c] * (1 - t) + BOTTOM[c] * t) * (1 - n) + NOTE[c] * n);
    raw[o + 3] = Math.round((bg / (SS * SS)) * 255);
  }
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0); ihdr.writeUInt32BE(SIZE, 4); ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
fs.writeFileSync(new URL('../build/icon.png', import.meta.url), Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
]));
console.log('build/icon.png écrit');
