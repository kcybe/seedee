// What moves the things in a room that is being furnished: a pointer that holds one, a tap where it should go, arrows, turning, and the size of a rug. How it feels is in lounge/moving.js and what
// is allowed in lounge/places.js; this keeps the two and the room that is drawn together. After every one of these the room is as it may be, so it can always be saved.
import { FEEL, Hold, angleAt, eighth, nudge, pullTurn, turnTo, whereIs } from '~/lounge/moving.js';
import { bare, carry, degrees, makeWay, nearest, radians, riders, shelfOf, standing, trouble } from '~/lounge/places.js';
import { WINDOWS, isWindow } from '~/lounge/windows.js';
import { defOf, low, type Cell, type Thing } from './Pieces';

export type Line = { at: number; how: string };
export interface Eye { ray(x: number, y: number): [number[], number[]]; spot(p: number[]): Cell }
interface Place { at: Cell; deg?: number; side?: string; size?: string | Cell; on: Line[]; why: string | null; bad?: boolean }
/** Whoever has the room and what was done to it (Work in Decorate.tsx). */
export interface Desk {
  /** `windows` are always all there are; with `own` it is still the one that belongs to the light, which nobody has touched. */
  doc: { board: Thing; things: Thing[]; shelf: Thing | null; windows: Thing[]; own?: boolean }; sel: Thing | null; readonly text: string;
  /** One is close to the sideboard, and only moves what stands on it. */ near: boolean;
  world: { eye: Eye; readonly sight: string; w: number; h: number; calm?: boolean; drift(dx: number, dy: number): void; seek(t: unknown, middle?: boolean, enough?: number): number; place(but?: { thing: unknown; lift: number } | null): void; choose(t: unknown, bad?: boolean): void; picks(x: number, y: number): { thing: Thing; part?: string }[]; windowAt(x: number, y: number, behind?: boolean): Thing | null; slide(t: unknown, bad?: boolean): void; glaze(): void; wake?: () => void };
  state(): Map<Thing, Thing>; put(m: Map<Thing, Thing>): void; out(t: Thing): void; commit(before: string, same?: boolean): void; choose(t: Thing | null): void; again(): void; tell(s: string, seen?: boolean): void;
}

/** What lounge/moving.js gives for it. */
interface Held { on: unknown[]; above: number; to(x: number, y: number, how?: { free?: boolean }): Place | null; drop(): Place | null }
const hold = (...a: unknown[]) => new (Hold as unknown as new (...a: unknown[]) => Held)(...a);
const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1], SIDES = ['back', 'left', 'right'], NEAR = 22, SPOT = 12; // pixels: a finger means a small thing this near, and the same spot again
const REST = 220; // milliseconds after which the light follows a window that is no longer moved. Every picture would be too much: the light, all the shadows and what mirrors itself are made anew for it
type Turned = { at: Cell; deg: number; why: string | null };
type Was = { before: string; state: Map<Thing, Thing>; shelf: Desk['doc']['shelf']; windows: Thing[]; own?: boolean };
type To = { at: Cell; deg?: number; side?: string; size?: string | Cell };
const SIZES = WINDOWS as unknown as Record<string, [string, Record<string, Cell>]>;
/** Which of its sizes a window has, if it is one of those. */
export const sizeIn = (t: Thing) => (isWindow(t) ? Object.entries(SIZES[t.is][1]).find(([, s]) => same(s, t.size as Cell))?.[0] : (t.size as string | undefined) ?? 'm');

/** This size of a window, which is no change, and then every smaller one there is of it. */
export const sizesUnder = (t: Thing): (Cell | null)[] => [null, ...Object.values(SIZES[t.is][1]).filter((s) => s[0] * s[1] < (t.size as Cell)[0] * (t.size as Cell)[1]).reverse().map((s) => [...s] as Cell)];

/** At which edge of the picture the pointer is: how deep in it on the way in, whether it was away from all of them since, since when it is there, when the view last went along. */
type Edge = { first: Cell; free: boolean; since: number; then: number };
const ENOUGH = 0.75; // so much of what was moved has to be in sight, or the view goes there

