// What is solid in the room, and how much space there is between it. Runs in the page, for motion.test.js.
// Every solid knows how far away a point is (below zero: how far in from its edge the point is) and has points
// along its edges and across its faces. Two solids are as close as the closest of their points.
import * as THREE from 'three';
import { DISC_Y, HALF, TOP } from '/src/cd/player.js';
import { H, T, W } from '/src/cd/case.js';
import { inset, squircle } from '/src/cd/geo.js';

const { hypot, max, min, abs, ceil, PI, cos, sin } = Math, GAP = 0.012, BUNCH = 12;

// ---------- points along lines, in bunches that can be passed over together ----------
const line = (a, b) => { const n = max(1, ceil(hypot(...a.map((v, k) => b[k] - v)) / GAP)); return Array.from({ length: n + 1 }, (_, i) => a.map((v, k) => v + (b[k] - v) * i / n)); };
const ring = (r, z, cx = 0) => { const n = ceil(2 * PI * r / GAP); return Array.from({ length: n + 1 }, (_, i) => [cx + r * cos(2 * PI * i / n), r * sin(2 * PI * i / n), z]); };
const PARTS = [0, 0.25, 0.5, 0.75, 1], SPOKES = Array.from({ length: 12 }, (_, i) => [cos(PI * i / 6), sin(PI * i / 6)]);
const onBlock = ([x0, x1, y0, y1, z0, z1]) => [
  ...[z0, z1].flatMap((z) => PARTS.flatMap((k) => { const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k; return [line([x, y0, z], [x, y1, z]), line([x0, y, z], [x1, y, z])]; })),
  ...[x0, x1].flatMap((x) => [y0, y1].map((y) => line([x, y, z0], [x, y, z1])))];
const onDrum = ([r0, r1, z0, z1]) => [z0, z1].flatMap((z) => [ring(r1, z), ...(r0 > 0 ? [ring(r0, z)] : []), ...SPOKES.map(([c, s]) => line([max(r0, 0) * c, max(r0, 0) * s, z], [r1 * c, r1 * s, z]))]);
function solid(lines, far) {
  const cut = lines.flatMap((l) => Array.from({ length: ceil(l.length / BUNCH) }, (_, i) => l.slice(i * BUNCH, (i + 1) * BUNCH))), all = cut.flat(), apart = (p, q) => hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const mid = new THREE.Box3().setFromPoints(all.map((p) => new THREE.Vector3(...p))).getCenter(new THREE.Vector3());
  let to = 0;
  const bunches = cut.map((b) => { const m = b[b.length >> 1], from = to; to += b.length * 3; return { from, to, x: m[0], y: m[1], z: m[2], reach: max(...b.map((p) => apart(p, m))) }; });
  return { far, bunches, points: new Float32Array(all.flat()), mid, reach: max(...all.map((p) => apart(p, mid.toArray()))) };
}

// ---------- how far away a point is ----------
const block = ([x0, x1, y0, y1, z0, z1]) => (x, y, z) => { const u = max(x0 - x, x - x1), v = max(y0 - y, y - y1), w = max(z0 - z, z - z1); return u < 0 && v < 0 && w < 0 ? max(u, v) : hypot(max(u, 0), max(v, 0), max(w, 0)); };
const drum = ([r0, r1, z0, z1]) => (r, z) => { const u = max(r0 - r, r - r1), w = max(z0 - z, z - z1); return u < 0 && w < 0 ? u : hypot(max(u, 0), max(w, 0)); };
// from inside a round hole to its wall and its floor
const hole = (R, floor, top) => (r, z) => min(z - floor, hypot(R - r, max(0, z - top)));

