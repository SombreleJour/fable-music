const MIN_CONTRAST = 4.5; // WCAG AA, normal text

const parse = (hex) => {
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || '')?.[1];
  if (!h) return null;
  return (h.length === 3 ? [...h].map((c) => c + c) : h.match(/../g)).map((c) => parseInt(c, 16));
};
const toHex = (rgb) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

// What the user typed, as '#rrggbb'; the '#' is optional, 'abc' means 'aabbcc'. null when it is not a color.
export function normalizeHex(text) {
  const rgb = parse(`#${String(text).trim().replace(/^#/, '')}`);
  return rgb && toHex(rgb);
}

// Hue 0-360, saturation and value 0-100: the axes of the color panel.
export function hexToHsv(hex) {
  const [r, g, b] = parse(hex).map((c) => c / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max ? (d / max) * 100 : 0, v: max * 100 };
}
export function hsvToHex({ h, s, v }) {
  const part = (n) => {
    const k = (n + h / 60) % 6;
    return (v / 100) * (1 - (s / 100) * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  };
  return toHex([part(5), part(3), part(1)]);
}
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export function contrast(a, b) {
  const [hi, lo] = [luminance(parse(a)), luminance(parse(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// The background to put under `text`: `color` itself when it is readable, else darkened step by step.
// null when a color is not plain hexadecimal, or when the text is dark: nothing to correct.
export function readableFill(color, text) {
  const rgb = parse(color);
  if (!rgb || !parse(text) || luminance(parse(text)) < 0.5) return null;
  for (let k = 1; k > 0; k -= 0.01) {
    const hex = `#${rgb.map((c) => Math.round(c * k).toString(16).padStart(2, '0')).join('')}`;
    if (contrast(hex, text) >= MIN_CONTRAST) return hex;
  }
  return null;
}
