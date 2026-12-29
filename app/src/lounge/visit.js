// A visit to somebody's lounge, from the small cube on their profile to the room and back. All of it is one scene looked at by one camera, drawn on the canvas of the
// shelf by the renderer of the shelf, which lends both while a page covers it (cd/engine.js, lend). The pages only hear of it through lib/lounge.ts, which fetches this
// file when somebody opens a profile.
import { burnedCover } from '../cd/burned.js';
import { shapes } from '../cd/case.js';
import { loadPicture, taken } from '../cd/pictures.js';
import { byProcessor, maybeProcessor } from '../cd/pace.js';
import { gap } from '../cd/turns.js';
import { LEDGE, known, readRoom, writeRoom } from './doc.js';
import { shapeOf, shaped } from './pieces.js';
import { SIZES } from './places.js';
import { stock } from './records.js';
import { begin } from './rooms.js';
import { World, blind } from './world.js';
import { frame } from '../lib/frame.ts';
import { worn } from '../lib/look.ts';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
// A moment in which nothing else goes on. What is made for a room is made in small pieces, or the page that is just opening would stand still.
const idle = () => new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 200 }) : setTimeout(ok, 12)));
const QUICK = 6.8;    // how hard the flight is pulled to where it goes: it is off at once, and there after about 1.5 seconds
const FADE = 240;     // milliseconds, for who wants no movement, or has a computer that couldn't draw it
const MOST = 12.5;    // milliseconds a picture of the room may take. With more, it gets fewer pixels.
const WIDE = 256, FINE = 600; // of a cover on the wall, and of one that somebody holds, which is drawn with 512
const STILLS = 6;
const LOWEST = 320, LOW = 200, FOLDS = 300; // pixels: a room isn't made lower than that for what one decorates with, nor than the second when most of that lies beside it. And in how many milliseconds it is.
const calm = matchMedia('(prefers-reduced-motion: reduce)'), stills = new Map();

// A colour of the page as it comes out on the screen. A look may say its own in ways three.js can't read.
const dot = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), colours = new Map();
const shown = (css) => { if (!colours.has(css)) { dot.fillStyle = css; dot.fillRect(0, 0, 1, 1); const [r, g, b] = dot.getImageData(0, 0, 1, 1).data; colours.set(css, `rgb(${r}, ${g}, ${b})`); } return colours.get(css); };

const NEARER = 'playing'; // when the eye rests by the player in the room somebody starts with, and not on all of the room: 'playing', 'always' or 'never'

// ---------- covers ----------
const covers = new Map(), asked = new Set(); // by address
const addressOf = (d, fine) => (fine ? d.art ?? d.thumb : d.thumb ?? d.art) ?? (d.slug ? `/art/${d.slug}.jpg` : null);
async function fetched(url, size) {
  const image = await loadPicture(url, true, size), { data, width, height } = image; // from the bottom up
  try { return await createImageBitmap(new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), width, height), { imageOrientation: 'flipY', resizeWidth: Math.min(size, width), resizeHeight: Math.min(size, height), resizeQuality: 'high' }); } finally { taken(image); }
}