const DISC = [0.075, 0.6, -0.006, 0.0062], disc = drum(DISC);
// The cover is a sheet with the booklet behind it, and a rail along its upper and its lower edge.
const COVER = [[-0.012, W - 0.012, -H / 2, H / 2, T / 2 - 0.023, T / 2], ...[-1, 1].map((k) => [0.16, W - 0.02, min(k * H / 2, k * (H / 2 - 0.014)), max(k * H / 2, k * (H / 2 - 0.014)), T / 2 - 0.05, T / 2 - 0.01])], sheets = COVER.map(block);
const BASE = [-W / 2 - 0.001, W / 2 + 0.001, -H / 2, H / 2, -T / 2, 0.0175], CX = 0.055, base = block(BASE), hub = drum([-1, 0.071, -T / 2, 0.022]), step = drum([-1, 0.17, -T / 2, 0.002]), tray = hole(0.602, -0.012, 0.0175);
const GLASS = [-1, 0.6945, -0.012, 0.0085], glass = drum(GLASS), MIDDLE = 0.688; // it lies flat, that far in front of its hinge
const spindle = drum([-1, 0.0715, 0, DISC_Y + 0.026]), platter = drum([-1, 0.176, 0, DISC_Y - 0.007]), well = hole(0.645, TOP - 0.098, TOP - 0.024), ledge = hole(0.7, TOP - 0.024, TOP);
const keys = block([-0.5, 0.59, 0.15, 0.25, 0, HALF + 0.008]), lens = block([-0.03, 0.03, 0, TOP - 0.084, 0.33, 0.39]);
const edge = squircle(HALF, 0.3), around = (d, y) => inset(edge, d).flatMap(([x, z], i, all) => line([x, y, z], [all[(i + 1) % all.length][0], y, all[(i + 1) % all.length][1]]).slice(1));
const outline = (x, z) => { const u = abs(x) - HALF + 0.3, v = abs(z) - HALF + 0.3; return u > 0 && v > 0 ? (u ** 2.5 + v ** 2.5) ** 0.4 - 0.3 : max(u, v) - 0.3; };
export const SOLIDS = {
  disc: solid(onDrum(DISC), (x, y, z) => disc(hypot(x, y), z)),
  cover: solid(COVER.flatMap(onBlock), (x, y, z) => min(sheets[0](x, y, z), sheets[1](x, y, z), sheets[2](x, y, z))),
  // with the round tray for the disc and the hub that holds it
  base: solid([...onBlock(BASE).map((l) => l.filter(([x, y, z]) => z < 0 || hypot(x - CX, y) > 0.602)).filter((l) => l.length), ring(0.602, 0.0175, CX), ring(0.071, 0.022, CX)], (x, y, z) => { const r = hypot(x - CX, y); return min(hub(r, z), step(r, z), r < 0.602 && z > -0.012 ? tray(r, z) : base(x, y, z)); }),
  // with the tab at its hinge
  glass: solid([...onDrum(GLASS).map((l) => l.map(([x, z, y]) => [x, y, z + MIDDLE])), line([-0.114, 0.018, 0], [0.114, 0.018, 0])], (x, y, z) => min(glass(hypot(x, z - MIDDLE), y), hypot(max(0, abs(x) - 0.1), y - 0.004, z) - 0.014)),
  // with the display and the keys in front, the ledge the glass lies on, the well with its lens, the platter and the spindle
  player: solid([around(0.034, TOP), around(0.008, TOP - 0.01), around(0, TOP - 0.05), around(0, 0.09), ...[[0.7, TOP], [0.0715, DISC_Y + 0.026]].map(([r, y]) => ring(r, 0).map(([x, z]) => [x, y, z]))], (x, y, z) => {
    const r = hypot(x, z), turning = min(spindle(r, y), platter(r, y));
    if (r < 0.645 && y > TOP - 0.098) return min(turning, well(r, y), lens(x, y, z), hypot(0.7 - r, max(0, y - TOP)));
    if (r < 0.7 && y > TOP - 0.024) return ledge(r, y);
    const u = outline(x, z), v = y - TOP;
    return min(keys(x, y, z), u < 0 && v < 0 ? max(u, v) : hypot(max(u, 0), max(v, 0)));
  }),
};

