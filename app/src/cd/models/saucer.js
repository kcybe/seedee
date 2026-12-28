// It came down in 1970: two glossy shells with a dark band between them, on a trumpet foot, and a smoked bubble over the disc.
import * as THREE from 'three';

const circle = (r, flat = r) => Object.assign((few) => Array.from({ length: few ? 36 : 120 }, (_, i) => { const a = (i / (few ? 36 : 120)) * Math.PI * 2; return [r * Math.cos(a), Math.min(flat, r * Math.sin(a))]; }), { r, round: r });
const curve = (n, f) => Array.from({ length: n + 1 }, (_, i) => f((i / n) * Math.PI / 2));

export default function saucer(k) {
  const r = 0.838, low = 0.2, high = 0.31, top = 0.4, flat = 0.808, hole = 0.652, side = r - 0.004;
  // The band is round, but flat where the display is. The body is only what stands in it, and small enough for the works of a clear one not to look out.
  k.body(circle(0.72), { low, top: high, well: 0, made: 'black' }); k.plate(circle(side, flat), 'black', { low, top: high });
  Object.assign(k, { top, hole, sill: 0 }); k.well({ deep: 0.087 }); k.disc = top - 0.05; k.top = high; k.hub({ r: 0.2, deep: 0.034 });

  const shell = { shadow: true, mirrored: true };
  k.turned([[side - 0.05, high - 0.004], [side, high - 0.004], [r, high], ...curve(12, (a) => [side - (r - 0.71) * (1 - Math.cos(a)), high + 0.004 + (top - high - 0.004) * Math.sin(a)]), [hole + 0.012, top], [hole + 0.003, top - 0.003], [hole, top - 0.012]], 'body', shell);
  k.turned([[0.1, 0.112], ...curve(12, (a) => [side - (r - 0.24) * (1 - Math.sin(a)), low - 0.004 - (low - 0.116) * Math.cos(a)]), [r, low], [side, low + 0.004]], 'body', shell);
  k.turned([[side, low + 0.004], [flat - 0.03, low + 0.0045]], 'black'); // the ledge under the display
  k.seam = { inside: 0.72 - side - 0.0032, low: low + 0.005, top: low + 0.013 }; // its light goes around the band
  k.turned([[0.5, 0.001], [0.518, 0.003], [0.52, 0.008], [0.514, 0.012], ...curve(12, (a) => [0.505 - 0.375 * Math.sin(a), 0.013 + 0.105 * (1 - Math.cos(a)) ** 1.2])], 'chrome', shell);

  const b = 0.66, bulge = 0.165, ball = (b * b + bulge * bulge) / (2 * bulge), from = Math.asin(b / ball), on = k.lid, at = [0, 0, b], smoke = k.clear({ color: 0x3b2a22, body: 0.26, edge: 0.5, env: 0.3 });
  smoke.side = THREE.DoubleSide; // open, it is seen from inside
  k.hinge({ at: [0, top + 0.004, -b], by: -1.6 });
  k.turned(Array.from({ length: 17 }, (_, i) => { const a = from * (1 - i / 16); return [ball * Math.sin(a), 0.012 + ball * (Math.cos(a) - Math.cos(from))]; }), smoke, { on, at, order: 5 });
  k.turned([[b - 0.012, 0], [b + 0.006, 0], [b + 0.008, 0.003], [b + 0.008, 0.012], [b + 0.004, 0.016], [b - 0.008, 0.016], [b - 0.012, 0.012], [b - 0.012, 0]], 'chrome', { on, at });

  const middle = (low + high) / 2 + 0.002;
  k.display({ at: [0, middle, flat + 0.0015], width: 0.46, glass: true });
  for (const [name, turn, size = 0.95] of [['prev', 0.367], ['play', 0.497, 1.15], ['next', 0.628], ['eject', -0.367], ['shuffle', -0.497], ['repeat', -0.628]]) k.key(name, { at: [Math.sin(turn) * side, middle, Math.cos(turn) * side], out: [Math.sin(turn), 0, Math.cos(turn)], size, ring: 'chrome' });
}