export class Moves {
  held: Was & { t: Thing; from: Cell; finger: boolean; isNew: boolean; hold?: Held; to?: [number, number, boolean]; got?: Place; why?: string | null; up?: boolean; last?: [number, number, boolean]; sight?: string; edge?: Edge; good?: To; way?: Thing[] } | null = null;
  spin: Was & { t: Thing; at: Cell; off: number; to?: [number, number, boolean]; last?: Cell; why?: string | null; up?: boolean } | null = null;
  private spun: { t: Thing; at: Cell; to: Cell; high?: number } | null = null; // where it stood before it was pushed aside by turning it or by growing, so that it comes back there
  private aside: { t: Thing; was: Was; way: Thing[]; text: string } | null = null; // the room before a window went on its way by keys, and what makes way for it now
  private stuck: { t: Thing; way: string } | null = null; private quiet = 0; private dim = 0; private tapped: Cell | null = null; private deep = false;
  constructor(private w: Desk) {}

  /** From close by a thing stays on the sideboard. */
  private get only() { return this.w.near ? this.w.doc.board : undefined; }
  get lines(): Line[] { return this.held?.got && !this.held.got.bad ? this.held.got.on : []; }
  /** A finger holds it up a little, and one should see where it stands. */
  get lifted() { return !!this.held?.up && this.held.hold!.above > 0; }
  private was(): Was { const { shelf, windows, own } = this.w.doc; return { before: this.w.text, state: this.w.state(), shelf: shelf && { ...shelf, at: [...shelf.at] }, windows: [...windows], own }; }
  private undo({ state, shelf, windows, own }: Was) { const { doc } = this.w; this.w.put(state); this.rehang(shelf); doc.windows = [...windows]; doc.own = own; }
  private rehang(shelf: Was['shelf']) { const { doc } = this.w; if (!shelf) doc.shelf = null; else if (doc.shelf) Object.assign(doc.shelf, shelf); }
  private set(t: Thing, to: To, on?: unknown) { carry(this.w.doc, t, to, on as undefined); }
  /** The room as it is for what is moved. A window goes wherever there is a wall for it: whatever else hangs there makes way. */
  private roomFor(t: Thing) { return isWindow(t) ? bare(this.w.doc) : this.w.doc; }
  /** Puts it there, and for a window all that hung there out of its way, or, if it had gone on since, back to where that was. Gives what made way, or null if there is no place left for that. */
  private hang(t: Thing, to: To, was: Was, on?: unknown): Thing[] | null {
    const { doc } = this.w; if (!isWindow(t)) { this.set(t, to, on); return []; } doc.own = false; for (const [o, v] of was.state) if (v.side && !isWindow(o)) Object.assign(o, v); this.rehang(was.shelf); this.set(t, to);
    const all = makeWay(doc, t) as [Thing, To][] | null; for (const [o, at] of all ?? []) this.set(o, at); return all && all.map(([o]) => o);
  }
  /** The same by a key or a button. As long as only this window goes on, or gets larger and smaller, what made way for it comes back to where it was before the first of those steps, though each is one for Undo. Gives what is
   *  to be said of it, or false if there is no place left, and then all is as it was. */
  private push(t: Thing, to: To, on = false): string | null | false {
    const now = this.was(), a = this.aside, first = a?.t === t && a.text === now.before ? a : null, was = first?.was ?? now, all = this.hang(t, to, was); if (!all) { this.undo(now); return false; }
    this.w.commit(now.before, on); if (isWindow(t)) this.aside = { t, was, way: all, text: this.w.text }; return all.every((o) => first?.way.some((v) => v === o || !v.is && !o.is)) ? null : this.made(all);
  }
  private made(all: Thing[]) { return all.length > 1 ? `${all.length} things made way` : all.length ? (all[0].is ? `The ${low(this.name(all[0]))} made way` : 'Your records made way') : null; }
  private origin(t: Thing): Cell { const s = this.spun; return s?.t === t && same(s.to, t.at) ? s.at : [...t.at]; }
  // `on`: more is to come at once, so the light waits until it's over.
  private show(on = false) { const { world, sel } = this.w; clearTimeout(this.dim); if (on && sel && isWindow(sel)) { world.slide(sel); this.rest(); } else world.glaze(); world.place(); world.choose(sel); this.follow(); this.w.again(); }
  private rest() { clearTimeout(this.dim); this.dim = window.setTimeout(() => { if (!this.held?.got?.bad) this.w.world.glaze(); }, REST); }
  /** What is chosen may have gone out of the picture. */
  follow() { const { world, sel } = this.w; if (sel) world.seek(sel, false, ENOUGH); }
  // Where it went, for whoever doesn't see it, once it stays there.
  private speak(t: Thing) { clearTimeout(this.quiet); this.quiet = window.setTimeout(() => { if (this.w.sel === t && !this.held) this.w.tell(whereIs(this.w.doc, t), true); }, 700); }
  end() { clearTimeout(this.quiet); clearTimeout(this.dim); this.w.world.glaze(); }

