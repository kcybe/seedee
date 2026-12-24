// A room colour for a searched disc, taken from its cover so it sits beside the hand-picked
// shelf colours. Covers with a strong colour keep it; grey covers get a soft warm neutral.
import { decode } from 'jpeg-js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const hex = (n) => n.toString(16).padStart(2, '0');
export const NEUTRAL = '#c9c6c0';

// A small JPEG in, a colour out. Pictures that aren't square count for the middle, which is what the case shows.
export function roomColor(jpg) {
  try {
    const { data, width, height } = decode(jpg, { useTArray: true, maxMemoryUsageInMB: 16 }), side = Math.min(width, height), x0 = (width - side) >> 1, y0 = (height - side) >> 1;
    // Average in a rough perceptual space, weighting pixels with some colour or contrast.
    let r = 0, g = 0, b = 0, wsum = 0;
    for (let y = y0; y < y0 + side; y++) for (let x = x0; x < x0 + side; x++) {
      const i = (y * width + x) * 4, R = data[i] / 255, G = data[i + 1] / 255, B = data[i + 2] / 255;
      const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
      const w = 0.35 + (mx - mn) * 2.2;
      r += R * R * w; g += G * G * w; b += B * B * w; wsum += w;
    }
    if (!wsum) return NEUTRAL;
    r = Math.sqrt(r / wsum); g = Math.sqrt(g / wsum); b = Math.sqrt(b / wsum);
    // RGB -> HSL
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l0 = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d > 0.001) {
      s = d / (1 - Math.abs(2 * l0 - 1));
      if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0));
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    // Lift flat/dark covers into the range the studio backdrop handles well.
    s = clamp(s < 0.08 ? 0.06 : 0.28 + s * 0.55, 0.06, 0.62);
    const l = clamp(0.48 + (l0 - 0.45) * 0.5, 0.4, 0.72);
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    let R = 0, G = 0, B = 0;
    if (h < 60) [R, G, B] = [c, x, 0]; else if (h < 120) [R, G, B] = [x, c, 0];
    else if (h < 180) [R, G, B] = [0, c, x]; else if (h < 240) [R, G, B] = [0, x, c];
    else if (h < 300) [R, G, B] = [x, 0, c]; else [R, G, B] = [c, 0, x];
    return `#${hex(Math.round((R + m) * 255))}${hex(Math.round((G + m) * 255))}${hex(Math.round((B + m) * 255))}`;
  } catch { return NEUTRAL; }
}
