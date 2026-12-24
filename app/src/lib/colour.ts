// Colours as numbers, for deciding what can be read on what.
type RGB = [number, number, number];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;
const toHex = (c: number[]) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), curved = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

// WCAG luminance; dark ink wins once its contrast beats white's.
export const lum = (hex: string) => { const [r, g, b] = rgb(hex).map(linear) as RGB; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const inkFor = (hex: string) => ((lum(hex) + 0.05) / 0.062 > 1.05 / (lum(hex) + 0.05) ? '#1d1d1f' : '#ffffff');

/** `share` of one colour on another, as color-mix() does it. */
export const mix = (a: string, b: string, share: number) => { const under = rgb(b); return toHex(rgb(a).map((v, i) => v * share + under[i]! * (1 - share))); };

// OKLCH: how light, how colourful and which hue, the way eyes see it (after Björn Ottosson).
export function lch(hex: string): RGB {
  const [r, g, b] = rgb(hex).map(linear) as RGB;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(x, y), Math.atan2(y, x)];
}
// And back. What a screen can't show loses colour until it can.
export function hexOf([L, c, h]: RGB): string {
  for (;; c = c < 0.004 ? 0 : c * 0.94) {
    const x = c * Math.cos(h), y = c * Math.sin(h), l = (L + 0.3963377774 * x + 0.2158037573 * y) ** 3, m = (L - 0.1055613458 * x - 0.0638541728 * y) ** 3, s = (L - 0.0894841775 * x - 1.291485548 * y) ** 3;
    const out = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(curved);
    if (!c || out.every((v) => v > -0.002 && v < 1.002)) return toHex(out);
  }
}