  // ---------- held by a pointer ----------
  /** All that a pointer may mean, first what it means. */
  under(x: number, y: number, finger: boolean): Thing[] {
    const { doc, world } = this.w, { board, things } = doc, only = this.only && this.on(board), all = world.picks(x, y).map((k) => (k.part === 'ledge' ? this.records : k.thing)).filter((t) => !only || only.includes(t)), first = all[0], q = only ? null : world.windowAt(x, y, true); if (q) all.push(q); if (!finger || first && defOf(first).tops) return all;
    // a small thing before what it stands on, if a finger is near the middle of it
    const small = (only ?? things).filter((t) => defOf(t).tops).map((t) => { const { y: h, of } = standing(doc, t) as { y: number; of?: Thing }, [a, b] = world.eye.spot([t.at[0], h + 1, t.at[1]]); return { t, off: Math.hypot(a - x, b - y), of: of ?? null }; });
    const best = small.filter((s) => s.off < NEAR && (!first || s.of === first || only || defOf(first).lies && first !== board)).sort((a, b) => a.off - b.off)[0]; return best ? [best.t, ...all] : all;
  }
  /** The records on the wall. As long as nobody moves them they go with the sideboard. */
  get records(): Thing { const { sel, doc } = this.w; if (doc.shelf) return doc.shelf as Thing; const now = shelfOf(doc) as Thing; return sel && !sel.is ? Object.assign(sel, now) : now; }
  /** A pointer goes down here. Gives what it has got hold of. */
  press(x: number, y: number, finger: boolean): Thing | null {
    const { w } = this, all = this.under(x, y, finger), t = (this.deep && w.sel && all.includes(w.sel) ? w.sel : all[0]) ?? null, again = !!t && t === w.sel && !!this.tapped && Math.hypot(x - this.tapped[0], y - this.tapped[1]) < SPOT;
    this.tapped = [x, y]; if (!t) return null; if (w.sel !== t) { this.deep = false; w.choose(t); } this.next = again ? all[(all.indexOf(t) + 1) % all.length] : null;
    this.held = { ...this.was(), t, from: [x, y], finger, isNew: false }; return t;
  }
  private next: Thing | null = null;
  /** It went up again where it went down: a second tap means what is under it. */
  tap() { const t = this.next; this.held = this.next = null; if (t && t !== this.w.sel) { this.w.choose(t); this.deep = true; this.w.tell(this.name(t), true); } }
  /** One that was chosen by its name is moved wherever one touches it, also where something stands on it. */
  named() { this.deep = true; this.tapped = null; }
  name = (t: Thing) => (t.is ? defOf(t).name : 'Records on the wall');
  /** A new piece comes in under a pointer. It has to be in the room already. */
  bring(t: Thing, was: Was, finger: boolean) { this.held = { ...was, t, from: [0, 0], finger, isNew: true }; }
  remember = () => this.was();
  /** What is new was carried out of the room again. The room is as it was, and it can come in another time. */
  away() { const h = this.held, { w } = this; if (!h) return; this.held = null; this.undo(h); w.out(h.t); h.t.at = [-50, -50]; w.sel = null; this.show(); }
  /** The pointer is here now. What that means is only asked when the next picture is drawn (`tick`). */
  to(x: number, y: number, free: boolean) { const on = this.held ?? this.spin; if (!on) return; on.to = [x, y, free]; this.w.world.wake?.(); }
  /** Before every picture. */
  tick() { const h = this.held; if (h) { if (h.up) this.along(); if (h.to || h.up && h.sight !== this.w.world.sight) this.carried(); } else if (this.spin?.to) this.turned(); }
  // At the edge of the picture there is more room beyond it, so the view goes along, the faster the nearer the edge is. Not at once, and not where one took the thing or came in with it: only
  // once one goes further out there, or comes from the middle. Without movement it goes in steps.
  private along() {
    const h = this.held!, { world } = this.w, [x, y] = h.to ?? h.last!, now = performance.now(), near = (v: number, most: number) => { const e = Math.min(FEEL.edge, most * 0.16), k = (n: number) => 1 - Math.max(0, n) / e; return v < e ? k(v) : v > most - e ? -k(most - v) : 0; };
    const at: Cell = [near(x, world.w), near(y, world.h)], e = h.edge ??= { first: at, free: false, since: 0, then: 0 }; if (!at[0] && !at[1]) { e.free = true; e.since = 0; return; }
    const [dx, dy] = at.map((v, i) => (e.free || Math.abs(v) > Math.abs(e.first[i]) + 0.25 || v * e.first[i] < 0 ? v : 0)); if (!dx && !dy) { e.since = 0; return; } world.wake?.();
    if (!e.since) { e.since = now; e.then = 0; } if (now - e.since < FEEL.wait) return;
    if (world.calm) { if (now - e.then > 900) { e.then = now; world.drift(Math.sign(dx) * 0.25, Math.sign(dy) * 0.25); } return; }
    const by = FEEL.drift * Math.min(0.05, (now - (e.then || now)) / 1000) * Math.min(1, (now - e.since - FEEL.wait) / 400); e.then = now; world.drift(dx * by, dy * by);
  }
  private carried() {
    const h = this.held!, { w } = this, { doc, world } = w, [x, y, free] = h.last = h.to ?? h.last!, { t } = h; h.to = undefined; h.sight = world.sight;
    const on = h.hold ??= hold(doc, t, world.eye, h.from, { finger: h.finger, isNew: h.isNew, only: this.only, sides: SIDES, ...(h.isNew && { off: [0, 0] }) }), glass = isWindow(t), first = !h.up; let got = on.to(x, y, { free }); if (!got) return;
    const was = h.got, other = first || !was || !same(was.at, got.at) || was.side !== got.side || !was.bad !== !got.bad || was.on.length !== got.on.length; h.up = true;
    if (glass && !other) got = was!; // what it is as it hangs there is known already
    else if (other) {
      if (!glass) { if (!got.bad || FEEL.past === 'through') this.set(t, got, on.on); world.place({ thing: t, lift: t.side || defOf(t).lies || t === doc.board ? 0 : w.near ? 0.1 : 0.35 }); world.choose(t, !!got.bad); }
      else { const moved = h.way?.length; if (!got.bad) { const { at, side } = got, all = this.hang(t, { at, side }, h); if (all) { h.good = { at, side }; h.way = all; } else { h.way = []; got = { ...got, bad: true, on: [], why: 'There’s no room left for what hangs there' }; } } if (moved || h.way?.length) world.place({ thing: t, lift: 0 }); world.slide(t, !!got.bad); this.rest(); }
    }
    if (got.why && got.why !== h.why) w.tell(got.why); h.why = got.why; h.got = got;
    if (first) w.again();
  }
  /** It is put down, or with `why` it all is as before. False if nothing was held up. */
  letGo(why?: string): boolean {
    const h = this.held, turned = !!this.spin && this.stop(why); if (!h) return turned; if (h.to && !why) this.carried(); this.held = null; if (!h.up && !h.isNew) return turned; const { t } = h, { w } = this, at = why ? null : isWindow(t) ? h.good : h.hold?.drop(); this.tapped = null;
    if (at) { const way = this.made(this.hang(t, at, h, h.hold!.on)!); w.commit(h.before); w.tell(way ?? (h.isNew ? `${this.name(t)} added` : whereIs(w.doc, t)), !way); }
    else { this.undo(h); if (h.isNew) { w.out(t); w.sel = null; } w.tell(why ?? h.why ?? 'There’s no room for it there'); }
    this.show(); return true;
  }
  /** What is chosen goes to where one taps. */
  goTo(x: number, y: number) {
    const { w } = this, t = w.sel; if (!t) return; const was = this.was(), on = hold(w.doc, t, w.world.eye, [x, y], { off: [0, 0], only: this.only, sides: SIDES }), got = on.to(x, y), at = on.drop();
    if (!got || !at) { w.tell(got?.why ?? 'There’s no room for it there'); return; } const all = this.hang(t, { ...at, size: t.size }, was, on.on); if (!all) { this.undo(was); this.show(); w.tell('There’s no room left for what hangs there'); return; }
    w.commit(was.before); this.show(); const say = got.why ?? this.made(all); w.tell(say ?? whereIs(w.doc, t), !say);
  }