export class Visit {
  // `engine` lends the canvas, `on` hears what happens: `tell` a few words about how things are (lib/lounge.ts). Of a slow device it says whether the shelf is there instead.
  constructor(engine, tell) {
    this.engine = engine; this.tell = tell; this.frame = (now, by) => this.tick(now, by); this.open = this.v = this.goal = 0; this.el = null; this.last = 0; this.over = false; this.lean = { az: 0, el: 0, up: 0 }; this.to = { az: 0, el: 0 };
    this.dpr = undefined; this.fresh = new Set(); this.landing = []; this.between = []; this.house = null; this.homely = false; this.pulled = 0; this.cover = { right: 0, below: 0, by: false }; this.low = { is: 0, from: 0, to: 0, t: 1, wide: 0, was: 0, less: 0 };
    this.stop = worn.follow(() => { this.dyed = true; }); // the page may have another colour now
    // The graphics card lost all there was. Whoever is there gets it anew, as it is by now, and goes on from where they are; on the shelf that can wait until the next visit.
    this.gone = () => { if (this.of && !this.away) this.tell({ ready: false }); }; // nothing can be drawn until the graphics card is there again
    this.lost = () => { this.ready = false; this.key = null; stills.clear(); try { this.world?.dispose(); } catch { /* it is gone with all there was */ } if (this.of && !this.away) { this.tell({ ready: false }); void this.#begin(); } };
  }

  // ---------- the room ----------
  // Makes the room of a profile, a little at a time, and draws the cube.
  prepare(of) {
    if (this.open > 0 || this.flying) { if (of.handle === this.of.handle) { this.later = of; return this.made; } const { el } = this; this.quit(); this.el = el; }
    this.stood = null; const discs = [...of.shelf, ...of.burned.filter((b) => !of.shelf.some((d) => d.id === b.id))].map((d) => ({ ...d, id: d.id ?? d.slug })), ids = discs.slice(0, of.shelf.length).map((d) => d.id);
    stock(discs, (g, a, x, y, size) => this.#paint(g, a, x, y, size));
    const room = readRoom(structuredClone(of.room)) ?? readRoom(begin(of.first ?? 'empty', ids)), doc = writeRoom(room), key = JSON.stringify([doc, ids]); // the pages know it only as it is written down
    this.of = of; this.newer = !!of.room && !known(of.room); this.discs = new Map([...of.shelf, ...of.burned].map((d) => [d.id ?? d.slug, d])); if (key === this.key) { if (this.away) this.#back(); return this.made; }
    Object.assign(this, { room, doc, ids }); return this.#begin(key);
  }
  #begin(key = JSON.stringify([this.doc, this.ids])) {
    Object.assign(this, { key, ready: false, away: false }); return this.made = this.#make(key).catch((e) => { console.error(e); if (this.key === key) { this.key = null; this.tell({ trouble: true }); } return false; });
  }
  async #make(key) { // where the page is nothing but this room, whoever is there waits for it, and there is nothing to hold up but what they press
    const { room, ids } = this, other = () => this.key !== key, rest = this.el ? idle : gap, stage = this.stage = this.engine.lend(this.frame, this.dpr), first = !this.world || this.world.gone;
    if (this.homely && !blind() && byProcessor(stage.renderer.getContext()) && this.tell({ slow: true })) { this.slow = true; return false; } // that is known beforehand, and there is the shelf. Who wants the room all the same gets it, drawn more simply (#judge)
    if (first) { const el = stage.renderer.domElement; el.addEventListener('webglcontextlost', this.gone); el.addEventListener('webglcontextrestored', this.lost); }
    for (const [is, size] of [['sideboard'], ...room.things.map((t) => [t.is, t.size])]) { const by = SIZES[size ?? 'm']; if (!shaped(is, by)) { await rest(); if (other()) return false; shapeOf(is, by); } }
    await rest(); if (other()) return false; shapes(); await rest(); if (other()) return false;
    const w = this.world = first ? new World(stage.renderer, { calm: calm.matches }) : this.world; this.stood = null; w.shows = () => this.engine.seen(); w.wake = () => stage.wake?.(); w.start = this.#begins(); if (first) { await rest(); if (other()) return false; }
    w.open = this.open; w.dpr = stage.lent; this.#measure(); w.show(room, ids); if (first && this.homely && this.open === 1) { this.#settle(); this.#said(); } /* the graphics card was lost, and the eye goes back to where it rests */ this.tell({ front: null });
    if (blind()) { this.ready = true; this.tell({ ready: true, trouble: false }); return true; }
    await rest(); if (other()) return false;
    await w.ready(); if (other()) return false;
    if (!this.#cube()) w.rect = { x: 0, y: 0, w: 300, h: 300 }; const gl = stage.renderer.getContext();
    if (!byProcessor(gl) && !maybeProcessor(gl) && !await w.warm(async () => { await rest(); return !other(); })) return false; // without a graphics card that would only be more to do
    w.draw(true); await Promise.race([Promise.all(this.between), wait(2500)]); this.between = []; await rest(); if (other()) return false; // that asked for the covers
    this.#printed(); this.#judge(); if (this.homely && this.slow && this.tell({ slow: true })) return false; this.ready = true;
    this.still(); this.tell({ ready: true, trouble: false }); return true;
  }
  // Somebody left and comes again, and everything is here still.
  #back() { this.away = false; this.engine.lend(this.frame, this.dpr); this.world.dpr = this.stage.lent; this.#measure(); this.world.stir(); if (this.ready) this.still(); }
  #paint(g, a, x, y, size) {
    if (a.kind === 'Mix') return g.drawImage(burnedCover(a, size), x, y, size, size);
    const fine = size > WIDE, url = addressOf(a, fine), small = addressOf(a, false), have = covers.get(`${url} ${fine}`) ?? covers.get(`${small} false`) ?? covers.get(`${url} true`);
    if (have) { g.imageSmoothingQuality = 'high'; g.drawImage(have, x, y, size, size); } else { g.fillStyle = a.room; g.fillRect(x, y, size, size); }
    const name = `${url} ${fine}`; if (!url || covers.has(name) || asked.has(name)) return;
    asked.add(name); this.between.push(fetched(url, fine ? FINE : WIDE).then((image) => {
      covers.set(name, image); asked.delete(name); this.fresh.add(a.id);
      const held = [...covers.keys()].filter((k) => k.endsWith('true')); if (held.length > 24) covers.delete(held[0]);
    }, () => {})); // it stays a plain one, and isn't asked for again
  }
  // What came meanwhile is put on, but not while the room flies: that would take longer than a picture may.
  #printed() { if (!this.fresh.size || this.flying) return; for (const id of this.fresh) this.world.printed(id); this.fresh.clear(); }
  // How long a picture takes here, all the way to the last pixel. With too many of them it gets fewer, and where even that is too slow nothing flies.
  // A graphics chip that had little to do is slow at first and gets faster with each picture, so the first size has one more: whoever drew less before, as the shelf does by now, isn't to get a coarser room for it.
  #judge() {
    const { world: w, stage } = this, gl = stage.renderer.getContext(), px = new Uint8Array(4), end = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), cost = (job, n) => { let best = Infinity; for (let i = 0; i < n; i++) { end(); const t = performance.now(); job(); end(); best = Math.min(best, performance.now() - t); if (best > 500) break; } return best; };
    if (this.slow || (this.slow = byProcessor(gl) || cost(() => w.draw(true), 2) > 70)) { w.calm = w.slow = true; w.blunt(); return; }
    const at = w.open; w.open = 1;
    for (let n = 0; n < 3; n++) { const ms = cost(() => w.draw(), n ? 3 : 4), now = stage.lent; if (ms <= MOST || now <= 0.75) { this.slow = ms > 45; break; } this.dpr = Math.max(0.75, Math.floor(now * Math.max(0.6, Math.sqrt(MOST / ms)) * 20) / 20); this.engine.lend(this.frame, this.dpr); w.dpr = stage.lent; }
    w.calm = calm.matches || this.slow; w.slow = this.slow; if (this.slow) w.blunt(); if (w.shell.alive === 'pane' && !w.calm) w.drawPane(); w.drawPlayer(); w.drawPlayer(); w.due = true; // so that nothing has to be made for these later
    w.open = at;
  }

