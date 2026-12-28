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
const keys = block([-0.5, 0.59, 0.09, 0.25, 0, HALF + 0.008]), lens = block([-0.03, 0.03, 0, TOP - 0.084, 0.33, 0.39]);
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

// ---------- any other player, out of what is drawn of it ----------
// Each of its triangles is as big as the box around it, and those that lie side by side are one box. What lies in the well is taken as if it went all the way round, up to the
// highest there is at that distance from the middle: there the disc goes down with hardly a hair around it. The box of a long triangle that lies aslant would reach over the edge
// of the well, so such a one is halved until it doesn't. All of that is a little more than there is, and never less.
const STEPS = 0.0025, CELL = 0.1, ROUGH = 0.05;
function drawn(root, skip, hole) {
  const v = [0, 1, 2].map(() => new THREE.Vector3()), into = new THREE.Matrix4(), rings = [], cells = new Map(), spots = new Map(); root.updateWorldMatrix(true, true);
  const inner = (b) => hypot(max(b[0], -b[1], 0), max(b[4], -b[5], 0)); // how near to the middle a box comes
  (function every(o) {
    if (skip(o)) return; o.children.forEach(every); if (!o.isMesh || o.material.visible === false) return;
    const { index, attributes: { position } } = o.geometry, n = index?.count ?? position.count; into.copy(root.matrixWorld).invert().multiply(o.matrixWorld);
    for (let i = 0; i < n; i += 3) {
      v.forEach((p, k) => p.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(into));
      const far = v.map((p) => hypot(p.x, p.z)), high = max(...v.map((p) => p.y));
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const m = ceil(v[a].distanceTo(v[b]) / 0.03); for (let t = 0; t < m; t++) { const p = v[a].clone().lerp(v[b], t / m).toArray(); spots.set(p.map((x) => Math.round(x / 0.02)).join(), p); } }
      if (hole && max(...far) < hole + 0.0015) { for (let r = Math.floor(min(...far) / STEPS); r * STEPS < max(...far) - 1e-6 || r * STEPS <= min(...far); r++) rings[r] = max(rings[r] ?? -1, high); continue; }
      halved(v[0].toArray(), v[1].toArray(), v[2].toArray());
    }
  })(root);
  function halved(...v) {
    const box = [0, 1, 2].flatMap((k) => [min(...v.map((p) => p[k])), max(...v.map((p) => p[k]))]);
    if (hole && inner(box) < hole - 0.01) {
      const sides = [[0, 1, 2], [1, 2, 0], [2, 0, 1]].map(([a, b, c]) => [hypot(...v[a].map((x, k) => x - v[b][k])), v[a], v[b], v[c]]).sort((a, b) => b[0] - a[0]), [much, a, b, c] = sides[0], mid = a.map((x, k) => (x + b[k]) / 2);
      if (much > 0.03) { halved(a, mid, c); halved(mid, b, c); return; }
    }
    const long = [1, 3, 5].map((k) => box[k] - box[k - 1]), key = [Math.round((box[0] + box[1]) / 2 / CELL), Math.round((box[2] + box[3]) / 2 / CELL), Math.round((box[4] + box[5]) / 2 / CELL), long.indexOf(min(...long))].join(), had = cells.get(key) ?? [];
    const fits = had.find((b) => { const all = b.map((x, k) => (k % 2 ? max(x, box[k]) : min(x, box[k]))); return !hole || inner(all) > min(hole - 0.015, inner(b), inner(box)) - 1e-6; });
    if (fits) box.forEach((x, k) => { fits[k] = k % 2 ? max(fits[k], x) : min(fits[k], x); }); else cells.set(key, [...had, box]);
  }
  const drums = []; for (let r = 0; r < rings.length; r++) if (rings[r] !== undefined) { const last = drums.at(-1); if (last && last[3] === rings[r] && last[1] >= r * STEPS - 1e-9) last[1] = (r + 1) * STEPS; else drums.push([r ? r * STEPS : -1, (r + 1) * STEPS, -1, rings[r]]); }
  const boxes = [...cells.values()].flat(); if (!boxes.length) return null;
  const inWell = drums.map(drum), n = drums.length, all = new Float64Array(boxes.flat()), { sqrt } = Math;
  const one = (i, x, y, z, r) => { if (i < n) return inWell[i](r, y); const o = (i - n) * 6, u = max(all[o] - x, x - all[o + 1]), v = max(all[o + 2] - y, y - all[o + 3]), w = max(all[o + 4] - z, z - all[o + 5]); return u < 0 && v < 0 && w < 0 ? max(u, v, w) : sqrt((u > 0 ? u * u : 0) + (v > 0 ? v * v : 0) + (w > 0 ? w * w : 0)); };
  // Hundreds of boxes are many to ask for each point. So a coarse grid knows how far away they are, and near them which of them can be the closest one.
  const size = [0, 2, 4].map((k) => [Math.floor((min(...boxes.map((b) => b[k])) - 0.2) / ROUGH), ceil((max(...boxes.map((b) => b[k + 1])) + 0.2) / ROUGH)]), [w, h, d] = size.map(([a, b]) => b - a + 1), grid = new Float32Array(w * h * d), close = new Array(w * h * d), far = new Float64Array(n + boxes.length);
  for (let i = 0, z = 0; z < d; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const at = [(x + size[0][0]) * ROUGH, (y + size[1][0]) * ROUGH, (z + size[2][0]) * ROUGH], r = hypot(at[0], at[2]); let least = Infinity; for (let k = 0; k < far.length; k++) { far[k] = one(k, ...at, r); if (far[k] < least) least = far[k]; }
    grid[i] = least; if (least < NEAR + 0.06) { const those = close[i] = []; for (let k = 0; k < far.length; k++) if (far[k] <= least + 2 * ROUGH) those.push(k); }
  }
  const near = (x, y, z) => {
    const [i, j, k] = [x, y, z].map((v, n) => min(size[n][1], max(size[n][0], Math.round(v / ROUGH)))), off = hypot(x - i * ROUGH, y - j * ROUGH, z - k * ROUGH), at = ((k - size[2][0]) * h + j - size[1][0]) * w + i - size[0][0], bound = grid[at] - off;
    if (off > ROUGH || bound > NEAR + 0.01) return off > ROUGH ? 0.15 + hypot(...[x, y, z].map((v, n) => max(0, size[n][0] * ROUGH - v, v - size[n][1] * ROUGH))) : bound; // the grid goes 0.2 further than anything there is
    const r = hypot(x, z); let least = Infinity; for (const o of close[at]) least = min(least, one(o, x, y, z, r)); return least;
  };
  const lines = new Map(); for (const p of spots.values()) { const key = p.map((x) => Math.round(x / 0.12)).join(); lines.set(key, [...lines.get(key) ?? [], p]); }
  return solid([...lines.values()], near);
}
let known = null;
/** The player as it is now, and its lid, if it has one. */
export function solidsOf(player) {
  if (player.model === 'classic') return SOLIDS;
  if (known?.of === player.kit) return known;
  const { kit } = player, all = new Set(kit.all()), light = [player.glow, player.seam, player.core], rot = player.platter.rotation.y, { lid } = player; player.platter.rotation.y = 0; kit.open(0);
  const mine = (o) => o === player.group || o === player.hinge || o === player.platter || Object.values(player.keys).includes(o) || all.has(o);
  known = { of: kit, player: drawn(player.group, (o) => !mine(o) || o === player.hinge || light.includes(o) || o.userData.fine, kit.hole), glass: drawn(player.hinge, (o) => !mine(o) || o.userData.fine, 0) };
  player.platter.rotation.y = rot; kit.open(lid);
  return known;
}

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
  const own = solidsOf(player);
  return [{ kind: 'player', name: 'the player', at: at(player.group) }, ...(own.glass ? [{ kind: 'glass', name: 'the glass lid', at: at(player.hinge) }] : []), ...cases.filter((c) => c.group?.parent).flatMap((c) => {
    const who = c.album.title, d = c.disc?.group;
    return [{ kind: 'base', name: `the tray of ${who}`, c, at: at(c.group) }, { kind: 'cover', name: `the cover of ${who}`, c, at: at(c.lidGroup) }, ...(d?.visible && d.parent ? [{ kind: 'disc', name: `the disc of ${who}`, c, at: at(d) }] : [])];
  })].map((o) => ({ ...o, solid: own[o.kind] ?? SOLIDS[o.kind] }));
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