  // ---------- by keys and buttons ----------
  /** One arrow, to the right and towards us. `on`: the key is still held, so it's all one step for Undo. */
  step(dx: number, dz: number, { far = false, on = false } = {}) {
    if (this.held?.up || this.spin) return; const { w, only } = this, t = w.sel, k = only ? (far ? FEEL.more : FEEL.small) : far ? FEEL.stride : FEEL.step, way = `${dx} ${dz}`; if (!t) return; const a = only ? radians(only.deg!) : 0, c = Math.cos(a), s = Math.sin(a), by = [(dx * c + dz * s) * k, (dz * c - dx * s) * k]; // as one sees it
    const past = !on && this.stuck?.t === t && this.stuck.way === way, room = this.roomFor(t), got = nudge(room, t, by, { past, only }) as { at: Cell; side?: string; why: string | null; went: boolean }; this.stuck = null;
    if (got.went) {
      const say = this.push(t, { at: got.at, side: got.side ?? t.side }, on); if (say === false) { w.tell('There’s no room left for what hangs there'); return; }
      this.show(on); if (say) w.tell(say); this.speak(t); return;
    }
    if (on) return; const more = past ? null : nudge(room, t, by, { past: true, only }) as { side?: string; went: boolean }; if (more?.went) this.stuck = { t, way }; w.tell(more?.went ? (more.side ? 'That’s the corner. Once more goes round it.' : `${got.why}. Once more goes past it.`) : got.why ?? 'That’s as far as it goes');
  }
  /** To the next eighth, or by a little: to the left (1) or to the right (-1). */
  turn(way: 1 | -1, { little = false, on = false } = {}) { const t = this.w.sel; if (!t || this.held?.up || this.spin || t.side || !t.is) return; const at = this.origin(t); this.stand(t, at, (little ? turnTo(this.w.doc, t, t.deg! + way * FEEL.little, { at, only: this.only }) : eighth(this.w.doc, t, way, { at, only: this.only })) as Turned, on); }
  private stand(t: Thing, at: Cell, got: Turned, on: boolean) { const { w } = this; if (got.why) { w.tell(got.why); return; } const before = w.text; this.set(t, got); this.spun = { t, at, to: [...t.at] }; w.commit(before, on); this.show(); this.speak(t); }
  /** By the round handle. */
  grab(x: number, y: number) { const { w } = this, t = w.sel; if (!t || this.spin || this.held?.up) return; this.held = null; /* a finger that only rests on it */ const a = angleAt(w.doc, t, w.world.eye, [x, y]); if (a === null) return; this.spin = { ...this.was(), t, at: this.origin(t), off: t.deg! - a }; }
  private turned() {
    const s = this.spin!, { w } = this, { doc, world } = w, [x, y, free] = s.to!, { t } = s, a = angleAt(doc, t, world.eye, [x, y]); s.to = undefined; s.last = [x, y]; world.choose(t); /* the handle goes along with the finger, also where the thing is caught */ if (a === null) return; const base = this.only?.deg ?? 0, deg = free ? degrees(a + s.off) : degrees(base + pullTurn(a + s.off - base)), got = turnTo(doc, t, deg, { at: s.at, only: this.only }) as Turned;
    if (got.why) { if (got.why !== s.why) w.tell(got.why); s.why = got.why; return; } s.why = null; if (got.deg === t.deg && same(got.at, t.at)) return; const first = !s.up; s.up = true; this.set(t, got); world.place({ thing: t, lift: 0 }); world.choose(t); if (first) w.again();
  }
  private stop(why?: string) { const s = this.spin!, { w } = this; if (s.to && !why) this.turned(); this.spin = null; if (!s.up) { w.world.choose(w.sel); return false; } if (why) { this.undo(s); w.tell(why); } else { this.spun = { t: s.t, at: s.at, to: [...s.t.at] }; w.commit(s.before); w.tell(`Turned to ${s.t.deg} degrees`, true); } this.show(); return true; }

