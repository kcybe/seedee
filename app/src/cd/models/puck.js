// The round one, as flat as it gets: two shells like a lens, with a ring of light where they meet, and in front a dark crescent with everything on it.
import * as THREE from 'three';
import { round } from './kit.js';
import { lamp } from '../materials.js';
import { block, circle, ease, patch, skin } from './skin.js';

const R = 0.836, SEAM = 0.1, TOP = 0.23, N = 2.6, IN = 0.5, HIGH = 0.135, turn = (a) => (a * Math.PI) / 180;
const over = (r) => SEAM + HIGH * (1 - Math.min(1, Math.max(0, (r - IN) / (R - IN))) ** N) ** (1 / N); // the upper shell
// where the lid ends: all the way out, but for the crescent, whose inner side is a bigger circle from further back. `a` is counted from the front.
const C = 0.35, reach = (a) => { const c = Math.cos(a), far = -C * c + Math.sqrt(C * C * c * c + (0.668 + C) ** 2 - C * C); return Math.min(R, far) - 0.008 * Math.log(1 + Math.exp(-Math.abs(far - R) / 0.008)); };
// the crescent slopes to all sides, but where the display is it is flat
const SLOPE = 0.6, flat = (x, z) => { const r = Math.hypot(x, z), t = ease(0.255, 0.4, Math.abs(x)); return 0.226 - SLOPE * ((z * (1 - t) + r * t) - 0.672); };

