// How the cases, the disc and the player's lid move. There are a few places, and tracks between them: a track says
// where something is at some moments, and it passes through those without stopping. Nothing may go through anything
// else on the way. test/motion.test.js holds every solid against every other, so run it after changing a number here.
import { H, SLOT, T } from './case.js';
import { DISC_Y } from './player.js';

const { abs, sign, min, max, sin, cos, PI } = Math;
const mix = (a, b, k) => a + (b - a) * k, part = (v, from, to) => min(1, max(0, (v - from) / (to - from)));
export const smooth = (t) => t * t * (3 - 2 * t);
const curve = (t, m0, m1) => smooth(t) + t * (1 - t) * (m0 * (1 - t) - m1 * t); // from 0 to 1, as steep as that where it begins and ends
// The way a hand moves something: it gathers speed gently and loses it just as gently.
export const hand = (t) => t * t * t * (10 + t * (6 * t - 15));
const spent = (s) => s * (1 + s * s * (-6 + s * (8 - 3 * s))); // how far something still goes that comes to rest
// The same for what is already moving: `v` is how far that would bring it in the same time. It swings round instead of stopping dead, and what is nearly there arrives sooner instead of going too far.
export function swing(from, to, v, t) {
  const soon = v * (to - from) > 0 ? min(1, 2.5 * (to - from) / v) : 1, s = min(1, t / soon);
  return mix(from, to, hand(s)) + v * soon * spent(s);
}
// For the camera, which has an ease of its own: what it has left is spent early on the way, so that it hardly goes on to where it isn't wanted any more.
const EARLY = 0.35;
export const carry = (v, t) => v * EARLY * spent(min(1, t / EARLY));

// For a whole sequence, whose moves have a pace of their own: it only sets off and arrives gently.
export const steady = (t) => (t > 0.5 ? 1 - steady(1 - t) : t < 0.2 ? 3.125 * t * t : 1.25 * t - 0.125);

// Goes through [time, ...numbers], at rest where it begins and ends. It never goes beyond the places it is told, and stays where one comes twice.
export function track(...keys) {
  const last = keys.length - 1, slopes = keys.map(([at, ...here], i) => here.map((v, j) => {
    if (!i || i === last) return 0;
    const [a, , b] = keys.slice(i - 1), p = at - a[0], q = b[0] - at, before = (v - a[j + 1]) / p, after = (b[j + 1] - v) / q;
    return before * after <= 0 ? 0 : (3 * (p + q)) / ((2 * q + p) / before + (q + 2 * p) / after);
  }));
  return (t) => {
    let i = 0; while (i < last - 1 && t >= keys[i + 1][0]) i++;
    const [a, ...from] = keys[i], [b, ...to] = keys[i + 1], s = part(t, a, b), steep = (b - a) * s * (1 - s);
    return from.map((v, j) => mix(v, to[j], smooth(s)) + steep * (slopes[i][j] * (1 - s) - slopes[i + 1][j] * s));
  };
}

// ---------- the shelf ----------
// How a case stands that is `d` discs away from the front. On its way there it turns early, so that it doesn't touch the one that makes way.
const TURNED = 1.13;
export function row(d, out) {
  const s = sign(d), t = min(abs(d), 1), more = abs(d) - t;
  out.x = s * (1.06 * curve(t, 1.7, 0.47) + 0.5 * more);
  out.y = H / 2 + 0.003;
  out.z = -1.95 - 0.7 * curve(t, 0, 0.07) - 0.05 * more;
  out.ry = -s * TURNED * curve(t, 1.7, 0);
  return out;
}

// ---------- places: x, y, z, how far it leans, how far it is turned ----------
const LEAN = -0.05, BACK = -0.09;
const FRONT = [0, 1.2, 0.75, LEAN, 0], OPEN = [0.62, 1.2, 0.75, LEAN, 0]; // before the player; open it needs room for its cover
const ASIDE = [1.62, 1.02, -0.55, 0, -0.3];
export const REST = [0.36, H / 2 * cos(BACK) + T / 2 * sin(-BACK) + 0.002, -1.18, BACK, -0.2]; // behind the player, standing on its lower edge