  // ---------- rugs, windows, and the records ----------
  size(size: string) {
    const { w } = this, t = w.sel; if (!t || sizeIn(t) === size) return; if (isWindow(t)) { this.pane(t, SIZES[t.is][1][size]); return; } const from = this.origin(t), at = nearest(w.doc, t, { at: from, size }, FEEL.slip) as Cell | null; if (!at) { w.tell(trouble(w.doc, t, { at: from, size }) ?? 'There’s no room for that size'); return; }
    const before = w.text; this.set(t, { at, size }); this.spun = { t, at: from, to: [...t.at] }; w.commit(before); this.show();
  }
  // A window grows from its sill, but a round one from its middle.
  private pane(t: Thing, size: Cell) {
    const { w } = this, from = this.origin(t), high = (this.spun?.t === t && same(this.spun.to, t.at) ? this.spun.high : undefined) ?? (t.size as Cell)[1], to: To = { at: [from[0], t.is === 'round' ? from[1] : from[1] + (size[1] - high) / 2], side: t.side, size }, room = this.roomFor(t), at = nearest(room, t, to, FEEL.slip) as Cell | null;
    const say = at ? this.push(t, { ...to, at }) : false; if (say === false) { w.world.choose(t); w.tell((!at && trouble(room, t, to)) || 'There’s no room for that size'); return; }
    this.spun = { t, at: from, to: [...t.at], high }; this.show(); if (say) w.tell(say);
  }
  /** Whether another rug lies on this one. */
  covered(t: Thing) { const { doc } = this.w, rugs = doc.things.filter((o) => defOf(o).lies); return rugs.slice(rugs.indexOf(t) + 1).some((o) => (standing({ ...doc, things: [t, o] }, o) as { under: number }).under > 0); }
  toTop() {
    const { w } = this, t = w.sel, { things } = w.doc; if (!t) return; const before = w.text, was = [...things], last = things.findLast((o) => defOf(o).lies)!; things.splice(things.indexOf(t), 1); things.splice(things.indexOf(last) + 1, 0, t);
    const why = things.filter((o) => defOf(o).lies).map((o) => trouble(w.doc, o)).find(Boolean); if (why) { things.splice(0, things.length, ...was); w.tell(why); return; } w.commit(before); this.show();
  }
  /** The records go where the sideboard goes again. */
  backToBoard() { const { w } = this, { shelf } = w.doc; if (!shelf) return; const before = w.text; w.doc.shelf = null; const why = trouble(w.doc, shelfOf(w.doc)); if (why) { w.doc.shelf = shelf; w.tell(why); return; } w.commit(before); w.sel = this.records; this.show(); }
  /** What stands on it. */
  on = (t: Thing) => (t.is ? riders(this.w.doc, t) as Thing[] : []);
}
