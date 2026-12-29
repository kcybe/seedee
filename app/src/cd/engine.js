import * as THREE from 'three';
import gsap from 'gsap';
import { Stage } from './stage.js';
import { Player } from './player.js';
import { Case, coverTexture, print, upload } from './case.js';
import { carry, casing, cover as covering, flip, FREED, hand, landing, LIFTED, reaches, REST, row, SEATED, smooth, steady, swing, TOUCHES, travel, UNPACKED } from './moves.js';
import { burnedCover, burnedDisc } from './burned.js';
import { Deck } from './audio.js';
import { Song } from './song.js';
import { Sleep } from './sleep.js';
import { keysOf, Order } from './order.js';
import { fetchScans } from './scans.js';
import { fetchAhead, loadPicture, loadSoon, noneSoon, taken } from './pictures.js';
import { Turns, gap } from './turns.js';
import { scansOf } from './rooms.js';
import { letGo, surface } from './surfaces.js';
import { HINTED, LONG, Pace, byProcessor, maybeProcessor } from './pace.js';
import { ease } from './watch.js';
import { COLS, columns } from './dots.js';
import { cd, clock, glass, sleep as night } from '../lib/player.ts';
import { at, isHere, link, look, source, uploadsOf } from '../lib/server.ts';
import { kept, songHere } from '../lib/kept.ts';
import { canPlay, whyNot } from '../lib/keeping.ts';
import { recordOf } from '../lib/collection.ts';
import { fill, turn, worn } from '../lib/look.ts';
import { preferences } from '../lib/preferences.ts';
import { levelFor, putIn } from '../lib/loudness.ts';
import { tones } from '../lib/looks.ts';
import { STEPS, known, pixels, suggest, tell } from '../lib/pixels.ts';
import { PRESETS, tone } from '../lib/tone.ts';
import { hearing, listener } from '../lib/listening.ts';
import { forgetPlace, keepPlace, placeOf } from '../lib/place.ts';
import { keepVolume, muted, nudged } from '../lib/volume.ts';
import { AFTER, keepModes, SLEEPING } from '../lib/modes.ts';
import { covered as sheetOpen, isIn as home } from '../lib/home.ts';
import { followLine, inLine, leave, played, putBack } from '../lib/line.ts';
import { soundOf } from '../lib/system.ts';