// ---------- between two solids ----------
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Vector3();
// How close the points of `a` come to `b`, if that is closer than `least`.
function towards(a, b, least) {
  const e = M.copy(b.at).invert().multiply(a.at).elements, { points: p, bunches } = a.solid, { far } = b.solid;
  const from = (x, y, z) => far(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
  for (const g of bunches) if (from(g.x, g.y, g.z) - g.reach < least) for (let i = g.from; i < g.to; i += 3) least = min(least, from(p[i], p[i + 1], p[i + 2]));
  return least;
}
export const space = (a, b, within) => (P.copy(a.solid.mid).applyMatrix4(a.at).distanceTo(Q.copy(b.solid.mid).applyMatrix4(b.at)) - a.solid.reach - b.solid.reach > within ? within : towards(b, a, towards(a, b, within)));
const lowest = ({ at: { elements: e }, solid: { points: p } }) => { let least = Infinity; for (let i = 0; i < p.length; i += 3) least = min(least, e[1] * p[i] + e[5] * p[i + 1] + e[9] * p[i + 2] + e[13]); return least; };

// ---------- the room as it is now ----------
const ROOM = 0.01, NEAR = 0.12, LOOK = 0.3; // what has to be free between things that don't belong together, how near is worth knowing, and what has to be free before the camera
const at = (o) => { o.updateWorldMatrix(true, false); return o.matrixWorld; };
export function things({ player, cases }) {
  return [{ kind: 'player', name: 'the player', at: at(player.group) }, { kind: 'glass', name: 'the glass lid', at: at(player.hinge) }, ...cases.filter((c) => c.group?.parent).flatMap((c) => {
    const who = c.album.title, d = c.disc?.group;
    return [{ kind: 'base', name: `the tray of ${who}`, c, at: at(c.group) }, { kind: 'cover', name: `the cover of ${who}`, c, at: at(c.lidGroup) }, ...(d?.visible && d.parent ? [{ kind: 'disc', name: `the disc of ${who}`, c, at: at(d) }] : [])];
  })].map((o) => ({ ...o, solid: SOLIDS[o.kind] }));
}
// How much space these two need. Things that belong together may touch: a disc straight above the hub or the spindle, a case on the floor.
function needs(a, b) {
  const [p, q] = [a, b].sort((x, y) => (x.kind < y.kind ? -1 : 1)), pair = `${p.kind} ${q.kind}`;
  if (pair === 'glass player' || (pair === 'base cover' && p.c === q.c)) return null; // on its hinge
  if (pair === 'disc player') { const e = p.at.elements; return hypot(e[12], e[14]) < 0.004 ? 0 : ROOM; }
  if (pair === 'base disc' && p.c === q.c) { const e = M.copy(p.at).invert().multiply(q.at).elements; return hypot(e[12] - CX, e[13]) < 0.004 ? 0 : ROOM; }
  return ROOM;
}

// ---------- time, that only goes on when it is told to ----------
const STEP = 1 / 120;
/** Holds the room still, and keeps a film of what happens in it: `hits`, what came too close to what; `least`, how close every kind of pair came; `jolts`, the hardest change of speed of every kind of thing in one step. */
export function hold(cd) {
  const { gsap, stage, S } = cd;
  stage.renderer.setAnimationLoop(null); gsap.ticker.remove(gsap.updateRoot); gsap.ticker.lagSmoothing(0);
  let root = gsap.globalTimeline.time(), now = performance.now(), t = 0, n = 0;
  const met = new Map(), was = new Map(), stood = new Map(), film = { hits: [], least: {}, jolts: {} };
  function note(a, b, space, need) {
    const kinds = [a, b].map((o) => o.kind + (o.c && o.c === cd.cases[S.hero] ? '*' : '')).sort().join(' '), pair = `${a.name} and ${b.name}`; // *: the one that is out of the shelf
    if (space < (film.least[kinds]?.space ?? NEAR)) film.least[kinds] = { space, t, pair };
    if (space >= need - 1e-4) return;
    if (!met.has(pair)) { met.set(pair, { pair, from: t, space: Infinity }); film.hits.push(met.get(pair)); }
    const hit = met.get(pair); hit.to = t; if (space < hit.space) Object.assign(hit, { space, at: t });
  }
  function look() {
    const all = things(cd), eye = stage.camera.position; n++;
    for (const a of all) { const e = a.at.elements, w = stood.get(a.name); a.still = w?.n === n - 1 && w.e.every((v, i) => v === e[i]); stood.set(a.name, { n, e: a.still ? w.e : Array.from(e) }); }
    all.forEach((a, i) => {
      if (!a.still && a.kind !== 'player' && a.kind !== 'glass') note(a, { kind: 'floor', name: 'the floor' }, lowest(a), a.kind === 'disc' ? ROOM : 0);
      for (const b of all.slice(i + 1)) if (!(a.still && b.still)) { const need = needs(a, b); if (need !== null) note(a, b, space(a, b, NEAR), need); } // two that stand still are as far apart as they were
      P.copy(eye).applyMatrix4(M.copy(a.at).invert()); note(a, { kind: 'camera', name: 'the camera' }, a.solid.far(P.x, P.y, P.z), LOOK);
      Q.copy(a.solid.mid).applyMatrix4(a.at); const p = Q.toArray();
      if (a.kind === 'disc' && a.c.disc.group.parent === cd.scene) { Q.project(stage.camera); note(a, { kind: 'edge', name: 'the edge of the picture' }, 1 - max(abs(Q.x), abs(Q.y)), 0); } // on its way, it is what one looks at
      feel(a.kind, a.name, p);
    });
    feel('camera', 'the camera', eye.toArray());
  }
  function feel(kind, name, p) {
    const w = was.get(name), v = w && t - w.t < STEP * 1.5 && p.map((x, k) => (x - w.p[k]) / STEP), jolt = v && w.v ? hypot(...v.map((x, k) => x - w.v[k])) : 0;
    was.set(name, { p, v, t }); if (jolt > (film.jolts[kind]?.jolt ?? 0)) film.jolts[kind] = { jolt, t, name };
  }
  return Object.assign(cd, { hold: {
    time: () => t,
    /** Lets time go by in frames that take so many steps each, over and over. What is drawn is then a frame behind gsap, as it may be on a real device. */
    unevenly(seconds, frames) { for (let end = t + seconds, i = 0; t < end - 1e-9; i++) { const by = STEP * frames[i % frames.length]; now += by * 1000; t += by; cd.tick(now); look(); gsap.updateRoot(root += by); } },
    /** Lets so many seconds go by, or until something is true, and says whether it is. */
    go(seconds, until) { for (const end = t + seconds; t < end - 1e-9;) { root += STEP; now += STEP * 1000; t += STEP; gsap.updateRoot(root); cd.tick(now); look(); if (until?.()) return true; } return !until; },
    /** Lets real time go by, until the pictures of the disc that was asked for are here and it is on its way, once the shelf is there. */
    async ready() {
      const under = () => gsap.globalTimeline.getChildren(false, false);
      do { await new Promise((ok) => setTimeout(ok, 15)); if ((S.hero === null && under().length) || cd.far()) this.go(0.1); } while (S.busy && !under().some((tl) => tl.duration() > 3));
    },
    /** The film so far. Then it starts anew. */
    cut() { const one = { ...film, seconds: t }; Object.assign(film, { hits: [], least: {}, jolts: {} }); met.clear(); was.clear(); stood.clear(); t = 0; return one; },
  } });
}