export default function puck(k) {
  Object.assign(k, { outline: circle(0.73), low: 0.045, top: TOP, hole: 0.645, sill: 0.026 }); k.disc = 0.172; k.seam = { inside: 0.2, low: 0.002, top: 0.04 };
  const ring = (few) => Array.from({ length: few ? 72 : 180 }, (_, i) => (i / (few ? 72 : 180)) * 2 * Math.PI), at = (a, r, y) => [Math.sin(-a) * r, y, Math.cos(a) * r];
  const turnedOf = (few, prof) => skin(prof.map(([r, y]) => ring(few).map((a) => at(a, typeof r === 'function' ? r(a) : r, typeof y === 'function' ? y(a) : y))));
  // the lower shell, up to the hole for the disc
  const under = Array.from({ length: 10 }, (_, i) => { const t = (i / 9) * Math.PI / 2; return [0.5 + (R - 0.5) * Math.sin(t), 0.03 + (SEAM - 0.036) * (1 - Math.cos(t))]; });
  k.player.body = k.add((few) => turnedOf(few, [[0.01, 0.03], ...under, [R - 0.003, SEAM - 0.002], [R - 0.012, SEAM], [0.8, SEAM], [0.72, 0.185], [0.69, TOP - 0.027], [0.655, TOP - 0.026], [0.645, TOP - 0.033]]), 'body', { shadow: true, mirrored: true });
  // what of the upper one stays: a rim around the crescent
  const inner = (a) => Math.min(reach(a), 0.812), low = (a) => { const [x, , z] = at(a, 0.812, 0); return Math.min(flat(x, z), over(0.812) - 0.012); }, chin = (a) => { const [x, , z] = at(a, inner(a) - 0.006, 0); return Math.min(flat(x, z), over(0.812) - 0.012); };
  k.add((few) => turnedOf(few, [[R - 0.012, SEAM + 0.006], [R - 0.002, SEAM + 0.008], [R, SEAM + 0.014], [R - 0.001, (a) => SEAM + 0.014 + (low(a) - SEAM - 0.014) * 0.45], [R - 0.007, (a) => SEAM + 0.014 + (low(a) - SEAM - 0.014) * 0.8], [R - 0.016, (a) => low(a) + 0.001], [(a) => inner(a) - 0.006, chin], [(a) => inner(a) - 0.02, (a) => chin(a) - 0.05]].map(([r, y], i) => (i < 6 ? [(a) => Math.min(r, reach(a) - 0.004), y] : [r, y]))), 'body', { shadow: true });
  let tip = 0; while (reach(tip) + 0.014 < 0.812) tip += 0.002;
  const PHI = tip, dark = k.keep(new THREE.MeshPhysicalMaterial({ color: 0x15171b, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.25 }));
  k.dress = ({ finish }) => dark.color.set(finish === 'black' || finish === 'piano' ? 0x3a3d43 : 0x15171b); // dark keys want something lighter around them
  k.add((few) => patch(few ? 24 : 90, few ? 2 : 8, (u, v) => { const a = (u * 2 - 1) * PHI, r = 0.812 + (Math.min(reach(a) + 0.012, 0.812) - 0.812) * v, [x, , z] = at(-a, r, 0); return [x, flat(x, z) + 0.0015, z]; }), dark);
  // the ring between the shells is of coloured plastic, and glows in the colour of the light under other players; where that is white, in one of its own
  const ice = new THREE.Color(0x4fb4ff), glow = k.keep(new THREE.MeshStandardMaterial({ roughness: 0.25 }));
  k.add((few) => turnedOf(few, [[R - 0.03, SEAM - 0.004], [R - 0.005, SEAM - 0.001], [R - 0.005, SEAM + 0.007], [R - 0.03, SEAM + 0.008]]), glow, { smooth: true });
  let was; k.tick = (dt, { light }) => { const { seam } = k.player.look; if (seam === 'lamp') glow.color.copy(lamp.value).convertSRGBToLinear(); else if (seam) glow.color.set(seam); else glow.color.copy(ice); glow.emissive.copy(glow.color); glow.emissiveIntensity = light; glow.color.multiplyScalar(0.5); const now = glow.color.getHex(), other = now !== was; was = now; return other; };
  k.well({ deep: 0.098 }); k.hub();

  // the lid is all the rest of the shell
  const HINGE = [0, SEAM + 0.03, -0.77]; k.hinge({ at: HINGE, by: -1.6 }); const lid = { on: k.lid, at: HINGE.map((v) => -v) };
  const steps = (few) => Array.from({ length: few ? 5 : 16 }, (_, i) => i / (few ? 4 : 15)), rim = 0.612;
  const place = (a, t) => { const far = Math.min(1, (reach(a) - IN) / (R - IN)), end = Math.asin(far ** (N / 2)), from = Math.asin(((rim - IN) / (R - IN)) ** (N / 2)), s = from + (end - from) * t; return [IN + (R - IN) * Math.sin(s) ** (2 / N), SEAM + 0.01 + (HIGH - 0.01) * Math.max(0, Math.cos(s)) ** (2 / N)]; };
  const foot = (a) => { const [x, , z] = at(a, reach(a), 0); return reach(a) >= R ? SEAM + 0.01 : Math.max(SEAM + 0.01, Math.min(flat(x, z), over(reach(a)) - 0.012) - 0.004); };
  k.add((few) => turnedOf(few, [...steps(few).map((t) => [(a) => place(a, t)[0], (a) => place(a, t)[1]]), [(a) => reach(a), foot], [(a) => reach(a) - 0.012, foot]].reverse().concat([[rim - 0.004, over(rim) - 0.003], [rim - 0.004, TOP - 0.02]])), 'body', { ...lid, shadow: true });
  k.add((few) => turnedOf(few, [[(a) => reach(a) - 0.012, foot], [(a) => reach(a) - 0.025, (a) => Math.max(foot(a), over(reach(a) - 0.03) - 0.03)], [(a) => Math.min(reach(a) - 0.026, 0.75), TOP - 0.028], [0.64, TOP - 0.02], [rim - 0.004, TOP - 0.02]].reverse()), 'dark', lid);
  k.pane(round(rim - 0.004), { at: [0, over(rim) - HINGE[1] - 0.007, -HINGE[2]], low: -0.006, high: 0.004 });

  // the display, in its window, and the keys: what plays is at the left, which is nearer while a disc does. Their signs are upright and don't go around with the rim, or play would point up, as eject does
  const up = [0, 1, SLOPE], Z = 0.734;
  k.add(block(0.484, 0.092, 0.026, { low: -0.008, high: 0.0035, edge: 0.002 }), 'black', { at: [0, flat(0, Z), Z], out: up });
  k.display({ at: [0, flat(0, Z) + 0.0058, Z], out: up, width: 0.46, glass: true });
  [['prev', -43], ['play', -34.5], ['next', -26], ['eject', 26], ['shuffle', 34.5], ['repeat', 43]].forEach(([n, a]) => { const r = (reach(turn(a)) + 0.012 + 0.812) / 2, [x, , z] = at(-turn(a), r, 0), size = n === 'play' ? 1.12 : 0.9; k.key(n, { at: [x, flat(x, z) + 0.003, z], out: [x / r * SLOPE, 1, z / r * SLOPE], up: [0, 0, -1], size, high: 0.01, ring: false, over: 'dark' }); });
}