// Builds the scene on the canvas and keeps it going. `collection` is the shelf; `ask` is what the page does for it. Returns what the page may tell the player (Engine in lib/player.ts).
export async function start(canvas, collection, ask) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let stage;
  // Without WebGL there is no room, and the player is part of it: the page says so, and nothing here goes on.
  try { stage = new Stage(canvas, worn.now.look); } catch (e) {
    console.error(e);
    cd.set({ undrawn: true }); document.body.dataset.view = 'undrawn';
    return null;
  }
  const { scene, camera } = stage;
  await gap();
  const player = new Player();
  const wear = (look, record) => {
    const was = player.model; stage.wear(look); player.wear(look, () => stage.stir()); stage.setRoom(tones(look, record));
    if (player.model !== was) { stage.stand(player.foot); stage.renderer.shadowMap.needsUpdate = true; }
  };
  wear(worn.now.look);
  scene.add(player.group);
  const deck = new Deck(), hear = hearing(deck, () => song.upload);
  deck.setVolume(cd.now.volume); // as it was left, from the first sound on
  player.display.modes(cd.now.shuffle, cd.now.repeat);
  const audible = () => { deck.sounds.on = preferences.now.sounds; };
  audible(); preferences.follow(audible);
  // Without an account there are no settings, so there the equalizer rests: nobody is left with a curve they can't change.
  const shape = () => deck.setTone(preferences.now.whose ? tone.now.gains : PRESETS.Flat);
  shape(); tone.follow(shape); preferences.follow(shape);
  let even = preferences.now.even; // switched on or off, it counts from the next song on
  preferences.follow(() => { if (even !== (even = preferences.now.even)) deck.renew(); });

  // ---------- state ----------
  const catalog = collection.shelf, cases = []; // side by side, in shelf order
  const S = {
    cursor: 0,        // shelf position, eased
    vel: 0,
    aim: 0,
    focus: 0,         // album in front
    held: null,       // the place on the shelf where the hand on the slider is
    leap: false,      // going a long way
    stand: null,      // on a long way: which case stands in which place
    part: 0,          // 0 shelf together, 1 swept off to the sides
    was: 0, pace: 0,  // and a moment ago, and so how fast that changes
    loaded: null,     // album whose disc is in the player
    hero: null,       // album whose case is out of the shelf
    track: 0,
    playing: null,    // the song that was started last
    busy: false,
  };
  // How far the whole shelf is out of sight while it is put in another order. `to` is where that is going.
  const aside = { much: 0, to: 0, was: 0, pace: 0 };
  const inside = () => cases[S.loaded]?.album ?? null; // the record in the player. While the shelf changes, the catalog is ahead of the cases, and the numbers go by those.

  // ---------- shots ----------
  // measure the canvas itself: on phones the window size shifts with the browser's toolbars
  // In pixels it reaches a little beyond the window (Stage), and what it was before counts.
  const size = () => (stage.art ? [stage.w, stage.h] : [canvas.clientWidth, canvas.clientHeight]);
  const tall = () => { const [w, h] = size(); return w < h; };
  const shots = {
    // beside the player are a title and buttons, and a wide one leaves them their place by standing further away, where the window is no wider than that
    browse: () => tall() ? { x: 0, y: 0.6, z: -0.9, az: 0, el: 16, h: 4.4, w: 2.1, sx: 0, sy: 0.03 } : { x: 0, y: 0.62, z: -0.9, az: 0, el: 15.5, h: 2.78, w: Math.max(3.4, 5.2 * player.kit.reach[0][0]), sx: 0, sy: 0.0 },
    open: () => tall() ? { x: 0, y: 1.05, z: 0.4, az: 0, el: 9, h: 3.4, w: 3.1, sx: 0, sy: 0 } : { x: 0, y: 0.98, z: 0.4, az: -5, el: 9, h: 2.5, w: 3.3, sx: 0, sy: 0 },
    load: () => tall() ? { x: 0, y: 0.6, z: 0, az: 12, el: 27, h: 2.9, w: 2.1, sx: 0, sy: 0 } : { x: 0, y: 0.58, z: 0, az: 14, el: 27, h: 2.15, w: 2.6, sx: 0, sy: 0 },
    playing: () => tall() ? { x: 0, y: 0.62, z: -0.3, az: -14, el: 27, h: 4.9, w: 2.4, sx: 0, sy: 0.285 } : { x: 0, y: 0.6, z: -0.3, az: -20, el: 24, h: 2.8, w: 4.0, sx: 0.15, sy: 0.085 },
  };
  Object.assign(stage.view, shots.browse());
  let shot = 'browse', upright = tall();
  // Like the cases, the camera goes on from however fast it is going by now.
  const seen = { ...stage.view }, going = {};
  function shoot(name, duration, ease = 'power3.inOut') {
    shot = name;
    const from = { ...stage.view }, to = shots[name](), pace = { ...going }, how = gsap.parseEase(ease), real = duration / (running?.timeScale() ?? 1);
    gsap.to(stage.view, { duration, ease: 'none', overwrite: true, onUpdate() { const t = this.progress(); for (const key in to) stage.view[key] = from[key] + (to[key] - from[key]) * how(t) + carry((pace[key] ?? 0) * real, t); } });
  }
  // What the page has to know of that: how much of the window is free at either side of the player, and how far over the middle the disc in front goes.
  function besides() {
    const v = shots.browse(), [w, h] = size(), { style } = document.body, near = Math.cos(v.el * Math.PI / 180), far = Math.max(...player.kit.reach.map(([x, z]) => stage.pixels(v, x, (v.z - z) * near)));
    style.setProperty('--beside', `${Math.floor(w / 2 - far / stage.maxDpr)}px`); style.setProperty('--over-middle', `${Math.round(0.792 * h / Math.max(v.h, v.w * h / w))}px`);
  }
  function stand() { gsap.killTweensOf(stage.view); for (const [key, v] of Object.entries(shots[shot]())) { stage.view[key] = seen[key] = v; going[key] = 0; } } // there at once
  // Another player may be wider, or not as wide. It can come in more ways than one, so this goes by which one is there. What is under way ends first.
  let framed = null;
  function fit(covered) {
    if (framed === player.model || S.busy) return;
    framed = player.model; besides(); dress();
    if (shot === 'browse') { if (covered) stand(); else shoot('browse', 1.2); }
  }

  // ---------- shelf ----------
  // The shelf opens where the case is that comes out of it. The others keep to their side until it is shut again.
  const openAt = (i) => cases.forEach((c, n) => { c.side = n < i ? -1 : 1; });
  const place = {}, pose = [], turned = new THREE.Euler(0, 0, 0, 'YXZ');
  // Only the cases in sight are in the scene. Says whether anything moved.
  function placeCases(dt) {
    const crowded = cases.some((c) => Math.abs(c.slip) > 0.3); // a new one waits until the others have made room
    let moved = false;
    const stands = S.stand && new Map([...S.stand].map(([n, c]) => [c, n]));
    cases.forEach((c, i) => {
      relax(c, 'slip', 'drift', dt); if (!crowded) relax(c, 'above', 'fall', dt);
      let d = (stands && !(c.k > 0) ? stands.get(c) ?? Infinity : i) - S.cursor + c.slip;
      if (c.k > 0) d = gsap.utils.clamp(-9, 9, d); // it needn't come from further than just out of sight
      if (!(c.k > 0 || (Math.abs(d) < IN && S.part < 0.999 && aside.much < 0.999))) {
        if (c.group?.parent) { c.group.removeFromParent(); c.lift = 0; moved = true; }
        return;
      }
      if (!c.build().parent) { scene.add(c.group); moved = true; }
      const r = row(d, place); r.y += c.above;
      if (i !== S.hero) r.x += c.side * 5.4 * smooth(S.part);
      r.x += c.side * Math.max(2.9, 1.3 + 1.85 * stage.w / stage.h) * (1 - (1 - Math.min(1, aside.much)) ** 0.7); // just beyond the edge, however wide the screen is, and still quick there: nobody waits for what they don't see
      c.lift = ease(c.lift, hover === i && c.k === 0 ? 1 : 0, 0.14, dt, 0.001); r.z += c.lift * 0.12;
      if (c.k > 0) travel(r, d, c.hero, Math.min(1, c.k), pose); else { pose[0] = r.x; pose[1] = r.y; pose[2] = r.z; pose[3] = 0; pose[4] = r.ry; }
      if (c.place(pose[0] + c.away, pose[1], pose[2], turned.set(pose[3], pose[4], 0))) moved = true;
    });
    return moved;
  }
  // Hundreds of discs can't go by in a moment without flicker. So a long way is cut short: first what is in sight goes by, and right after it
  // what stands around the disc where the way ends. Until all of it has gone by, `S.stand` tells which case is in which place, counted as at
  // that end. A place changes its case only where nobody sees it, so nothing pops up and there is always one case after another.
  const IN = 8, spot = new THREE.Vector3(); // so many discs to each side are in the scene
  const inSight = () => { let d = 1; if (home()) return IN - 1; /* no more are out in a room */ for (; d < IN - 1; d++) { row(d, place); if ([-1, 1].every((k) => Math.abs(stage.toScreen(spot.set(k * (place.x - 0.35), place.y, place.z + 0.65))[0] - 0.5) > 0.49)) break; } return d; }; // with one that comes in with the next picture
  function shorten(to) {
    const k = cases[S.hero]?.k ?? 0, far = Math.abs(to - S.cursor);
    if (S.held !== null || far > 36) S.leap = true;
    if (!S.leap || (k > 0 && k < 0.999)) return; // nor while a case comes out or goes home
    if (S.part > 0.02 && S.part < 0.999) { if (S.hero === null && !S.busy && far > 14) hasten(); return; } // or the shelf stands open so far that it can be seen
    if (far > 3 && (calm || S.part >= 0.999)) { S.cursor = S.aim = to; S.vel = 0; S.stand = null; if (S.part >= 0.999) facing = Math.round(to); return; } // for whoever doesn't like to see things move, or doesn't see it at all, and then doesn't hear it either
    const sight = inSight(), run = 2 * sight;
    const shift = (by) => { S.stand = new Map([...S.stand ?? places(sight).map((n) => [n, cases[n] ?? null])].map(([n, c]) => [n + by, c])); S.cursor += by; S.aim += by; facing += by; };
    if (far > run + 1 && cases.length > 2 * run + 8 /* or there are too few to stand in */) shift(Math.trunc(to - S.cursor - Math.sign(to - S.cursor) * run));
    if (S.stand) { const by = detour(to, sight); if (by) shift(by); }
    if (S.stand) order(to, sight);
  }
  const places = (to) => Array.from({ length: 2 * IN + 1 }, (_, i) => Math.round(S.cursor) + i - IN).filter((n) => Math.abs(n - S.cursor) <= to);
  // By how much to count the places anew, so that the shelf is as it should be by the time it is there: whatever isn't in its own place has to be out of
  // sight by then, and a case that is wanted at the end has to be out of sight before its place there comes into it. Mostly that is so already. If the
  // shelf has turned round, it may be nearer to what is there than to where it was going, and otherwise it needs more way.
  function detour(to, sight) {
    const seen = [...S.stand].filter(([n]) => Math.abs(n - S.cursor) <= sight).map(([n, c]) => [n, c ? cases.indexOf(c) : null]);
    const good = (by, dir) => seen.every(([n, i]) => (i === null ? !cases[n + by] : i === n + by) || (dir * (to - n - by) > sight - 0.6 && (i === null || Math.abs(i - to) > sight + 2 || dir * (i - n - by) > 2 * sight + 2)));
    let best = 0, least = Infinity;
    for (const start of new Set([0, ...seen.filter(([, i]) => i !== null).map(([n, i]) => i - n)])) {
      const way = to - S.cursor - start, dir = Math.sign(way) || 1;
      for (let more = 0; Math.abs(way) + more < least; more++) if (good(start - dir * more, dir)) { if (!start && !more) return 0; best = start - dir * more; least = Math.abs(way) + more; }
    }
    return best;
  }
  // A case that isn't wanted at the end, for a place whose own one is still in sight elsewhere.
  function spare(n, to, sight, there) { let best = null, far = 0; cases.forEach((c, i) => { if (Math.abs(i - n) > far && Math.abs(i - to) > sight + 2 && !there.has(c)) { best = c; far = Math.abs(i - n); } }); return best; }
  function order(to, sight) {
    const now = new Map([...S.stand].filter(([n]) => Math.abs(n - S.cursor) <= sight)), there = new Set(now.values());
    for (const n of places(sight + 1)) if (!now.has(n)) { let c = cases[n] ?? null; if (c && there.has(c)) c = spare(n, to, sight, there); now.set(n, c); there.add(c); }
    for (const c of S.stand.values()) if (c && !there.has(c) && Math.abs(cases.indexOf(c) - to) > FAR && c !== cases[S.hero] && c !== cases[S.loaded]) c.strip(); // it only flew by
    S.stand = [...now].every(([n, c]) => c === (cases[n] ?? null)) ? null : now;
  }
  const far = () => S.stand !== null || Math.abs(S.focus - S.cursor) > 36;
  // Goes to nothing by itself, as the shelf does: into the move as gently as out of it.
  function relax(c, key, pace, dt) {
    if (!c[key] && !c[pace]) return;
    c[pace] -= (81 * c[key] + 18 * c[pace]) * dt; c[key] += c[pace] * dt;
    if (Math.abs(c[key]) < 5e-4 && Math.abs(c[pace]) < 5e-3) c[key] = c[pace] = 0;
  }
  // Moves a number of the shelf or of a case, from however fast it is going by now.
  function glide(tl, o, key, to, duration, at = 0) {
    let from = null, pace = 0;
    return tl.to({ t: 0 }, { t: 1, duration, ease: 'none', onUpdate() { if (from === null) { from = o[key]; pace = o.pace * duration; } o[key] = swing(from, to, pace, this.progress()); } }, at);
  }

  // ---------- disc and case ----------
  // From the shut case in front to the disc on the spindle, which it tells with `seat`. Ejecting plays it backwards, so the disc goes home the way it came.
  function unpacking(c, seat, back = false) {
    const g = c.unpack(), now = { t: 0 };
    let spin = 0; // how far the disc was turned when the platter stopped
    const place = () => {
      const { t } = now; c.hero = casing(c.t = t); [c.open] = covering(t);
      if (g.parent !== scene) return; // in the tray, or on the spindle
      const [x, y, z, much] = landing(t, player.disc);
      g.position.set(x, y, z); g.quaternion.setFromEuler(turned.set(flip(much, calm), 0, spin * hand(Math.max(0, t - LIFTED) / (SEATED - LIFTED))));
    };
    const tl = gsap.timeline({ paused: back })
      .to(now, { t: UNPACKED, duration: UNPACKED, ease: 'none', onUpdate: place }, 0)
      .call(() => { g.visible = !back; }, null, 0.05)
      .call(() => { if (back) { c.slot.add(g); g.position.set(0, 0, 0); g.quaternion.identity(); } else { scene.add(g); place(); } }, null, LIFTED)
      .call(() => { if (back) { scene.attach(g); spin = turned.setFromQuaternion(g.quaternion).z; } else player.platter.attach(g); seat(); }, null, SEATED);
    if (back) tl.progress(1, true);
    place();
    return tl;
  }

  // ---------- room ----------
  // `hex`: the colour of a record, or null for the room's own.
  let lit = null; // the colour it is in
  function room(hex, duration = 1.9) {
    lit = hex;
    stage.nextRoom(tones(worn.now.look, hex));
    centre();
    const flood = gsap.fromTo(stage.bg.uR, { value: 0 }, { value: 2.1, duration, ease: 'power2.inOut' });
    fill(hex);
    return flood;
  }
  const centre = () => stage.bg.uC.value.set(...stage.toScreen(new THREE.Vector3(0, player.top, 0)));
  // What is written on the room changes with it, all at one moment: when what comes out from the player, with the edge the shaders give it, is 0.6 of the
  // way to the farthest corner. That is in the middle of the words, on every screen, so none of them is lost for longer than 0.1 s.
  function words() {
    const { uR, uC: { value: { x, y } }, uAspect } = stage.bg, there = Math.min(1.5, 0.6 * Math.hypot(Math.max(x, 1 - x) * uAspect.value, Math.max(y, 1 - y))), r = Math.min(uR.value, stage.gone.value);
    turn(!calm && worn.now.look !== stage.look ? 0 : 1 - THREE.MathUtils.smoothstep(there, r - 0.45 * Math.min(r, 1), r));
  }
  // Another look was chosen. It is put on a moment later, once the page has had time to show that, or as soon as the room can be seen.
  let chosen = 0, coming = null;
  worn.follow(() => { chosen = performance.now(); words(); });
  function dressUp(covered) {
    const { look, record } = worn.now;
    if (!calm && !tenant) stage.keep(); // that draws the shelf, and the canvas may be a room's
    gsap.killTweensOf(stage.bg.uR);
    wear(look, record); settling = 4; pace.wait(performance.now());
    if (covered) stage.ready(player.group); // so that it can come at once when the page over it is closed
  }
  // The room that was there gives way to the new one, from the player outwards.
  function comeOut() {
    if (stage.was.code === stage.look.code) return arrived();
    centre();
    coming = gsap.fromTo(stage.gone, { value: 0 }, { value: 2.1, duration: 1.4, ease: 'power2.inOut', onComplete: arrived });
  }
  function arrived() { coming?.kill(); coming = null; stage.forget(); }

  // Pictures of looks for the pages: the player by itself, in that room. They are taken with the real one, while a page covers it.
  const wanted = new Map(), ALONE = { x: 0, y: 0.34, z: 0, az: 0, el: 19, h: 1.75, w: 2.8, sx: 0, sy: 0 };
  function picture(look, canvas) {
    const scans = scansOf(look).map((name) => surface(name, () => {})), one = { look, scans, ready: false };
    wanted.get(canvas)?.scans.forEach(letGo);
    wanted.set(canvas, one);
    Promise.all(scans.map((s) => s.there)).then(() => { one.ready = true; });
  }
  function photograph(canvas, { look, scans }) {
    const now = worn.now;
    if (!calm && stage.look !== now.look) stage.keep();
    const { dpr, w, h, was } = stage, view = { ...stage.view }, sway = { ...stage.sway };
    gsap.killTweensOf(stage.bg.uR); wear(look); player.update(0);
    const show = (yes) => { for (const c of cases) if (c.group) c.group.visible = yes; };
    show(false); Object.assign(stage, { dpr: 1, was: null }); Object.assign(stage.view, ALONE); Object.assign(stage.sway, { x: 0, y: 0 });
    stage.smoothly(() => {
      if (pixels.now.step > 1) { player.display.stale = true; player.display.update(performance.now(), deck.place, deck.bands); }
      stage.resize(canvas.width, canvas.height); stage.frame(); stage.renderer.shadowMap.needsUpdate = true; stage.render();
      canvas.getContext('2d').drawImage(stage.renderer.domElement, 0, 0); canvas.dataset.on = '';
    });
    show(true); Object.assign(stage, { dpr, was }); Object.assign(stage.view, view); Object.assign(stage.sway, sway); stage.resize(w, h);
    wear(now.look, now.record); settling = 4;
    if (look !== now.look) stage.ready(player.group);
    scans.forEach(letGo);
  }
  const setView = (v) => { document.body.dataset.view = v; cd.set({ view: v }); };

  // ---------- choreography ----------
  // Every sound belongs to a moment in which things touch or part. It is asked for ahead (run), to be heard right then, however fast the sequence goes.
  const sound = (tl, name, at) => { (tl.data ??= []).push({ name, at }); };
  // The lid of the player. Gives the moment in which it comes off or lies on it again.
  function turnLid(tl, lid, duration, at) {
    const moment = at + duration * (lid ? FREED : 1 - FREED);
    tl.to(player, { lid, duration, ease: hand }, at); if (!player.lidless) sound(tl, lid ? 'lid' : 'shut', moment);
    return moment;
  }
  // Nothing overtakes anything: the case comes over the shut player, which opens behind it once the case has, and the disc comes back once the case is out of its way.
  function insertTimeline(c, first, place, done) { // `place`: the second of that song to go on at, if the disc was left somewhere, and `done` what was played of a shuffled one
    const a = c.album, tl = gsap.timeline(), from = 1.05, seated = from + SEATED;
    openAt(S.hero = cases.indexOf(c));
    glide(tl, S, 'part', 1, 1.5); glide(tl, c, 'k', 1, 1.3);
    turnLid(tl, 1, 1.2, from + 0.5 + player.waits[0]); const shut = turnLid(tl, 0, 0.95, seated + 0.05);
    for (const [name, , at] of TOUCHES) sound(tl, name, from + at);
    return tl.call(() => shoot('open', 1.5), null, 0)
      .add(unpacking(c, () => {
        S.loaded = cases.indexOf(c); S.track = first; S.playing = guest = null;
        mix = cd.now.shuffle && done ? { disc: a, order: new Order(keysOf(a.tracks), keysOf(a.tracks)[first], done) } : null;
        // start buffering while the lid closes; startTrack() carries on from there
        const [id] = uploadsOf(a, a.tracks[first]), song = `/api/stream/${id}`; if (id && !isHere(song)) deck.cue(at(song), place, null, levelFor(a, a.tracks[first], id));
      }), from)
      .call(() => shoot('load', 2.4, 'power2.inOut'), null, 2.75)
      .call(() => { player.display.idle('READING'); }, null, seated + 0.9)
      .to(player, { speed: 5.2, duration: 1.4, ease: 'power2.in' }, shut)
      .call(() => { shoot('playing', 2.2); room(a.room); }, null, seated + 0.95)
      .to(player, { light: 1, duration: 1.2 }, seated + 1.05)
      .call(() => { showSleeve(); playTrack(first, place); }, null, seated + 1.7)
      .call(() => { setView('playing'); S.busy = false; }, null, seated + 2.15);
  }

  // `then`: another disc is waiting. The player shuts either way, because the case goes home over it.
  function ejectTimeline(then) {
    // `way` is there before `tl`: gsap passes over a frame of whatever comes after something that is taken away while it goes through them all
    const c = cases[S.loaded], way = unpacking(c, () => { S.loaded = null; }, true), tl = gsap.timeline(), from = 0.35, home = 3.3, long = home - 0.05, visitor = !collection.belongs(c.album);
    song.stop(); clearTimeout(skipTimer); if (!(sleep.kind > 0)) sleep.off(); // this song or this disc was meant, and not the one that comes
    heard = false; forgetPlace(listener(), c.album);
    guest = null; trail = []; spent = false;
    S.hero = S.loaded;
    glide(tl, c, 'k', 1, 1.1); // it may be on the shelf
    glide(tl, S, 'part', S.part > 0.5 ? 1 : 0, 0.8);
    turnLid(tl, 1, 0.95, 0); turnLid(tl, 0, 0.95, home - 1.1 - player.waits[1]);
    for (const [, name, at] of TOUCHES) sound(tl, name, from + long * reaches(1 - at / UNPACKED));
    tl.call(() => { deck.pause(0.35); setView('loading'); player.display.idle(''); shoot('open', 2.4, 'power2.inOut'); }, null, 0)
      .to(player, { speed: 0, light: 0, duration: 0.7, ease: 'power2.out' }, 0)
      .to(way, { time: 0, duration: long, ease: steady, onComplete: () => way.kill() }, from);
    if (!then) tl.call(() => { deck.clear(); idleText(); }, null, home - 0.2);
    glide(tl, S, 'part', 0, then ? 1 : 1.4, then ? home - 0.3 : home);
    // a visitor has no place on the shelf to go back to, and a disc that isn't shown now neither, so it goes out by the side
    if (visitor && !inRoom()) tl.to(c, { away: 5, duration: 0.7, ease: 'power2.in' }, home).call(() => { c.k = c.away = 0; seeOff(c.album); }, null, home + 0.7);
    else { glide(tl, c, 'k', 0, 1.3, home); if (visitor) tl.call(() => seeOff(c.album), null, home + 1.3); } // in a room it goes back among the others first
    if (then) return tl.call(then, null, home + 0.75);
    return tl.call(() => { shoot('browse', 1.5); room(null, 1.7); }, null, home - 0.15)
      .call(() => setView('browse'), null, home + 0.85)
      .call(() => { S.hero = null; S.busy = false; showShelf(); seeOff(c.album); }, null, home + 1.4);
  }

  let running = null;
  const waiting = []; // for the shelf to be there
  function run(tl) {
    running = tl; if (calm) tl.timeScale(3); else if (inRoom()) tl.timeScale(1.5); // there it is one thing of many, and no camera goes along
    tl.vars.room = inRoom();
    if (glass.now.away || document.hidden) setTimeout(finish); // a window that is closed or hidden draws no frames, so it would never get there
    tl.eventCallback('onUpdate', () => {
      tl.data = tl.data.filter(({ name, at }) => !deck.sounds.due(name, (at - tl.time()) / tl.timeScale()));
      for (const t of gsap.getTweensOf([stage.view, stage.bg.uR])) t.timeScale(tl.timeScale()); // the camera and the light keep up with it, or the words would be there before there is room for them
    });
    tl.eventCallback('onComplete', () => { gsap.killTweensOf(tl); if (running === tl) running = null; });
  }

  const hurry = () => { if (running) gsap.to(running, { timeScale: 3.2, duration: 0.4, overwrite: true }); }; // for somebody who has seen it before

  // Done once nothing is under way any more, which is sooner than it would have been. In a room it can be seen, so whoever wants something else there waits for this first.
  async function calmed() { for (let was = null; S.busy;) { if (running !== was) { was = running; hurry(); } await new Promise((ok) => setTimeout(ok, 40)); } }

  // For what a page asks: nobody sees what is under way behind it, so that is over at once. A disc that is still being made ready goes in first.
  let after = null;
  function soon(job) { finish(); if (sweeping()) atOnce(); next = null; if (S.busy) after = job; else job(); }
  function goOn() { const job = after; after = null; if (job) soon(job); }
  // Jump to the end of whatever is under way, for when the shelf itself is about to change. Nothing is heard of what is left out.
  function finish() { for (let n = 0; running && n < 3; n++) { running.data = []; running.progress(1); } halt(); }
  function halt() { for (const o of [S, aside, ...cases]) { o.was = o.part ?? o.much ?? o.k; o.pace = 0; } } // what was put somewhere at once isn't on its way there

  async function load(i) {
    const c = cases[i];
    if (S.busy || !c || waits(() => load(cases.indexOf(c)))) return;
    if (S.loaded !== i && !canPlay(c.album)) { asked = null; void look(); return ask.say(whyNot(c.album)); } // it may be back by the next press
    const a = c.album, chosen = c.start;
    deck.unlock();
    c.start = undefined;
    if (S.loaded === i) { openPlayer(); if (chosen !== undefined) playTrack(chosen); return; }
    const back = chosen === undefined && !a.radio ? placeOf(listener(), a) : null; // the disc as a whole goes on where it was
    // Shuffled, one that wasn't left anywhere begins anywhere. A radio begins with the song it was asked for.
    const first = back?.n ?? chosen ?? (cd.now.shuffle && !a.radio ? anyOf(a) : 0);
    S.busy = true; asked = a;
    putIn(a);
    focus(i);
    setView('loading');
    player.display.idle('GETTING READY');
    resolveAhead(a, a.tracks[first]);
    wantScans(c);
    turns.hurry(c); await prepare(c, FULL); turns.hurry(null);
    if (cases.includes(c)) { c.unpack(); await stage.ready(c.group); } // or the sequence would stop for it halfway
    if (S.hero === null && S.part) { if (awaited && !covered()) await clothed(); awaited = 0; await hasten(); }
    while (far()) await new Promise((ok) => waiting.push(ok)); // or on its way from far
    if (!cases.includes(c)) { S.busy = false; if (S.loaded === null) idleText(); else nameTrack(); setView(shot); return goOn(); } // taken off the shelf meanwhile, so all is as it was
    overtake();
    const insert = () => { if (cases.includes(c)) run(insertTimeline(c, first, back?.at, back?.done)); else { empty(); S.hero = null; S.busy = false; } }; // it may have been taken off the shelf while the other one came out
    if (S.loaded === null) insert(); else run(ejectTimeline(insert));
    goOn();
  }
  // A sequence owns the scene: nothing from an earlier move may keep pulling on it.
  // The shelf is still coming in, and somebody can't wait.
  let closing = null;
  function hasten() { if (!closing?.isActive()) { gsap.killTweensOf(S); closing = glide(gsap.timeline(), S, 'part', 0, 0.6); } return closing; }
  let gliding = null; // the way to the shelf or back to the player, which can be turned round at any moment
  function settleTweens() { gliding?.kill(); gliding = null; gsap.killTweensOf([S, player, stage.view, stage.bg.uR]); stage.bg.uR.value = 2.1; }
  // When a disc is in, only the light of the player is still on its way up. That goes with all of its sequence: with the light alone taken out, gsap goes through its end once more, which says that nothing is under way.
  function overtake() { running?.kill(); running = null; settleTweens(); }
  function eject() { if (S.busy || S.loaded === null || waits(eject)) return; S.busy = true; asked = null; overtake(); focus(S.loaded); run(ejectTimeline()); }

  function slide(k, part) {
    gliding?.kill(); gliding = gsap.timeline();
    glide(gliding, cases[S.loaded], 'k', k, 1.4); glide(gliding, S, 'part', part, 1.5); gsap.killTweensOf(S);
  }
  function openShelf() {
    if (S.busy || S.loaded === null) return;
    focus(S.loaded); if (S.part > 0.999) { S.cursor = S.aim = S.loaded; S.vel = 0; } // while the shelf is out of sight
    setView('browse'); shoot('browse', 1.5);
    slide(0, 0); showShelf();
  }
  function openPlayer() {
    if (waits(openPlayer) || S.loaded === null) return;
    openAt(S.hero = S.loaded); cases[S.loaded].hero = REST; focus(S.loaded);
    setView('playing'); shoot('playing', 1.6);
    slide(1, 1);
  }

  // Somebody chose a disc on the page over the shelf, which is closing. It comes in from where they were, but only the last bit of the way.
  function bring(a) {
    const i = catalog.indexOf(a), hidden = covered();
    if (i < 0) return;
    if (document.body.dataset.view === 'playing') { openShelf(); if (hidden) { gliding.progress(1); halt(); stand(); } }
    if (hidden) { S.cursor = S.aim = i + (calm ? 0 : gsap.utils.clamp(-3, 3, S.cursor - i)); S.vel = 0; S.stand = null; }
    focus(i);
  }

  // That disc goes into the player, and the song with that number is the first one.
  function insert(a, track) { soon(() => { const i = catalog.indexOf(a); if (i < 0) return; cases[i].start = track; if (covered() || document.hidden) { S.cursor = S.aim = i; S.vel = 0; S.stand = null; } load(i); }); }

  // ---------- playback ----------
  const GOING_ON = 'Going on where you left off';
  let since = '', quiet = 0; // what it says for a while when there is nothing else to say
  const note = (text) => cd.set({ note: text || since, over: song.over });
  const song = new Song(deck, { note, gaveUp }, undefined, levelFor);
  // The music ends by itself. What it stands at then stays: the disc, the line, and with shuffle on what was drawn.
  const sleep = new Sleep(deck, {
    last: (kind) => S.loaded !== null && !S.busy && (kind === 'song' || cd.now.repeat === 'one' || further(false) === null), // a disc that stays with one song has no other end
    coming: () => S.busy || (S.loaded !== null && !spent && !song.waiting && (deck.meant || (!deck.current && (!song.over || !!skipTimer)))), // the next song loads, or another is tried, or will be in a moment
    shows: (kind, left) => { night.set({ kind, left }); player.display.sleep(left); },
    turned: (slowly) => { tellState(); if (slowly) tellOf('Getting quieter. Play keeps the music on'); },
    done: () => {
      night.set({ nights: night.now.nights + 1 });
      if (song.waiting) song.hush();
      if (S.loaded === null || S.busy) return;
      ended = S.playing; if (heardOut() && !following()) over();
      tellState();
    },
  });
  let ended = null; // the song that played as it did. If that was over with it, what comes next is what play goes on with
  const heardOut = () => ended !== null && ended === S.playing && (deck.el.ended || deck.el.duration - deck.el.currentTime < 1.5);
  function over() { spent = true; heard = false; forgetPlace(listener(), inside()); note('End of disc. Press eject to pick another.'); } // heard to its end
  let failures = 0, skipTimer = 0; // songs in a row that nothing would play
  const failed = new Set(); // and which, since one last did: none of them is tried again by itself, so a repeated disc doesn't go round for ever

  // What plays is the song itself and not a number: a burned disc can be written again meanwhile.
  const playing = () => S.playing ?? inside().tracks[S.track];
  const isSong = (a) => (b) => b.yt[0] === a.yt[0], isOn = (t) => inside().tracks.some(isSong(t));
  const trackLength = () => (Number.isFinite(deck.el.duration) ? deck.el.duration : playing().ms / 1000);
  // Have the server find a song's audio before it is needed.
  let ahead = '';
  function resolveAhead(a, track) {
    const id = track && uploadsOf(a, track)[0];
    if (id && id !== ahead && !isHere(`/api/stream/${id}`)) fetch(at(`/api/stream/${ahead = id}?preload`), { priority: 'low' }).catch(() => {});
  }
  // ---------- what comes next ----------
  let mix = null; // with shuffle on, the order drawn for the disc in the player
  let guest = null, trail = []; // what plays, if it is from the line (lib/line.ts), and those that did before it since the disc was heard
  let spent = false; // all has been heard, and whatever is put in line now begins at once
  // The song of the disc where the player is, which isn't what plays while that is from the line.
  const discSong = () => (guest ? inside().tracks[S.track] : playing());
  const onDisc = () => { const t = discSong(); return !!t && isOn(t); };
  function shuffled() {
    if (!cd.now.shuffle) return null;
    const a = inside(), keys = keysOf(a.tracks);
    if (mix?.disc !== a) mix = { disc: a, order: new Order(keys, onDisc() ? keys[S.track] : null) };
    mix.order.sync(keys);
    return mix.order;
  }
  function anyOf(a) {
    const can = [...a.tracks.keys()].filter((n) => link.now.up || songHere(a, a.tracks[n]));
    return can[Math.floor(Math.random() * can.length)] ?? 0;
  }
  // The song after this one in the order they are played in, by its number, or null at the end. `round`: and then it begins again.
  function further(round) {
    const { tracks } = inside(), drawn = shuffled();
    if (!drawn) return S.track + 1 < tracks.length ? S.track + 1 : round && tracks.length ? 0 : null;
    const key = drawn.next(round);
    return key === null ? null : keysOf(tracks).indexOf(key);
  }
  // The first in line that can be heard now: without the server, what isn't here waits.
  const nextInLine = () => inLine().find((w) => link.now.up || (w.song ? songHere(w.album, w.song) : canPlay(w.album)));
  // What comes after this one. This is the one place that says so: `entry` is a song from the line, `changer` a disc
  // from it that goes in now, `n` a song of the disc by its number, and null the end. `asked`: somebody wants the next one.
  function following(asked) {
    const head = nextInLine();
    if (head?.song) return { entry: head };
    // A song that was taken off the disc while it played is not repeated.
    if (!asked && cd.now.repeat === 'one' && onDisc()) return { n: S.track };
    const n = further(cd.now.repeat === 'disc' && !head); // a disc that waits goes in rather than this one going round
    return n !== null ? { n } : head ? { changer: head } : null;
  }
  // the record and the song that is, where it is a song
  const songOf = (next) => (next?.entry ? [next.entry.album, next.entry.song] : [inside(), next && !next.changer ? inside().tracks[next.n] : undefined]);
  function go(next) {
    if (next.entry) startGuest(next.entry);
    else if (next.changer) change(next.changer);
    else startTrack(next.n);
  }
  // The disc in the player is over and another was asked for after it, so that one goes in, the way a changer does.
  function change(w) {
    const id = idOf(w.album), a = collection.discs.find((d) => idOf(d) === id) ?? collection.lend(w.album, cases[S.focus]?.album, inside());
    leave(w.key);
    mix = null;
    const first = cd.now.shuffle && !a.radio ? anyOf(a) : 0;
    if (a === inside()) playTrack(first); // the same one again
    else insert(collection.reveal(a), first);
  }
  // how many are still to come on the disc, with the one where it is
  const left = () => (shuffled() ? shuffled().ahead.length + 1 : inside().tracks.length - S.track);
  // The songs of that disc still to come, by their numbers in the order they are played in: the first `most`, and how many there are. `again`: the one it stays with. Null while there is no disc.
  function toCome(most) {
    if (S.loaded === null || !S.playing) return null;
    const { tracks } = inside(), { repeat } = cd.now, drawn = shuffled(), round = repeat === 'disc' && !inLine().some((w) => !w.song && canPlay(w.album)); // as following() has it: a disc that waits goes in rather than this one going round
    const again = repeat === 'one' && onDisc() ? discSong().title : '';
    if (!drawn) { const all = round ? tracks.length : Math.max(0, tracks.length - S.track - 1); return { all, again, first: Array.from({ length: Math.min(most, all) }, (_, n) => (S.track + 1 + n) % tracks.length) }; }
    const all = drawn.upcoming(round), at = new Map(keysOf(tracks).map((k, n) => [k, n]));
    return { all: all.length, again, first: all.slice(0, most).map((k) => at.get(k)) };
  }
  // the number of what plays on the disc in the player, or -1 if it isn't on it
  function number() {
    const t = playing();
    if (!guest) return isOn(t) ? S.track : -1;
    return idOf(guest.album) === idOf(inside()) ? inside().tracks.findIndex(isSong(t)) : -1;
  }
  const nameTrack = () => { const n = number(); player.display.track(`${n < 0 ? '--' : String(n + 1).padStart(2, '0')} ${playing().title}`); };
  function startTrack(n, from, skipped) { // `skipped`: the one before it never played
    const a = inside(), t = a.tracks[n] ?? a.tracks[0]; // it may have lost songs on its way in
    guest = null; trail = [];
    S.track = a.tracks.indexOf(t); S.playing = t;
    shuffled()?.go(keysOf(a.tracks)[S.track], skipped);
    heard = false;
    begin(a, t, from);
  }
  // A song out of the line. The disc stays where it is, and what was said of its place with it.
  function startGuest(w) {
    if (guest) trail.push(guest);
    guest = w; S.playing = w.song;
    if (idOf(w.album) === idOf(inside())) { const n = inside().tracks.findIndex(isSong(w.song)); if (n >= 0) shuffled()?.took(keysOf(inside().tracks)[n]); }
    begin(w.album, w.song);
    leave(w.key); // only now: from here on something else comes next, and this one has to be on its way first
  }
  function begin(a, t, from) {
    clearTimeout(skipTimer); if (sleep.ending) sleep.off();
    spent = false; sounded = false; ended = null; by = listener();
    clearTimeout(quiet); since = from === undefined ? '' : GOING_ON;
    nameTrack();
    showTrack();
    showOutside(a, t);
    hear(a, t);
    song.start(a, t, from);
  }
  let onLock = null; // the cover on the lock screen
  async function showOutside(a, t) {
    const from = recordOf(a, t), next = from.art ? await source(from.art) : null;
    if (t !== S.playing || !inside()) return next?.free(); // the next song came first
    outside.tell({ song: { title: t.title, artist: t.by ?? a.artist, album: from.title ?? a.title, artwork: next ? [{ src: new URL(next.src, location.href).href, sizes: '1024x1024' }] : [] } });
    onLock?.free(); onLock = next;
  }
  // A track somebody asked for, rather than the next one coming up.
  function playTrack(n, from) { failures = 0; failed.clear(); startTrack(n, from); }

  // ---------- the place ----------
  // Where this disc is, for when the app is closed with it in the player. Only a song that has been heard counts,
  // or one that is still loading, or that nothing plays, would take the place of where somebody really was.
  let heard = false, by = ''; // and who asked for it
  let sounded = false; // it has been heard since somebody last asked for it
  function remember() {
    const a = inside();
    if (S.loaded === null || S.busy || !heard || by !== listener() || a.radio || collection.visitors.includes(a)) return;
    const done = shuffled()?.done(); // a shuffled disc: what has been played of it
    const next = cd.now.repeat === 'one' && onDisc() ? S.track : further(cd.now.repeat === 'disc');
    if (!guest && isOn(playing()) && !heardOut()) keepPlace(by, a, S.track, deck.place, done);
    else if (next !== null) keepPlace(by, a, next, 0, done); // it was taken off the disc or heard to its end, or the line has its turn: what the disc goes on with
    else forgetPlace(by, a);
  }
  setInterval(remember, 5000);
  addEventListener('pagehide', remember);
  document.addEventListener('visibilitychange', () => { if (document.hidden) remember(); });
  function gaveUp() {
    const a = inside(), away = !link.now.up, keys = keysOf(a.tracks), drawn = shuffled(), was = guest;
    failed.add(playing()); skipTimer = 0;
    const rest = (round) => { const all = [...a.tracks.keys()]; return drawn ? drawn.upcoming(round).map((k) => keys.indexOf(k)) : all.slice(S.track + 1).concat(round ? all.slice(0, S.track + 1) : []); };
    // without the server, the next one that is here
    const another = (round) => rest(round).find((n) => !failed.has(a.tracks[n]) && (!away || songHere(a, a.tracks[n])));
    const after = () => {
      const head = nextInLine();
      // A song that is to be repeated isn't traded for another.
      const n = cd.now.repeat === 'one' ? (was && onDisc() ? S.track : undefined) : another(cd.now.repeat === 'disc');
      return head?.song ? { entry: head } : n !== undefined ? { n } : head ? { changer: head } : null;
    };
    const next = after();
    const on = (why) => { note(why); skipTimer = setTimeout(() => { skipTimer = 0; const next = after(); if (next?.n !== undefined) startTrack(next.n, undefined, !was); else if (next) go(next); }, 1600); };
    // halfway a song is no time to skip it. Without the server, though, only one that was playing has been cut off.
    if (deck.el.currentTime > 0 && (sounded || !away)) note('The music was cut off. Press play to go on from here.');
    else if (away && !next) song.wait();
    // the disc was to be the last thing heard, and nothing else on it can be
    else if (sleep.kind === 'disc' && another(false) === undefined) { note(away ? 'This track isn’t on this device.' : 'This track won’t play here.'); sleep.stop(); }
    else if (away) on('This track isn’t on this device. Skipping…');
    else if (++failures >= 3) note('YouTube isn’t giving us audio right now. Press play to try again.');
    else if (!next) note('This track won’t play here. Choose another track or disc.');
    else on('This track won’t play here. Skipping…');
  }
  function skip(d) {
    if (d < 0 && deck.place > 3) return awake(0);
    if (deck.el.ended) sleep.wake(); else awake(); // one that was over before it was quiet would go on to the next by itself, and this to the one after that
    const { tracks } = inside(), drawn = shuffled();
    if (d > 0) {
      const next = following(true);
      if (next?.entry || next?.changer) { failures = 0; failed.clear(); return go(next); }
      if (!tracks.length) return;
      return playTrack(guest && cd.now.repeat === 'one' ? S.track : further(true));
    }
    if (guest) return leaveGuest();
    if (!tracks.length) return;
    if (!drawn) return playTrack(((isOn(playing()) ? S.track : S.track + 1) - 1 + tracks.length) % tracks.length);
    const key = drawn.back(); // shuffled, the song that was heard before, whichever number it has
    if (key === null) deck.el.currentTime = 0;
    else playTrack(keysOf(tracks).indexOf(key));
  }
  // Back from a song out of the line is the one from the line before it, or else where the disc was. It is next again.
  function leaveGuest() {
    if (!trail.length && !inside().tracks.length) return; // the disc was emptied, so there is nothing to go back to
    const w = guest, before = trail.pop();
    failures = 0; failed.clear(); guest = null;
    if (before) startGuest(before); else startTrack(S.track);
    putBack(w);
  }
  function toggle() {
    if (deck.on) return deck.pause();
    if (song.waiting) return song.hush();
    sleep.wake();
    if (heardOut()) { const next = following(); if (next) return go(next); deck.el.currentTime = 0; }
    if (song.over) { failures = 0; failed.clear(); clearTimeout(skipTimer); }
    sounded = false;
    song.resume();
  }
  // It was getting quieter, and somebody does something that says they still listen. `to`: they want to hear it from there.
  function awake(to) { const { ending } = sleep, back = sleep.wake() && ending; if (to !== undefined) deck.el.currentTime = to; if (back) song.resume(); }
  // Somebody asks for a disc, or for a song of it. The one that is in already just plays on.
  function asksFor(a, track) { if (a && a === inside() && track === undefined) awake(); else sleep.wake(); }
  function choose(i) { if (cases[i]) asksFor(cases[i].album, cases[i].start); load(i); }
  function doze() {
    const was = sleep.ending; sleep.press(inside().radio);
    if (was) song.resume();
    const { kind } = sleep; report(`SLEEP ${String(kind).toUpperCase()}`, SLEEPING[kind].replace(':', ''));
  }
  // Shuffle or repeat was changed, and so what comes next may be another song. The one that plays goes on.
  function setModes(change) {
    cd.set(change); keepModes(cd.now);
    if ('shuffle' in change) mix = null; // turned on, it is drawn anew, from this song
    const { shuffle, repeat } = cd.now;
    player.display.modes(shuffle, repeat);
    if ('shuffle' in change) report(shuffle ? 'SHUFFLE' : 'SHUFFLE OFF', shuffle ? 'Shuffle on' : 'Shuffle off');
    else report({ off: 'REPEAT OFF', disc: 'REPEAT', one: 'REPEAT 1' }[repeat], { off: 'Repeat off', disc: 'Repeating the disc', one: 'Repeating this song' }[repeat]);
    if (!S.playing) return;
    lookAhead();
    cd.set({ left: left() });
    remember();
  }
  // Something else may come next than a moment ago, and the deck is told.
  function lookAhead() {
    const [a, t] = songOf(following());
    if (!deck.el.ended) song.follow(a, t); // one that has ended is being heard out, and what follows is asked for when that is over
    resolveAhead(a, t);
  }
  followLine(() => {
    if (S.loaded === null || S.busy || !S.playing) return;
    const next = spent && !deck.playing ? following() : null;
    if (next) go(next); else lookAhead();
  });
  const act = { prev: () => skip(-1), next: () => skip(1), play: toggle, eject, sleep: doze, shuffle: () => setModes({ shuffle: !cd.now.shuffle }), repeat: () => setModes({ repeat: AFTER[cd.now.repeat] }) };
  // the keys on the player, on screen, on the keyboard and on the lock screen all end up here
  const press = (k) => { if (S.loaded === null || S.busy) return; if (k !== 'sleep') player.press(k); act[k](); }; // the music answers, or the lid, so the key itself is silent. The players have none for sleep

  deck.addEventListener('ended', () => {
    if (S.loaded === null || S.busy || sleep.ending || sleep.end()) return;
    const next = following();
    if (next) go(next); else over();
  });
  // The song is near its end, so the next one is buffered, to follow without a gap. Not sooner: somebody who skips would have asked for it in vain.
  deck.addEventListener('near', () => { const [a, t] = S.loaded === null || S.busy ? [] : songOf(following()); if (t) song.prepare(a, t); });
  deck.addEventListener('waiting', () => note('Loading…'));
  deck.addEventListener('playing', () => {
    if (S.loaded === null) return;
    failures = 0; failed.clear(); spent = false;
    if (song.cued) played(guest?.album ?? inside(), S.playing);
    heard ||= song.cued; sounded ||= song.cued;
    note('');
    if (since) { clearTimeout(quiet); quiet = setTimeout(() => { since = ''; if (cd.now.note === GOING_ON) note(''); }, 5000); }
    resolveAhead(...songOf(following()));
  });
  deck.addEventListener('blocked', () => note('Tap play to start the music.'));
  function tellState() {
    const on = deck.playing && !sleep.ending; // while that gets quieter every key says play, and has the music go on
    document.body.dataset.playing = on;
    player.pauseGlyph.visible = on; player.playGlyph.visible = !on;
    outside.tell({ state: on ? 'playing' : S.loaded !== null ? 'paused' : 'none' });
    if (S.loaded !== null) tellPosition();
    if (!deck.playing) remember();
    if (!S.busy && S.loaded !== null) gsap.to(player, { speed: deck.playing ? 5.2 : 0, light: deck.playing ? 1 : 0.25, duration: 1.1, ease: 'power2.out', overwrite: 'auto' });
    cd.set({ playing: on, loaded: inside() });
  }
  deck.addEventListener('state', tellState);
  function tellPosition() {
    const duration = trackLength();
    if (duration) outside.tell({ place: { duration, position: Math.min(deck.place, duration) } });
  }
  function setVolume(v) { deck.setVolume(v); cd.set({ volume: v }); keepVolume(v); }
  // What a key changed is shown on the player for a moment, and told to a screen reader once the key is let be.
  let telling = 0;
  function report(shown, said) { player.display.flash(shown); tellOf(said); }
  function tellOf(said) { clearTimeout(telling); cd.set({ said: '' }); telling = setTimeout(() => cd.set({ said }), 300); }
  function toVolume(v) { setVolume(v); const n = Math.round(v * 100); report(v ? `VOL ${n}` : 'MUTE', v ? `Volume ${n}%` : 'Muted'); }
  function jump(by) {
    if (S.loaded === null || S.busy) return;
    seekTo(deck.place + by);
    const at = Math.round(deck.el.currentTime), time = `${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')}`;
    report(time, `At ${time}`);
  }
  const seekTo = (t) => { if (S.loaded === null || S.busy) return; awake(Math.max(0, Math.min(trackLength(), t))); tellPosition(); };
  const outside = soundOf({
    play: () => deck.on || song.waiting || press('play'), pause: () => (deck.on || song.waiting) && press('play'), previoustrack: () => press('prev'), nexttrack: () => press('next'),
    seekbackward: (d) => seekTo(deck.place - (d.seekOffset ?? 10)), seekforward: (d) => seekTo(deck.place + (d.seekOffset ?? 10)), seekto: (d) => seekTo(d.seekTime),
  });

  // ---------- what the page shows ----------
  const coverOf = (a) => a.art ?? `/art/${a.slug}.jpg`;
  const KINDS = ['disc', 'back', 'tray', 'booklet'];

  function idleText() { player.display.idle('INSERT DISC'); }
  // What players like this said when they were switched on. A name that doesn't fit, or that the dots have no letters for, is left out.
  function greet(name) {
    if (S.loaded !== null || S.busy) return;
    const hello = `HELLO ${name.split(' ')[0]}`;
    player.display.idle(/^[\p{Script=Latin}\s]+$/u.test(hello) && columns(hello).length <= COLS ? hello : 'HELLO');
    setTimeout(() => { if (S.loaded === null && !S.busy) idleText(); }, 3500);
  }
  // The shelf opens on the disc that was in front last time, or in the middle.
  const FRONT = 'seedee.front', idOf = (a) => a.id ?? a.slug;
  function remembered() { const id = localStorage.getItem(FRONT), i = catalog.findIndex((a) => idOf(a) === id); return i < 0 ? Math.max(0, (catalog.length - 1) >> 1) : i; }
  function showShelf() { cd.set({ front: cases[S.focus]?.album ?? null, first: S.focus <= 0, last: S.focus >= cases.length - 1, loaded: inside() }); }
  function showScans() { const { scans } = cases[S.loaded]; cd.set({ scans: Object.fromEntries(KINDS.filter((k) => scans[k]).map((k) => [k, scans[k]])) }); }
  function showSleeve() { cd.set({ sleeve: inside() }); showScans(); }
  function showTrack() { cd.set({ track: number(), song: S.playing, elsewhere: guest?.album ?? null, songs: inside().tracks.length, left: left(), over: false }); showShelf(); }
  // Where the song that plays is now. If it was taken off, what comes next is what came after it.
  function renumber(before) {
    const a = inside(), t = guest ? before[S.track] : S.playing;
    if (!S.playing || !t) return; // it isn't playing yet
    let at = a.tracks.findIndex(isSong(t));
    if (at >= 0) S.track = at;
    else { const was = before.findIndex(isSong(t)); S.track = before.slice(0, was < 0 ? S.track + 1 : was).filter(isOn).length - 1; }
    if (!S.busy) { nameTrack(); if (a.room !== lit) room(a.room); } // or the player is busy with another disc
    lookAhead();
    cd.set({ track: number(), songs: a.tracks.length, left: left() });
    remember(); // the place goes by the song's number, which may be another one now
  }

  // Each disc that comes to the front is heard, if somebody moves the shelf. What the app moves by itself with focus() is silent.
  let byHand = false, facing = 0, passed = 0; // the disc last heard, and when
  // the disc in front, or the next one on the way
  const nearest = () => (drag.free || S.held !== null ? Math.round(S.cursor) : S.focus > S.cursor ? Math.min(S.focus, Math.floor(S.cursor) + 1) : Math.max(S.focus, Math.ceil(S.cursor) - 1));
  function leafTo(i) { if (!byHand) facing = nearest(); focus(i); byHand = true; }
  function swish(now) {
    const n = nearest();
    if (n !== facing) { deck.browse(1 - Math.min(1, (now - passed) / 500)); facing = n; passed = now; }
    if (!drag.free && S.held === null && S.cursor === S.focus) byHand = false; // it is there
  }
  // Far away on the shelf, for the slider and for a letter that is typed.
  function leaf(i) { const a = catalog[i]; if (!a || waits(() => leaf(catalog.indexOf(a)))) return; leafTo(i); if (Math.abs(S.focus - S.cursor) > 6) S.leap = true; }
  // The hand on the slider is at this place, which may be between two discs. Says whether the shelf goes along.
  function pull(to) {
    if (document.body.dataset.view !== 'browse' || away() || !catalog.length) return false;
    if (S.held === null) { drag.free = false; if (!byHand) facing = nearest(); byHand = true; clearTimeout(rest); }
    S.held = gsap.utils.clamp(0, catalog.length - 1, to); if (sweeping()) hasty();
    return true;
  }
  function release() {
    if (S.held === null) return;
    const i = Math.round(S.held);
    if (due) { due.front = catalog[i]; S.held = null; } else { leafTo(i); if (Math.abs(S.focus - S.cursor) > 6) S.leap = true; }
  }
  // Meanwhile the disc at the hand is told, as often as it can be read. Covers come where the hand slows down, not for all it passes.
  let told = 0, clad = -1;
  function attend(now) {
    const n = Math.round(S.held), since = now - told;
    if (n !== S.focus && since > 50) { const slow = Math.abs(n - S.focus) / since < 0.012; S.focus = n; told = now; showShelf(); if (slow) dress(clad = n); }
    else if (n === S.focus && n !== clad && since > 120) dress(clad = n);
  }
  let rest = 0, settled = false;
  const whole = (c) => { if (c?.px === HALF && c.album.kind !== 'Mix') fetchAhead(coverOf(c.album)); }; // the whole cover of the disc in front is at hand for when it is taken off the shelf
  function focus(i) {
    S.focus = Math.max(0, Math.min(cases.length - 1, i)); S.held = null; clad = -1;
    drag.free = byHand = false;
    dress();
    // a disc that stays in front gets its scans, one that is passing by doesn't
    const c = cases[S.focus];
    if (c && settled && !collection.visitors.includes(c.album)) localStorage.setItem(FRONT, idOf(c.album));
    clearTimeout(rest); rest = setTimeout(() => { if (!c || cases[S.focus] !== c) return; if (!c.album.disc) wantScans(c); whole(c); }, 500);
    showShelf();
  }

  // What moves along the shelf and the disc. The keys that count on every page are in lib/keys.ts.
  addEventListener('keydown', (e) => {
    const v = document.body.dataset.view, onRange = e.target.type === 'range', onButton = e.target.tagName === 'BUTTON' || e.target.tagName === 'A';
    if (sheetOpen() || (home() && e.target.closest?.('input:not([type=range]), textarea, select, [contenteditable]'))) return; // there the search is on the same page, and what is typed into it is for nobody else
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (S.busy && !onButton && !onRange && e.key === 'Enter') { e.preventDefault(); hurry(); return; }
    if (v === 'browse') {
      if (onRange && e.key.startsWith('Arrow')) return; // the slider's own
      if (e.key === 'ArrowLeft') leafTo(S.focus - 1);
      else if (e.key === 'ArrowRight') leafTo(S.focus + 1);
      else if (e.key === 'Enter' && !onButton) choose(S.focus);
    } else if (v === 'playing') {
      if (e.key === 'Escape') { if (!home()) openShelf(); } // there it is the way back, and that ends here
      else if (e.key === 'ArrowLeft' && !onRange && !e.shiftKey) press('prev'); // with Shift it isn't meant for another song
      else if (e.key === 'ArrowRight' && !onRange && !e.shiftKey) press('next');
    }
  });

  // ---------- discs coming and going ----------
  const stir = () => stage.stir();
  let stands = false; // whether there are cases yet. What happens to the collection before that is in it when they are made
  let stood = []; // the discs as they stand by now, another list whenever they stand otherwise
  // Put the cases in the collection's order. What is in front, out or playing stays so.
  function arrange() {
    const [front, out, playing] = [S.focus, S.hero, S.loaded].map((i) => cases[i]), of = new Map(cases.map((c) => [c.album, c])), before = cases.map((c, i) => [c, i - S.cursor + c.slip]);
    cases.splice(0, cases.length, ...catalog.map((a) => of.get(a) ?? new Case(a, stir))); stood = [...catalog];
    const place = (c) => { const i = cases.indexOf(c); return i < 0 ? null : i; };
    S.hero = place(out); S.loaded = place(playing); S.stand = null;
    const by = (place(front) ?? S.focus) - S.focus; S.cursor += by; S.aim += by; // it goes on to where it was going
    // they close up, or make room, but only a shelf that is sorted another way changes places, and that isn't seen
    const here = before.filter(([c]) => cases.includes(c)), sorted = here.some(([c], n) => n && cases.indexOf(c) < cases.indexOf(here[n - 1][0]));
    for (const [c, d] of here) if (sorted) c.slip = c.drift = 0; else c.slip = d - (cases.indexOf(c) - S.cursor);
    if (sorted) openAt(S.hero ?? S.focus + by);
    if (here.length) cases.forEach((c, i) => { if (!here.some(([o]) => o === c)) { c.above = 2.4; c.side = cases[i - 1]?.side ?? -1; } }); // a new one comes down between them
    focus(S.focus + by);
  }
  // Others are shown, or in another order: the shelf goes out of sight, to both sides of the disc in front, and comes back as it is by then. It can be turned round at any moment.
  // What asks for a disc meanwhile waits until the shelf stands still (`next`), and makes it hurry.
  let due = null, next = null, moving = null, held = 0, dressed = false, stop = null; // `stop`: where the shelf stands meanwhile, if it was on a long way or in the hand on the slider
  const sweeping = () => !!(due || aside.much || aside.to), unseen = () => covered() || S.part > 0.999 || (calm && !S.busy);
  function hasty() { if (moving) gsap.to(moving, { timeScale: 2, duration: 0.2 }); }
  function waits(job) { if (sweeping()) { next = job; hasty(); return true; } }
  // It stands still there. What stands in for others on a long way goes to the side where it is seen.
  function keep(at) { if (!S.stand) return; order(at, inSight()); S.stand?.forEach((c, n) => { if (c) c.side = n < at ? -1 : 1; }); }
  function sweep(to, duration) { aside.to = to; moving?.kill(); moving = gsap.timeline(); glide(moving, aside, 'much', to, duration); if (next || S.held !== null) moving.timeScale(2); }
  // The new order, while nobody sees it.
  function put() {
    const { here, order } = due, chosen = S.held === null ? due.front : catalog[Math.round(S.held)], front = chosen ?? cases[S.focus]?.album, { discs } = collection, hand = S.held; due = null;
    cases.filter((c) => !catalog.includes(c.album)).forEach(drop);
    arrange();
    for (const c of cases) c.slip = c.drift = c.above = c.fall = 0;
    // what was in front stays there, or else the next one that is shown. In an order that says which come first, those are what somebody wants to see
    const after = discs.indexOf(front), first = here && !chosen && (order === 'year' || order === 'added' || ((order === 'played' || order === 'last') && discs.some((a) => collection[order][idOf(a)])));
    const i = catalog.includes(front) ? catalog.indexOf(front) : catalog.findIndex((a) => discs.indexOf(a) > after);
    focus(first ? 0 : !front ? remembered() : i < 0 ? Infinity : i);
    if (!S.busy) { S.cursor = S.aim = S.focus; S.vel = 0; }
    if (hand !== null && cases.length) { S.held = Math.min(hand, cases.length - 1); facing = S.focus; byHand = true; stop = S.focus; } else stop = null; // the hand on the slider has it still
    openAt(S.hero ?? S.focus); cd.set({ sweeps: false });
  }
  function atOnce() { if (due) put(); moving?.kill(); aside.much = aside.to = 0; halt(); settling = 4; }
  function stepAside(dt) {
    if (unseen() && (due || aside.much)) atOnce();
    else if (due && !aside.to && !S.busy && S.part === 0 && cases.every((c) => c.k === 0)) { if (!aside.much && !S.stand) openAt(S.focus); if (cases.length) sweep(1, 0.5); else aside.much = aside.to = 1; }
    else if (aside.to && aside.much > 0.999) {
      if (due) { put(); held = 0; dressed = false; void Promise.all(cases.slice(Math.max(0, S.focus - 3), S.focus + 4).map((c) => c.covered)).then(() => { dressed = true; }); }
      held += dt; if (dressed || held > 0.25 || next) { if (cases.length) sweep(0, 0.75); else atOnce(); } // with their covers on, if those are quick
    }
    if (next && !sweeping()) { const job = next; next = null; job(); }
  }
  collection.addEventListener('order', ({ detail }) => { if (!stands) return; due = { ...detail, front: due?.front, here: !detail.quiet && !covered() }; if (unseen()) atOnce(); else cd.set({ sweeps: true }); });
  // What changed is seen from the shelf itself: finishing a sequence can make a visitor leave, and then this runs within itself.
  let leaving = false;
  collection.addEventListener('change', ({ detail: { added } }) => {
    if (!stands) return;
    if (cases.length === catalog.length && cases.every((c) => catalog.includes(c.album))) { // a visitor that was added has another place now, and goes there as if somebody had sorted them
      if (cases.some((c, i) => c.album !== catalog[i])) { due ??= {}; if (unseen()) atOnce(); else cd.set({ sweeps: true }); }
      return;
    }
    if (!leaving) finish();
    if (sweeping()) atOnce();
    cases.filter((c) => !catalog.includes(c.album)).forEach(drop);
    arrange();
    if (added.length && added[0] === collection.newcomer) { focus(catalog.indexOf(added[0])); wantScans(cases[S.focus]); }
  });
  // A burned disc was written again. What is printed is printed anew, and if it is in the player the music goes on.
  collection.addEventListener('edit', ({ detail: { album, before } }) => {
    const c = cases.find((c) => c.album === album);
    if (!c?.group) return;
    const px = c.px || shelfPx();
    c.reprint(); c.px = 0; c.pending = null; prepare(c, px);
    if (inside() === album) renumber(before);
  });
  function seeOff(a) { if (cases[S.hero]?.album === a) S.hero = null; leaving = true; collection.leave(a); leaving = false; }
  // The shelf comes for the first time, as soon as all has its cover that can be seen of it: so many discs to each side. Somebody may leaf meanwhile.
  let awaited = 0;
  async function clothed() { if (!asleep()) dress(); for (let at = null; at !== S.focus;) { at = S.focus; await Promise.all(cases.slice(Math.max(0, at - awaited), at + awaited + 1).map((c) => c.covered)); } }
  async function rise(since) {
    const from = since + (calm ? 0 : 500), late = () => (from - performance.now()) / 1000;
    await clothed();
    if (!rest) rest = setTimeout(() => whole(cases[S.focus]), 500); // nobody chose the first one, but it is the likeliest to be taken
    if (S.part !== 1 || S.busy || S.loaded !== null) return; // somebody took a disc, and then it comes with that, or when that is ejected
    awaited = 0; openAt(S.focus);
    if (calm) { S.part = 0; halt(); } else gsap.to(S, { part: 0, duration: 2.2, delay: Math.max(0, late()), ease: 'power3.out' });
  }
  // The shelf again, at once, with nothing in the player.
  function empty() {
    heard = false; // it wasn't ejected, so where it was stays as it is
    song.stop(); clearTimeout(skipTimer); deck.clear(); settleTweens();
    S.loaded = asked = S.playing = mix = guest = null; trail = []; spent = false; S.part = 0; halt(); Object.assign(player, { speed: 0, light: 0 }); idleText(); room(null, 0.1);
    shot = 'browse'; stand(); setView('browse');
  }
  function drop(c) {
    const i = cases.indexOf(c);
    if (S.loaded === i) empty();
    if (S.hero === i) S.hero = null;
    c.strip(); settling = 4; // and its shadow
  }
  // Real scans take the place of the parts we printed, as the server finds them.
  function wantScans(c) {
    if (c.scans) return;
    const a = c.album, body = c.build(), here = () => c.group === body;
    c.scans = a.disc ? { disc: `/art/${a.slug}-disc.jpg` } : {}; // the starter disc has its scan with it
    if (a.kind === 'Mix') return; // there is only this one
    fetchScans(a, async (kind, url) => {
      if (c.scans[kind]) return;
      if (kind !== 'back') { const t = await texture(c, here, url).catch(() => null); if (!t || !here()) return void t?.dispose(); c.print(kind, t); }
      c.scans[kind] = url;
      if (cases[S.loaded] === c) showScans();
    }, here);
  }

  // In the app the window can be a small player, or closed away into the tray. Either way nobody sees the room.
  const asleep = () => glass.now.mini || glass.now.away;
  // A page lies over the shelf. One's own room as the start page does too, but there the discs are as much at hand as on the shelf, so only then nobody is by them (`away`).
  const covered = () => asleep() || !!document.getElementById('store')?.open, away = () => covered() && !(home() && !asleep());
  const inRoom = () => home() || (!!tenant && document.body.dataset.lounge === 'room'); // the player of a room shows what this one does (seen)
  // Whatever is shown, the disc in the player stands there, and one that is on its way there or back.
  let asked = null, hid = true;
  collection.stays = (a) => [S.loaded, S.hero].some((i) => cases[i]?.album === a) || asked === a;
  collection.seen = () => !away();
  collection.watched = () => S.busy || S.part <= 0.999 || covered();
  // ---------- pointer ----------
  const ray = new THREE.Raycaster();
  ray.layers.enableAll();
  const ptr = new THREE.Vector2(9, 9), struck = [], drag = { on: false, free: false, x: 0, moved: 0, v: 0 };
  let hover = -1, hoverKey = null, aimed = false;
  // the first of these that the pointer is on
  const under = (hits) => { struck.length = 0; return ray.intersectObjects(hits, false, struck)[0]?.object.userData; };
  const aim = (e) => { const [w, h] = size(); aimed = true; ptr.set((e.clientX / w) * 2 - 1, 1 - (e.clientY / h) * 2); };
  function pick() {
    hover = -1; hoverKey = null; aimed = false;
    if (S.busy || Math.abs(ptr.x) > 1) return;
    ray.setFromCamera(ptr, camera);
    if (S.loaded !== null && (hoverKey = (stage.art ? stage.keyAt(ptr) : under(player.hits)?.key) ?? null)) return;
    if (document.body.dataset.view === 'browse') hover = cases.indexOf(under(cases.filter((c) => c.group?.parent).map((c) => c.hit))?.case);
  }
  canvas.addEventListener('pointerdown', (e) => { if (e.button) return; /* it asks for the menu of a disc */ Object.assign(drag, { on: true, x: e.clientX, moved: 0, v: 0 }); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    aim(e);
    if (!drag.on || document.body.dataset.view !== 'browse') return;
    const dx = e.clientX - drag.x; drag.x = e.clientX; drag.moved += Math.abs(dx);
    if (drag.moved > 6) { if (!drag.free) { drag.free = byHand = true; facing = nearest(); } const d = -dx / Math.min(innerWidth * 0.16, 190); drag.v = drag.v * 0.6 + d * 0.4; S.cursor = gsap.utils.clamp(-0.4, cases.length - 0.6, S.cursor + d); }
  });
  const settle = () => { const v = drag.v; leafTo(Math.round(S.cursor + v * 7)); S.vel = v * 40; };
  canvas.addEventListener('pointerup', (e) => {
    if (!drag.on) return; drag.on = false;
    if (drag.free) return settle();
    aim(e);
    if (S.busy) return hurry();
    pick();
    if (hoverKey) press(hoverKey);
    else if (hover >= 0) hover === S.focus ? choose(hover) : leafTo(hover);
  });
  canvas.addEventListener('pointercancel', () => { drag.on = false; if (drag.free) settle(); });
  let wheel = 0;
  addEventListener('wheel', (e) => {
    if (sheetOpen() || home() /* which has a wheel of its own */ || document.body.dataset.view !== 'browse') return;
    wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(wheel) > 50) { leafTo(S.focus + Math.sign(wheel)); wheel = 0; }
  }, { passive: true });

  // ---------- pictures ----------
  const drawn = async (draw, a) => print(draw(a), () => drawn(draw, a));
  // `c` is the case it is for, and `here` says whether it still wants it. If it doesn't, there is none.
  const texture = async (c, here, url, square, px = Infinity) => { const image = await loadPicture(url, square, px); try { return await turns.take(c, here, () => upload(stage.renderer, print(image, () => texture(c, here, url, square, px)), px), image.much); } finally { image.data?.buffer.transfer?.(0); taken(image); } }; // if it didn't get to the card, its memory is free at once all the same (case.js)
  const turns = new Turns(stage.renderer.getContext(), (c) => { const i = cases.indexOf(c); return Math.min(Math.abs(i - S.focus), Math.abs(i - S.cursor)); });
  // Covers are fetched for the cases near the front, and let go again away from it, so a big collection
  // costs no more memory than a small one. On the shelf a cover is as big as the screen can show; the one
  // that comes out of it is needed whole.
  const LATER = 1500, NEAR = 9, FAR = 12, FULL = 1200, HALF = 600;
  const shelfPx = () => (stage.pixels(shots.browse(), 1.206, 1) > HALF * 1.1 ? FULL : HALF);
  function cover(c, px = shelfPx()) {
    const body = c.build(), here = () => c.group === body && c.px === px;
    if (c.px >= px) return c.covered;
    c.px = px;
    return c.covered = (c.album.kind === 'Mix' ? drawn(burnedCover, c.album) : texture(c, here, coverOf(c.album), true, px).catch((e) => { c.poor = !link.now.up; if (c.album.thumb) return texture(c, here, c.album.thumb, true, px); throw e; })).catch(() => (c.prints.cover ? null : coverTexture(c.album)))
      .then((t) => { if (t) { if (here()) c.print('cover', t); else t.dispose(); } });
  }
  function prepare(c, px) {
    const a = c.album, body = c.build(), here = () => c.group === body;
    if (a.disc || a.kind === 'Mix') c.pending ??= (a.disc ? texture(c, here, `/art/${a.slug}-disc.jpg`) : drawn(burnedDisc, a)).then((t) => { if (here()) c.print('disc', t); else t?.dispose(); }, () => {});
    return Promise.all([cover(c, px), c.pending]);
  }
  function shade() { for (const c of cases) c.fade(!canPlay(c.album)); }
  kept.follow(shade);
  link.follow(() => { shade(); if (link.now.up) { for (const c of cases) if (c.poor) { c.poor = false; c.px = 0; } dress(); } }); // some covers had to wait for the server
  function dress() {
    shade();
    if (cases[S.focus]) prepare(cases[S.focus]);
    for (let d = 1; d <= NEAR; d++) for (const c of [cases[S.focus - d], cases[S.focus + d]]) if (c) cover(c); // the nearest first
    cases.forEach((c, i) => {
      if (Math.abs(i - S.focus) > FAR && Math.abs(i - S.cursor) > FAR && !S.busy && i !== S.loaded && i !== S.hero && ![...S.stand?.values() ?? []].includes(c)) c.strip();
    });
  }
  canvas.addEventListener('webglcontextrestored', () => { arrived(); stage.look = null; wear(worn.now.look, worn.now.record); settling = 4; void turns.renew(cases.flatMap((c) => c.renew())); guess(); });

  // ---------- loop ----------
  let tenant = null; // who draws on the canvas while a page covers the room (lend)
  let swung = 0, goes = 0; // where the camera is on its way to and fro beside the player, and how fast it goes: with the music, and when that stops it comes to rest where it is
  let last = performance.now(), moved = gsap.globalTimeline.time(), slow = 0, settling = 4, breath = 0, tired = calm;
  // In pixels there are 15 pictures a second, or 30 while more goes on than a disc that turns. More would hardly look better, and cost a computer that
  // has to draw them by itself what it needs for other things: the whole window is put together again for each, which by now is most of the work. So between
  // two of them it rests, for a little less than those milliseconds, or each would come one too late.
  // A browser may then hand out one that was due before that, which is left out.
  let nap = 0, idle = 0, explained = false, loops = 0;
  const TURNS = 56, MOVES = 24;
  function loop() {
    const mine = ++loops, { renderer } = stage, art = stage.art && !tenant; nap = 0; clearTimeout(dozes); dozes = 0;
    renderer.setAnimationLoop(art ? null : beat);
    const next = () => requestAnimationFrame((now) => { if (mine !== loops) return; if (now - last < nap) return next(); tick(now); setTimeout(next, Math.max(0, now + nap - performance.now())); });
    if (art) next();
  }
  // Where nobody is at the window and the music plays on in it, every other picture of the screen will do. And where nothing at all has moved for a second, it is only looked at ten times a
  // second whether anything does by now: asking a browser for each of its pictures keeps it busy, even if nothing comes of it. Whatever somebody does wakes it at once.
  const ALONE_MS = 10_000, HALF_MS = 26, DOZE = 100;
  let dozes = 0, woke = false, touched = performance.now(), rested = 0;
  function beat(now) {
    if (woke) { woke = false; last = now - 16; }
    nap = deck.playing && !S.busy && !document.hasFocus() && now - touched > ALONE_MS ? HALF_MS : 0; if (now - last < nap && !stage.blank) return;
    stage.blank = false; tick(now); if (stage.art && !tenant) return;
    const quiet = idle > 0 && !deck.playing && !S.busy && S.held === null && !drag.on && !waiting.length && !wanted.size && gsap.globalTimeline.getChildren(false).every((t) => t.paused() || t.totalProgress() === 1); if (!quiet) rested = now;
    if (nothingDrawn || now - rested < 1000) return;
    stage.renderer.setAnimationLoop(null); dozes = setTimeout(up, DOZE);
  }
  const up = () => { clearTimeout(dozes); dozes = 0; woke = true; stage.renderer.setAnimationLoop(beat); };
  function wake() { rested = performance.now(); if (dozes) up(); }
  stage.wake = wake; deck.addEventListener('state', wake);
  for (const what of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart', 'focus']) addEventListener(what, () => { touched = performance.now(); wake(); }, { capture: true, passive: true });
  // Drawing by itself, all the way to the last pixel, which is asked for.
  const pace = new Pace(() => { const gl = stage.renderer.getContext(), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); done(); const t = performance.now(); stage.stir(); stage.render(); done(); return performance.now() - t; }, maybeProcessor(stage.renderer.getContext()) ? HINTED : LONG);
  const nothingDrawn = import.meta.env.DEV && window.__noDraw; // in tests, where nothing can be too slow
  // Until somebody chooses: pixels at once where the processor is known to draw, or where it was too slow before.
  function guess() { if (nothingDrawn || pixels.now.own || pixels.now.step > 1) return; if (byProcessor(stage.renderer.getContext())) suggest(Math.max(3, known()), false); else if (known() > 1) suggest(known(), false); }
  // It only ever goes one way, or it would go to and fro. A sharp screen is given up first.
  function relieve() {
    if (!stage.art && stage.dpr > 1) { stage.dpr = 1; stage.resize(...size()); } else { const step = STEPS.find((s) => s > pixels.now.step && s > 2); if (step) suggest(step); pace.long = LONG; }
    pace.wait(performance.now());
  }
  // Said once, when there is somebody to see it.
  function explain() { if (explained || pixels.now.own || pixels.now.step < 2 || document.body.dataset.view === 'intro') return; explained = true; if (tell()) ask.pixels(); }
  function tick(now) {
    const gone = (now - last) / 1000, dt = Math.min(stage.art ? 0.08 : 0.05, gone), hidden = covered(), left = away(); last = now;
    // critically damped spring: the shelf eases into a move as well as out of it.
    // It chases a point that travels at most 18 discs a second, so a long jump glides instead of strobing, and yet a hand that turns the wheel fast is followed.
    // On a long way, or at the hand on the slider, it is as fast as each disc can still be heard, and keeps closer to it.
    if (sweeping() && !S.busy) { if (stop === null && (S.held !== null || S.stand)) stop = gsap.utils.clamp(0, Math.max(0, cases.length - 1), Math.round(S.aim)); } else stop = null;
    if (S.held !== null && !due) attend(now);
    if (!drag.free) {
      const to = stop ?? S.held ?? S.focus; if (stop === null) shorten(to); else keep(to);
      const most = (S.leap ? 24 : 18) * dt, w = S.leap ? 36 : 11.83, gone = Math.exp(-w * dt);
      S.aim += gsap.utils.clamp(-most, most, to - S.aim);
      const off = S.cursor - S.aim, push = S.vel + w * off; S.cursor = S.aim + (off + push * dt) * gone; S.vel = (S.vel - w * push * dt) * gone;
      if (Math.abs(to - S.cursor) < 5e-4 && Math.abs(S.vel) < 5e-3) { S.cursor = to; S.vel = 0; if (stop === null) { S.leap = false; S.stand = null; } } // closer than can be seen
    } else { S.aim = S.cursor; S.vel = 0; S.leap = false; S.stand = null; }
    if (waiting.length && !far()) waiting.splice(0).forEach((ok) => ok());
    if (left !== hid) { hid = left; if (left) collection.tidy(); }
    stepAside(dt);
    if (byHand) swish(now);
    deck.analyse(dt);
    const stirs = player.update(dt, calm ? undefined : deck); if (stirs) stage.turn(stirs > 1 ? player.group : player.platter);
    if (stage.art ? stage.art.tick(now, deck.place, deck.bands) : player.display.update(now, deck.place, deck.bands)) stage.turn(player.display.mesh);
    stage.pulse = calm || stage.art ? 0 : deck.level;
    if (!calm) {
      swung += dt / 5.2 * (goes = ease(goes, Number(deck.playing), 0.03, dt, 0.002));
      stage.sway.x = ease(stage.sway.x, (Math.abs(ptr.x) > 1 ? 0 : ptr.x * 3) + (shot === 'playing' && !stage.art ? Math.sin(swung) * 2.4 : 0), 0.04, dt, 0.001);
      stage.sway.y = ease(stage.sway.y, Math.abs(ptr.y) > 1 ? 0 : ptr.y * 1.4, 0.04, dt, 0.001);
    }
    // shadows only change while a case or a disc on its way is moving; the spinning disc does not count, nor the lid, which is clear, nor the camera. The renderer puts
    // needsUpdate back once it has drawn them, so what moves under the open store is caught up with after.
    const by = gsap.globalTimeline.time() - moved; moved += by; // everything here is moved by gsap, whose clock may be a frame ahead or behind
    if (by > 0) {
      S.pace = (S.part - S.was) / by; S.was = S.part; aside.pace = (aside.much - aside.was) / by; aside.was = aside.much; for (const c of cases) { c.pace = (c.k - c.was) / by; c.was = c.k; }
      for (const key in seen) { going[key] = (stage.view[key] - seen[key]) / by; seen[key] = stage.view[key]; }
    }
    const moves = placeCases(dt) || cases[S.hero]?.disc?.group.parent === scene; if (moves) settling = 4;
    if (settling > 0 || player.shades) { settling = Math.max(0, settling - 1); stage.renderer.shadowMap.needsUpdate = true; stir(); }
    const turns = stage.frame(now) || moves || S.busy || settling > 0;
    if (!drag.on && !asleep() && (stage.due || aimed)) { pick(); canvas.style.cursor = hover >= 0 || hoverKey ? 'pointer' : ''; }
    if (S.loaded !== null) clock.set({ now: deck.place, end: trackLength() });
    if (worn.now.look !== stage.look && (!hidden || now > chosen + 120)) dressUp(hidden);
    if (!hidden) { // by a page
      if (stage.was && !coming) comeOut();
      if (stage.room.alive && !tired && now - breath > (stage.art ? 95 : 32)) { stage.breathe(Math.min(0.1, (now - breath) / 1000)); breath = now; }
      explain();
      if (stage.render()) idle = 0; else idle++;
    } else if (tenant) { if (!asleep() && tenant(now, gone) === false) idle++; else idle = 0; }
    else { idle = turns ? 0 : idle + 1; for (const [to, one] of wanted) if (one.ready) { wanted.delete(to); photograph(to, one); break; } }
    fit(hidden); words();
    if (!nothingDrawn && !pixels.now.own && pixels.now.step < STEPS.at(-1) && pace.tooSlow(now, !hidden, idle < 10, nap)) relieve();
    if (stage.art) nap = turns ? MOVES : TURNS;
    // drop resolution before dropping frames
    slow = dt > 0.026 + (stage.art ? 0 : nap / 1000) ? slow + 1 : Math.max(0, slow - 0.5);
    if (tenant) slow = 0; // it sees to that itself
    if (slow > 45) { if (stage.dpr > 1) { stage.dpr = Math.max(1, stage.dpr - 0.25); stage.resize(...size()); } else tired = true; slow = 0; } // a room that is alive holds still then
  }
  // A sequence goes on when the window changes, unless it is a phone that is turned: then the shot it is in is another one.
  function measure() { const { style } = canvas, was = [style.width, style.height]; style.width = style.height = ''; const now = [canvas.clientWidth, canvas.clientHeight]; [style.width, style.height] = was; return now; }
  function resize(e) { if (asleep()) return; arrived(); stage.resize(...measure()); if (e !== null) dress(); besides(); if (!S.busy || tall() !== upright) { stand(); framed = player.model; } upright = tall(); }
  let slept = false;
  glass.follow(() => {
    if (glass.now.away) setTimeout(finish);
    if (slept && !asleep()) resize(); // as big as the window is by now
    slept = asleep();
  });
  addEventListener('resize', resize);
  function pixelate() { arrived(); stage.pixelate(pixels.now.step, player); player.display.stale = true; settling = 4; pace.wait(performance.now()); if (settled) loop(); }
  guess(); pixels.follow(pixelate); if (pixels.now.step > 1) pixelate();
  document.addEventListener('visibilitychange', () => { stir(); pace.wait(performance.now()); });

  await document.fonts.load('600 34px "Instrument Sans Variable"').catch(() => {});
  cases.push(...catalog.map((a) => new Case(a, stir))); stood = [...catalog]; stands = true;
  const came = catalog.indexOf(collection.newcomer); openAt(S.cursor = S.aim = S.focus = came < 0 ? remembered() : came);
  if (!home()) { S.part = 1; halt(); } // in a room nobody sees it
  resize(null); idleText(); showShelf(); stage.frame();
  // What follows comes in pieces, so that nothing waits long for it. The covers are asked for first, and are on their way while the card gets ready for the player.
  awaited = inSight(); const open = !covered(), px = shelfPx(), near = (d) => [cases[S.focus - d], d ? cases[S.focus + d] : null];
  if (open) {
    for (let d = 0; d <= NEAR; d++) for (const c of near(d)) if (c && c.album.kind !== 'Mix') loadSoon(coverOf(c.album), true, px);
    await gap(); await Promise.race([stage.ready(player.group).catch(() => {}), new Promise((ok) => setTimeout(ok, 300))]);
  }
  // Open on the player, then rise to the shelf. That stays off to the sides until all of it that will be seen has its covers on, however long that takes.
  if (!home() && !calm) { Object.assign(stage.view, { ...shots.load(), y: 0.25, h: 1.25, w: 1.6, az: 26, el: 20 }); shoot('browse', 2.6); }
  loop(); turns.begin();
  setView(home() ? 'browse' : 'intro'); settled = true; if (cases[S.focus] && cases[S.focus].album === collection.newcomer) focus(S.focus); // which is where it opens the next time, too
  setTimeout(() => { if (document.body.dataset.view === 'intro') setView('browse'); }, calm ? 0 : 1500); // a disc may have been started from the store by now

  const began = performance.now(), clothe = () => { void rise(began); noneSoon(); };
  await gap();
  // Behind a page nobody sees it, and what that shows goes first.
  if (open) clothe(); else (function later() { if (!covered() || performance.now() - began > LATER) clothe(); else setTimeout(later, 50); })();

  if (import.meta.env.DEV) window.__cd = { S, sweeping, far, inSight, leaf, pull, release, tick, room, scene, stage, player, cases, deck, gsap, catalog, song, load, eject, focus, openShelf, openPlayer, playTrack, press, sleep, collection }; // for the tests

  return {
    greet,
    move: (by) => leafTo(S.focus + by),
    leaf, pull, release,
    load: () => choose(S.focus),
    toShelf: openShelf,
    toPlayer: openPlayer,
    press,
    space: () => { if (S.busy) hurry(); else press('play'); },
    mute: () => toVolume(muted(cd.now.volume)),
    nudge: (by) => toVolume(nudged(cd.now.volume, by)),
    jump, says: tellOf,
    playTrack: (n) => { if (!S.busy && S.loaded !== null && (n !== cd.now.track || song.over)) { sleep.wake(); playTrack(n); } },
    seek: seekTo,
    seekBy: (by) => seekTo(deck.place + by),
    toCome,
    volume: setVolume,
    hush() { const on = deck.on || sleep.ending; if (sleep.ending) sleep.off(); if (on) deck.pause(0.5); return () => { if (on && S.loaded !== null && !S.busy && !deck.on) song.resume(); }; },
    play: (a, track) => { asksFor(a, track); insert(a, track); },
    at(x, y) { if (document.body.dataset.view !== 'browse' || drag.free || sweeping()) return null; aim({ clientX: x, clientY: y }); pick(); return cases[hover]?.album ?? null; },
    stands: (n) => cases[n]?.album,
    show: (a) => soon(() => bring(a)),
    touch: () => deck.unlock(),
    picture,
    // What there is to be seen of the player by now: the case whose disc it has, or is about to get or give back, and all cases that are out. And of the shelf, for a room with the same
    // discs: which they are, where it is, and on a long way which case stands in which place.
    seen() { const at = S.busy && S.hero !== null ? S.hero : S.loaded; return { player, place: deck.place, level: deck.level, bands: deck.bands, on: cases[at] ?? null, out: cases.filter((c) => c.k > 0), keys: S.loaded !== null && !S.busy, shelf: { order: stood, cursor: S.cursor, front: S.focus, stand: S.stand && new Map([...S.stand].map(([n, c]) => [cases.indexOf(c), n])) } }; },
    settle: calmed,
    lend(f, dpr = stage.maxDpr) {
      if (!f && tenant && running?.vars.room) { finish(); stand(); } // they saw it in the room, and don't see the rest of it again. What began on the shelf goes on: the small room on a profile is given back only after that
      if (!f !== !tenant) { settling = 4; pace.wait(performance.now()); }
      const other = !f !== !tenant && stage.art; tenant = f; stage.lend(f ? dpr : 0); if (other) { player.display.stale = true; if (settled) loop(); }
      return stage;
    },
  };
}