// `k` of the way from its place on the shelf to `to`. A case is picked up and comes out between its neighbours the way it stands, and turns and travels once it has the room.
export function travel(r, d, to, k, out) {
  const t = min(abs(d), 1), free = part(k, 0, 0.52), up = part(k, 0, 0.45), go = part(k, 0.5 * t, 1) ** (1 + t), turn = smooth(part(k, 0.32 * t, mix(1, 0.69, t)));
  const ahead = 1.38 * curve(t, 1, 0) * free * (2 - free), along = PI / 2 - TURNED;
  out[0] = mix(r.x + sign(d) * sin(along * t) * ahead, to[0], go);
  out[1] = mix(r.y, to[1], up * (2 - up)) + 0.3 * k * (1 - k);
  out[2] = mix(r.z + cos(along * t) * ahead, to[2], go);
  out[3] = to[3] * turn; out[4] = mix(r.ry, to[4], turn);
  return out;
}

// ---------- unpacking: from the shut case in front, to the disc on the spindle and the case behind the player ----------
export const LIFTED = 1.15, SEATED = 4.25, UNPACKED = 4.6;
export const casing = track([0, ...FRONT], [1.05, ...OPEN], [1.25, ...OPEN], [2.25, ...ASIDE], [3.2, 1.25, 0.86, -1.12, -0.04, -0.28], [UNPACKED, ...REST]);
export const cover = track([0.05, 0], [1.15, 1], [1.5, 1], [2.4, 0]);
// Where the disc is, and how much of its flip it has made. It is lifted off the hub, shows its mirror side in front while the case slips away behind it, and comes down straight above the spindle.
const slot = (off) => [OPEN[0] + SLOT[0], OPEN[1] - (SLOT[1] + off) * sin(LEAN), OPEN[2] + (SLOT[1] + off) * cos(LEAN)];
export const flight = track([LIFTED, ...slot(0), 0], [1.4, ...slot(0.17), 0], [2.05, -0.05, 1.36, 1.7, 0.66], [2.95, 0, 1.3, 0.45, 0.95], [3.45, 0, 0.8, 0, 1], [SEATED, 0, DISC_Y, 0, 1]);
/** The same for a player in which it lies elsewhere. The way is another one by so much once the disc is above the spindle, so that it is put down, and heard, at the same moment. */
export const landing = (t, disc) => { const at = flight(t); at[1] += (disc - DISC_Y) * smooth(part(t, 2.95, 3.45)); return at; };
// How it is turned then. The long way round is for those who like to see things move.
export const flip = (much, calm) => mix(LEAN, calm ? -PI / 2 : PI * 1.5, much);

// ---------- when things touch and part ----------
// Everything comes to rest so gently that it is there a moment before it stops, and sets off as gently: it has parted, or doesn't touch yet, once there is a millimetre between.
const APART = 0.01, WIDE = 4.06, GLASS = 2.53; // how far the edge of a case's cover and that of the player's lid go
const moment = (is, t = 0) => { while (t < 9 && !is(t)) t += 0.001; return t; }; // no sequence is as long as that
/** How much of its time the lid takes to come off the player. It lies on it again that long before it is shut. */
export const FREED = moment((t) => hand(t) * GLASS > APART);
/** While a disc is unpacked: the sound of each moment, and that of the same moment on the way back. */
export const TOUCHES = [
  ['open', 'close', moment((t) => cover(t)[0] * WIDE > APART)], // the case
  ['lift', 'seat', moment((t) => abs(flight(t)[2] - flight(LIFTED)[2]) > APART, LIFTED)], // the disc, and the hub in the case
  ['close', 'open', moment((t) => cover(t)[0] * WIDE < APART, 1.5)],
  ['seat', 'lift', moment((t) => flight(t)[1] - DISC_Y < APART, LIFTED)], // and the spindle
];
/** When a sequence that goes `steady` has done this much of its way. */
export const reaches = (much) => moment((t) => steady(t) >= much);