  // ---------- the cube ----------
  // Where it stands on the page is this element, or none for now. Its picture is laid on whole pixels of the screen, as the one of the canvas is.
  stand(el, whose) {
    this.el = el; this.over = false; if (!el) return;
    if (this.inside) { this.inside = false; this.#pose(this.open); void this.go(0); } // the page they came back to isn't to be seen before the room has shrunk to it
    else if (!this.open && whose === this.of?.handle) { const s = stills.get(this.#name()); if (s) this.#show(s); } // of somebody else there is only the one that is still being made
  }
  #name() { const b = this.el.getBoundingClientRect(), { innerHeight: h, devicePixelRatio: r } = window; return [this.key, Math.round(b.width), Math.round(b.height), h, r, this.#colour()].join(); }
  #colour() { return shown(getComputedStyle(document.getElementById('store')).getPropertyValue('--room').trim() || '#f6f6f8'); }
  #cube() {
    const { el, world: w } = this; if (!el) return false;
    const page = this.#page(), was = page.style.transform; page.style.transform = ''; const b = el.getBoundingClientRect(); page.style.transform = was;
    const r = window.devicePixelRatio || 1, on = (v) => Math.round(v * r) / r, x = on(b.left), y = on(b.top); w.rect = { x, y, w: on(b.width), h: on(b.height) }; w.on(this.#colour()); w.due = true;
    const c = el.querySelector('canvas'); if (c) Object.assign(c.style, { left: `${x - b.left}px`, top: `${y - b.top}px`, width: `${w.rect.w}px`, height: `${w.rect.h}px` });
    return true;
  }
  // Draws the cube into a corner of the canvas, which nobody can see behind the page, and from there onto the page.
  still(again = false) {
    const { el, world: w, stage } = this; if (!el || !this.ready || blind()) return; if (!again) this.#cube();
    // It is as fine as the screen, also where the room is drawn with fewer pixels than that.
    const fine = Math.min(window.devicePixelRatio || 1, 2), more = Math.min(fine / stage.lent, stage.w / w.rect.w, stage.h / w.rect.h), at = w.open; w.open = 0; Object.assign(w.lean, this.lean); w.draw(Math.max(1, more)); w.open = at;
    const { canvas } = w, k = stage.lent * Math.max(1, more), W = Math.round(w.rect.w * k), H = Math.round(w.rect.h * k), to = el.querySelector('canvas');
    if (to.width !== W || to.height !== H) { to.width = W; to.height = H; } to.getContext('2d').drawImage(canvas, 0, canvas.height - H, W, H, 0, 0, W, H); el.dataset.drawn = '';
    if (this.lean.up || this.lean.az || this.lean.el) return;
    const kept = document.createElement('canvas'); kept.width = W; kept.height = H; kept.getContext('2d').drawImage(to, 0, 0); const name = this.#name(); stills.delete(name); stills.set(name, kept); if (stills.size > STILLS) stills.delete(stills.keys().next().value);
  }
  #show(s) { const to = this.el.querySelector('canvas'); to.width = s.width; to.height = s.height; to.getContext('2d').drawImage(s, 0, 0); this.el.dataset.drawn = ''; }
  // A pointer is on it, at this place between -1 and 1 each way, or it has the focus.
  touch(x, y) { this.over = true; this.stage?.wake?.(); this.#page().style.willChange = 'transform, opacity'; this.to.az = x * 7; this.to.el = -y * 3.5; }
  let() { this.over = false; this.to.az = this.to.el = 0; if (!this.flying) this.#page().style.willChange = ''; }

  // ---------- the way in and out ----------
  // Into the room (1) or back to the page (0), from wherever it is by now. Done when it is there; false if it was called back on the way.
  go(goal) {
    if (!goal) this.settle();
    for (const f of this.landing.splice(0)) if (this.goal !== goal) f(false); else this.landing.push(f);
    this.goal = goal; if (this.open === goal && !this.flying) return Promise.resolve(true);
    const done = new Promise((ok) => this.landing.push(ok)); if (this.flying || (goal === 0 && !this.el)) return done;
    this.flying = true; this.starts = true; this.fading = this.slow || calm.matches || blind(); return done;
  }
  // There at once: whoever opens the address of a room comes from nowhere.
  appear() { this.open = this.goal = 1; this.v = 0; this.flying = false; this.world.open = 1; this.#settle(); this.world.stir(); this.#in(); this.tell({ at: 'room' }); }
  #page() { return document.getElementById('page'); }
  // One flies straight into the cube, so the page comes past on all sides of it, and is gone before it is large. Nothing of it is laid out again for that. The bar over it stays, but on a
  // phone the search in it has to make room.
  #pose(p) {
    const page = this.#page(), sheet = page.parentElement;
    if (this.fading) { page.style.opacity = 1 - p; sheet.style.backgroundColor = p ? `color-mix(in srgb, var(--room) ${Math.round((1 - p) * 100)}%, transparent)` : ''; }
    else {
      const by = Math.exp(1.3 * p), { mid } = this; page.style.opacity = clamp(1 - p * 2.5); page.style.transform = `scale(${by})`;
      if (mid) page.style.clipPath = `inset(${Math.max(0, mid.y + (mid.under - mid.y) / by)}px -100vw -100vh)`; // it gets larger, but not over the bar
    }
    if (this.f.under > this.f.y + 1) sheet.querySelector('.find').style.opacity = clamp(1 - p * 3);
  }
  #clear() { const page = this.#page(), sheet = page.parentElement; for (const s of [page.style, sheet.style, sheet.querySelector('.find').style]) s.opacity = s.transform = s.transformOrigin = s.willChange = s.clipPath = s.backgroundColor = ''; }
  // The page is as it was. The sheet is no longer clear, and may not take its time over that, or what lies on the canvas would shine through.
  #unpose() { this.#clear(); document.body.dataset.lounge = 'page'; requestAnimationFrame(() => requestAnimationFrame(() => { if (document.body.dataset.lounge === 'page') delete document.body.dataset.lounge; })); }

  // ---------- its frame ----------
  #measure() { this.f = frame(); this.world.under = this.f.under; this.world.on(this.#colour()); this.#frame(); }
  #frame() { const { x, y, w, h, round } = this.f, r = window.devicePixelRatio || 1, f = { x, y, w: Math.round((w - this.low.wide) * r) / r, h: Math.round((h - this.low.is) * r) / r, round }; this.world.frame(f, this.stage.w, this.stage.h); this.#lay(f); }
  #lay({ x, y, w, h }) { if (this.house) { Object.assign(this.house.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }); this.house.style.setProperty('--top', `${y}px`); } }
  // What lies over the room is in here, just as large.
  lodge(house) { this.house = house; if (house && this.world?.f.w > 1) this.#lay(this.world.f); }
  // What one decorates with is so high, and what lies beside the room so wide, and the room gets out of its way.
  tray(high, wide = 0) { const l = this.low, to = high ? clamp(high, 0, Math.max(0, this.f.h - (wide ? LOW : LOWEST))) : 0, less = clamp(wide, 0, Math.max(0, this.f.w - LOWEST)); if (to === l.to && less === l.less) return; Object.assign(l, { from: l.is, to, was: l.wide, less, t: calm.matches || this.slow ? 1 : 0 }); if (l.t) { l.is = to; l.wide = less; this.#frame(); } }
  #fold(dt) { const l = this.low; if (l.t >= 1) return; l.t = Math.min(1, l.t + dt * 1000 / FOLDS); const k = 1 - (1 - l.t) ** 3; l.is = l.from + (l.to - l.from) * k; l.wide = l.was + (l.less - l.was) * k; this.#frame(); }

  // Once for each picture of the screen, from the engine.
  // Says whether anything goes on. `by`: the seconds since the last one that count, for after nothing did it isn't asked for some time.
  tick(now, by = (now - this.last) / 1000) {
    const dt = Math.min(0.05, by), { world: w, stage } = this; if (this.flying) this.times?.push(now - this.last); this.last = now;
    if (!w || !this.ready) return true;
    this.#fold(dt); if (this.homely) this.#follow();
    if (stage.w !== w.W || stage.h !== w.H || this.dyed) { this.dyed = false; this.#measure(); if (this.open < 1) { if (this.flying) this.#cube(); else this.still(); } }
    if (this.flying) this.#fly(dt, now);
    else if (this.open === 1) { this.#printed(); if (now - w.last > by * 1000) w.last = now - by * 1000; w.tick(now); this.#said(); }
    else {
      if (this.fresh.size) { this.#printed(); if (!this.over) this.still(); }
      this.#sway(dt);
    }
    return this.flying || this.low.t < 1 || !(this.open === 1 ? w.quiet : !this.over && Object.values(this.lean).every((v) => !v));
  }
  #fly(dt, now) {
    const { world: w } = this;
    if (this.starts) { // where it stands is measured once, and then only the camera moves
      this.starts = false; this.over = false; document.body.dataset.lounge = this.fading ? 'fade' : 'going'; this.#measure(); if (this.el) this.#cube(); w.stir(); this.tell({ at: 'going' }); this.off = 3;
      const page = this.#page(), was = page.style.transform; page.style.transform = ''; const o = page.getBoundingClientRect(), b = (this.el ?? page).getBoundingClientRect(); page.style.transform = was;
      const y = b.top + b.height / 2 - o.top; this.mid = this.fading ? null : { y, under: this.f.under - o.top }; Object.assign(page.style, { willChange: 'transform, opacity', transformOrigin: `${b.left + b.width / 2 - o.left}px ${y}px`, clipPath: '' }); page.parentElement.querySelector('.find').style.willChange = 'opacity';
    }
    if (this.off) { this.off--; dt = Math.min(dt, 0.017); } // the browser puts the page into a layer of its own now, which may take a picture longer. That is no step the camera has to make up for.
    if (this.fading) { this.open = clamp(this.open + Math.sign(this.goal - 0.5) * dt * 1000 / FADE); w.open = 1; if (!blind()) w.tick(now); }
    else {
      const off = this.open - this.goal, push = this.v + QUICK * off, gone = Math.exp(-QUICK * dt); this.open = clamp(this.goal + (off + push * dt) * gone); this.v = (this.v - QUICK * push * dt) * gone;
      if (Math.abs(this.open - this.goal) < 5e-4 && Math.abs(this.v) < 0.02) this.open = this.goal;
      w.open = this.open; w.stir(); w.tick(now);
    }
    this.#pose(this.open); if (this.open !== this.goal) return;
    this.flying = false; this.v = 0; this.mid = null; for (const k of ['az', 'el', 'up']) this.lean[k] = 0; Object.assign(w.lean, this.lean); this.let();
    if (this.goal) this.#in(); else { w.open = 0; for (const k in w.aim) w.aim[k] = w.look[k] = 0; this.still(); this.#unpose(); }
    this.tell({ at: this.goal ? 'room' : 'page' }); for (const f of this.landing.splice(0)) f(true); if (!this.goal && this.later) { const of = this.later; this.later = null; void this.prepare(of); }
  }
  #in() { document.body.dataset.lounge = 'room'; this.#page().parentElement.style.backgroundColor = ''; }
  // The page of the room is there now.
  arrive() { this.inside = true; if (this.open === 1) this.#clear(); }
  // The cube turns a little to who points at it, and lifts.
  #sway(dt) {
    if (calm.matches || this.slow || blind() || !this.el) return; const l = this.lean, by = 1 - 0.0004 ** dt; let moved = false;
    for (const [k, to] of [['az', this.to.az], ['el', this.to.el], ['up', this.over ? 1 : 0]]) { const n = Math.abs(to - l[k]) < 0.004 ? to : l[k] + (to - l[k]) * by; if (n !== l[k]) { l[k] = n; moved = true; } }
    if (moved || (this.over && this.world.shell.alive === 'pane')) { if (this.over) this.world.shell.time.value += dt; this.still(this.over && this.held); this.held = this.over; }
  }

  // ---------- in the room ----------
  #said() { const w = this.world, shelf = !!(w.way ? w.way.to : w.close > 0.5), front = shelf && !this.homely ? w.row.front?.id ?? null : null; if (shelf !== this.told?.shelf || front !== this.told?.front) { this.told = { shelf, front }; this.tell({ shelf, front: front && this.discs.get(front) }); } }
  // To the shelf, with this disc in front, or back into the room. Without discs there is nothing to see there, but whoever furnishes can put something there.
  reach(to, id) {
    const w = this.world, at = id ? w.order.indexOf(id) : -1; if (at >= 0 && this.homely) this.engine.leaf(at); else if (at >= 0) { w.row.go(at); if (w.close < 0.02) w.row.cursor = at; }
    if (to && !w.order.length && !w.deco) return false; Object.assign(w.aim, { sway: 0, rise: 0 }); w.reach(to, to ? 1050 : 850); this.#said(); return true;
  }
  look(dx, dy) { const w = this.world; w.aim.sway = w.aim.rise = 0; w.turn(dx, dy); }
  // While a disc plays at home, one can step back from the player and see all of the room.
  // It takes a little of it, or two fingers that don't keep quite still would send the eye to and fro.
  nearer(by) {
    const w = this.world, o = w.start; if (!o?.by || w.close || w.aim.near || o.apart === by < 0) { this.pulled = 0; return w.nearer(by); }
    this.pulled = by * this.pulled > 0 ? this.pulled + by : by; if (Math.abs(this.pulled) > 0.08) { this.pulled = 0; o.apart = by < 0; w.stir(); }
  }
  leaf(by) { if (this.homely) return this.engine.move(by); const { row } = this.world; row.go(Math.round(row.aim) + by); this.#said(); }
  // What is there: 'shelf', a key of the player, the disc in front, another one, or nothing to press. A finger may miss some keys by `by` pixels.
  at(x, y, by = 0) {
    const w = this.world; if (w.way) return null;
    if (w.close > 0.5) { const key = this.engine.seen().keys ? w.pickKey(x, y, by) : null; if (key !== null) return key ? { key } : null; const i = w.pickCase(x, y); return i < 0 ? null : i === Math.round(w.row.aim) ? { front: true } : { case: i }; }
    const on = w.pick(x, y); return on?.thing?.is === 'sideboard' || on?.part ? { shelf: true, disc: on.disc } : null;
  }
  press(x, y, by) { const on = this.at(x, y, by); if (!on) return null; if (on.key) this.engine.press(on.key); else if (on.shelf) this.reach(1, on.disc); else if (on.case !== undefined) { if (this.homely) this.engine.leaf(on.case); else this.world.row.go(on.case); this.#said(); } return on; }
  // The document was changed by whoever decorates; the world shows it already. Gives what is to be saved: a disc that isn't on the profile any more, or not yet, can't
  // be shown, but it hasn't left the room for that. Null for a room that couldn't be read again as it is: nobody would get into it any more to put that right, so it is never saved.
  changed(room) {
    this.refused = true; if (!known(room)) return null; const good = () => { this.refused = false; this.room = readRoom(room); this.doc = writeRoom(this.room); this.key = JSON.stringify([this.doc, this.ids]); return out; };
    const was = this.of.room, out = structuredClone(room), here = (id) => typeof id !== 'string' || this.ids.includes(id) || this.discs.has(id); if (!was) return good();
    was.ledge.forEach((id, i) => { if (!here(id) && out.ledge.length < LEDGE) out.ledge.splice(i, 0, id); });
    const hung = (o) => [...o.wall, ...o.more ?? []], spot = (t) => `${t.side} ${t.exact ?? t.at}`, bare = hung(out).filter((t) => t.disc === null), lost = hung(was).filter((t) => t.disc && !here(t.disc)), give = (same) => { for (const t of [...lost]) { const i = bare.findIndex((o) => o.is === t.is && same(o, t)); if (i >= 0) { bare.splice(i, 1)[0].disc = t.disc; lost.splice(lost.indexOf(t), 1); } } };
    give((o, t) => spot(o) === spot(t)); give(() => true); return known(out) ? good() : null;
  }
  // Whoever decorated is done. If their last change couldn't be saved, the room is again as it is saved.
  settle() { if (!this.refused) return; this.refused = false; this.world?.show(this.room, this.ids); }
  // Look about a little: where a pointer is, between -1 and 1 each way.
  glance(x, y) { const { aim, close } = this.world; if (calm.matches || this.slow) return; const k = close > 0.5 ? 0.5 : 1; aim.sway = -x * 2.6 * k; aim.rise = y * 1.3 * k; }

  // ---------- the room somebody starts with ----------
  // The eye rests by the player, and the discs are those of the shelf, in its order and where it is by now: the player that is there anyway sees to all of it (components/Home.tsx).
  home(yes) {
    if (yes === this.homely) return; this.homely = yes; this.stood = null; const w = this.world; if (!w?.doc) return; w.start = this.#begins(); this.#aside();
    if (!yes) { const { ledge } = w.doc, on = new Set(ledge); w.hold = w.row.led = null; w.order = [...ledge, ...w.ids.filter((id) => !on.has(id))]; w.row.fill(w.order); }
    if (this.open > 0 && !this.away) w.reach(0, 850);
  }
  #begins() { return this.homely ? { by: this.cover.by, apart: false, whole: false, cover: this.cover } : null; }
  #settle() { const w = this.world; w.close = 0; this.#aside(); const { sx, sy } = w.aim; Object.assign(w.look, { sx, sy }); w.rests(0, true); }
  #follow() {
    const { shelf } = this.engine.seen(), w = this.world; w.row.led = shelf; if (shelf.order === this.stood) return;
    this.stood = shelf.order; const all = shelf.order.map((a) => ({ ...a, id: a.id ?? a.slug })), here = new Set(all.map((a) => a.id)); for (const a of all) this.discs.set(a.id, a);
    stock([...all, ...[...this.discs.values()].map((d) => ({ ...d, id: d.id ?? d.slug })).filter((d) => !here.has(d.id))]); w.hold = w.order = all.map((a) => a.id); w.row.fill(w.order); w.stir();
  }
  // So much of the room is under what one plays with: pixels on the right, and below. While a disc plays, the eye rests by the player.
  clear(right, below, plays = false) { const by = NEARER === 'playing' ? plays : NEARER === 'always'; this.cover = { right, below, by }; const o = this.world?.start; if (o) { if (by !== o.by) o.apart = false; Object.assign(o, { by, cover: this.cover }); } this.#aside(); }
  #aside() { const w = this.world, { right, below } = this.cover; if (w) Object.assign(w.aim, this.homely && !w.start?.whole ? { sx: right / 2, sy: below / 2 } : { sx: 0, sy: 0 }); }
  // As one furnishes a room, for as long as somebody does.
  whole(yes) { const w = this.world; if (!w?.start) return; w.start.whole = yes; w.fits.clear(); this.#aside(); w.stir(); this.#said(); }
  // What it looks like at rest, with `cover` as it is while nothing plays, for the next time Seedee opens (lib/still.ts). Null while anything else is to be seen.
  picture(cover) {
    const { world: w, stage, f, key } = this; if (!w || !this.ready || !this.homely || this.away || this.flying || this.open < 1 || w.way || w.close || w.start.by !== (NEARER === 'always') || w.start.whole || w.stand.t < 1 || this.low.is || blind()) return null;
    const { look, stand } = w, aim = Object.fromEntries(Object.keys(look).map((k) => [k, 0])), k = stage.lent, by = Math.min(1, 1600 / (f.w * k)), c = document.createElement('canvas'); c.width = Math.round(f.w * k * by); c.height = Math.round(f.h * k * by);
    w.look = aim; w.start.cover = cover; w.stand = { ...stand, to: w.fitted(false) }; w.draw(); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(w.canvas, f.x * k, f.y * k, f.w * k, f.h * k, 0, 0, c.width, c.height);
    w.look = look; w.start.cover = this.cover; w.stand = stand; w.draw(); return { canvas: c, name: key, page: this.#colour(), at: { x: f.x, y: f.y, w: f.w, h: f.h, round: f.round, W: innerWidth, H: innerHeight } };
  }

  // ---------- the end ----------
  // Nobody looks at it now, and the shelf has its canvas back. What was made stays a little, for who comes right back.
  quit() {
    this.settle(); this.let(); this.el = null; this.open = this.goal = this.v = 0; this.flying = false; for (const f of this.landing.splice(0)) f(false); if (!this.ready) this.key = null;
    const w = this.world; if (w) { w.open = w.close = w.row.out = 0; w.way = null; w.choose(null); for (const k in w.aim) w.aim[k] = w.look[k] = 0; } this.told = this.later = this.mid = null; this.inside = false; Object.assign(this.low, { is: 0, to: 0, t: 1, wide: 0, less: 0 });
    this.#unpose(); delete document.body.dataset.lounge; this.engine.lend(null); this.away = true; this.tell({ at: 'page', shelf: false, front: null });
  }
  dispose() { this.stop(); const el = this.stage?.renderer.domElement; el?.removeEventListener('webglcontextlost', this.gone); el?.removeEventListener('webglcontextrestored', this.lost); this.world?.dispose(); this.world = null; this.key = null; covers.clear(); asked.clear(); }
}
