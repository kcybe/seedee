// Furnishing one's lounge: the pieces to choose from, what the walls and the floor are of, the light, and whole rooms to begin with. Everything can be done with a
// pointer, a finger or the keyboard. What one chooses from lies below the room, on the page itself: a line for what it is about, one for what is asked of it, and the
// pieces. They stay when a thing in the room is chosen, and only the lines over them turn to it. This draws no room: `world` does that (lounge/world.js), so load it
// only once there is one.
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent as Pointer, type ReactNode } from 'react';
import { LAMPS, LEDGE, MOST, boardAt, lampsIn, nearest, readRoom, standing, writeRoom } from '~/lounge/doc.js';
import { PLACES } from '~/lounge/grid.js';
import { FLOORS, WALLS } from '~/lounge/finishes.js';
import { KINDS, PIECES } from '~/lounge/pieces.js';
import { byId, drawCover } from '~/lounge/records.js';
import { ROOMS, begin } from '~/lounge/rooms.js';
import { SHELLS } from '~/lounge/shells.js';
import { cellAt, cellOf, findCell, firstWrong, hookAt, indoors, placeOf, put, rest, riding, turn, wrong } from '~/lounge/steps.js';
import { hue, isColour } from '~/lounge/tints.js';
import { Check, Down, Glass, Left } from './icons';
import type { Room } from '../../../server/app/types.ts';
import './decorate.css';

// The room as lounge/places.js has it, and not as it is written down: that is what `Room` is.
type Cell = [number, number];
type Thing = { is: string; at: Cell; deg?: number; side?: string; tint: string; size?: string; disc?: string | null; cell?: Cell; low?: boolean };
type Doc = { look: string; shell: string; board: Thing; things: Thing[]; ledge: string[]; shelf: { side: string; at: Cell } | null; finish?: Room['finish'] };
type Tints = Record<string, [string, string]>;
interface Def { name: string; kind: string; style?: string; tints: Tints; size: [number, number]; high?: number; any?: boolean; floor?: boolean; wall?: boolean; lies?: boolean; hangs?: number; tops?: boolean; top?: number; holds?: boolean; fixed?: boolean; lamp?: object; round?: boolean }
type Point = { x: number; y: number; z: number };
/** What decorating asks of the room that is drawn. Places on the screen are counted from its own corner. */
export interface World {
  w: number; h: number; deco?: boolean; aim: { deco: number; x: number }; look: { x: number }; order?: string[];
  show(doc: unknown, ids: string[]): void; place(but?: { thing: unknown; lift: number } | null): void; choose(t: unknown, bad?: boolean): void; pick(x: number, y: number): { thing: Thing } | null;
  onFloor(x: number, y: number): Point | null; onHeight(x: number, y: number, h: number): Point | null; onWall(x: number, y: number): Point | null;
  turn(dx: number, dy: number): void; nearer(by: number): void; wake?: () => void;
}

const defs = PIECES as unknown as Record<string, Def>, shells = SHELLS as unknown as Record<string, { name: string; look: string; wall: string; dark: boolean; places: string[] }>, rooms = ROOMS as unknown as Record<string, { name: string; line: string; style?: string; room: Room }>, records = byId as Record<string, { id: string; title: string; artist: string }>;
const read = (room: unknown) => readRoom(room) as unknown as Doc | null, written = (doc: Doc) => JSON.stringify(writeRoom(doc));
const walls = WALLS as unknown as Tints, floors = FLOORS as unknown as Tints;
// Drawn on the workbench. Each is fetched when it comes into sight, so none may end up in the code.
const SMALL = Object.fromEntries(Object.entries(import.meta.glob<string>('../lounge/small/*.webp', { eager: true, query: '?url&no-inline', import: 'default' })).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v]));
const STYLES: Record<string, string> = { library: 'Library', cabin: 'Cabin', deco: 'Art deco', white: 'White studio', tearoom: 'Tearoom', fifties: 'Fifties', loft: 'Loft', pop: 'Pop', neon: 'Neon', seventies: 'Seventies', boho: 'Boho' };
const styleOf = (def: Def) => (def.style ? STYLES[def.style] ?? def.style : 'Basics');
const PAINTS: [string, string][] = [['White', '#f4f2ec'], ['Chalk', '#dcd6c8'], ['Blush', '#e3b7a8'], ['Clay', '#b9684a'], ['Mustard', '#d3a13a'], ['Sage', '#8b9d83'], ['Forest', '#22402f'], ['Sky', '#a9c3d2'], ['Petrol', '#1f4752'], ['Ink', '#1d2735'], ['Plum', '#4b2740'], ['Walnut', '#5a3826'], ['Soot', '#232224']];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), low = (s: string) => s[0].toLowerCase() + s.slice(1), its = (t: Thing) => `The ${low(defs[t.is].name)}`;
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(max-width: 700px)'), usePhone = () => useSyncExternalStore((f) => { phone.addEventListener('change', f); return () => phone.removeEventListener('change', f); }, () => phone.matches); // as in decorate.css
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const UNDO = 'M8.5 5L4.5 9l4 4M5 9h9a5 5 0 010 10h-4', REDO = 'M15.5 5l4 4-4 4M19 9h-9a5 5 0 000 10h4', CCW = 'M4.5 5v5h5M5 10a7.500 7.500 0 11-.5 4.500', CW = 'M19.500 5v5h-5M19 10a7.500 7.500 0 10.5 4.500', BIN = 'M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 12.500h9.400L17.500 7M10.200 10.500v5.500M13.800 10.500v5.500';

// ---------- what is done to the room ----------
// One of these lives as long as somebody decorates. The document in it is changed in place, because the room knows each thing by itself and only moves what was moved.
class Work {
  past: string[] = []; future: string[] = []; sel: Thing | null = null; clock = 0;
  good: { t: Thing; state: Map<Thing, Thing>; before: string } | null = null; // how it was when what is being moved last stood well
  grip: { t: Thing; before: string; state: Map<Thing, Thing>; off: Point; isNew?: boolean; up?: boolean; why?: string | null } | null = null;
  trial: string | null = null; // how it was before a colour that is still being mixed
  given = '';
  constructor(public doc: Doc, public world: World, public mine: string[], public tell: (s: string, seen?: boolean) => void, public again: () => void, public change: (doc: Room) => void) { this.given = this.text; }
  get text() { return written(this.doc); }
  get all() { return [this.doc.board, ...this.doc.things]; }
  // What is on a wall comes after all that stands on the floor, here as when it is written down.
  into(t: Thing) { const { things } = this.doc, i = things.findIndex((o) => o.side); things.splice(t.side || i < 0 ? things.length : i, 0, t); }
  out(t: Thing) { const { things } = this.doc, i = things.indexOf(t); if (i >= 0) things.splice(i, 1); rest(this.doc); }

  // `before`: how the room was; `same`: a further step of the last change
  commit(before: string, same = false) {
    const now = this.text; if (now === before) return;
    if (!(same && this.past.length && this.clock && performance.now() - this.clock < 1500)) this.past.push(before);
    this.clock = same ? performance.now() : 0; if (this.past.length > 100) this.past.shift();
    this.future = []; this.give();
  }
  give() { this.given = this.text; this.change(JSON.parse(this.given) as Room); }
  // Another document. What is as before in it stays the same object, so that it isn't built again.
  take(next: Doc) {
    const old = [...this.doc.things], keep = (t: Thing) => { const i = old.findIndex((o) => o.is === t.is && o.tint === t.tint && o.disc === t.disc); if (i < 0) return t; const [o] = old.splice(i, 1); delete o.cell; delete o.low; delete o.size; return Object.assign(o, t); };
    next.things = next.things.map(keep); next.board = Object.assign(this.doc.board, next.board); this.doc = next; this.good = null; this.trial = null;
    if (this.sel && !this.all.includes(this.sel)) this.sel = null;
    this.world.show(this.doc, this.mine); this.world.choose(this.sel); this.again();
  }
  back(from: string[], to: string[], said: string) { this.settle(); if (!from.length) return; to.push(this.text); this.clock = 0; this.take(read(from.pop()!)!); this.give(); this.tell(said, true); }
  undo() { this.back(this.past, this.future, 'Undone'); }
  redo() { this.back(this.future, this.past, 'Done again'); }

  // Moving. A thing may be carried over places where it can't stand, and says so; it goes back to the last good one if it's left there.
  first(): string | null { const f = firstWrong(this.doc) as [Thing, string] | null; return f && (this.doc.things.includes(f[0]) ? `${its(f[0])} is in the way` : f[1]); }
  wrong(t: Thing): string | null { return t === this.doc.board ? this.first() : wrong(this.doc, t) ?? (riding(this.doc, t) as Thing[]).map((r) => wrong(this.doc, r)).find(Boolean) ?? null; }
  state = () => new Map(this.all.map((t) => [t, { ...t, at: [...t.at] as Cell, cell: t.cell, low: t.low }]));
  put(m: Map<Thing, Thing>) { for (const [t, v] of m) Object.assign(t, v); }
  move(t: Thing, at: Cell | string, lift = 0) {
    put(this.doc, t, at); const why = this.wrong(t); this.world.place(lift ? { thing: t, lift } : null); this.world.choose(t, !!why); return why;
  }
  settle() { // put down what is held where it last stood well
    if (!this.good) return; const { t, state } = this.good; this.good = null; if (!this.all.includes(t) || !this.wrong(t)) return;
    this.put(state); this.world.place(); this.world.choose(this.sel);
  }
  choose(t: Thing | null) { if (this.sel !== t) { this.settle(); this.mixed(); this.clock = 0; } this.sel = t; this.world.choose(t); this.again(); }

  full(is: string) { const s = defs[is].lamp && lampsIn(this.doc) >= LAMPS ? 'Four lamps are as many as a room can have' : this.doc.things.length >= MOST ? `A room holds ${MOST} things` : null; if (s) this.tell(s); return !!s; }
  // It isn't in the room yet, so it is where nothing can be standing on it.
  make(is: string): Thing { const d = defs[is]; return { is, at: [-50, -50], ...(d.wall ? { side: 'back' } : { deg: 0 }), tint: Object.keys(d.tints)[0], ...(d.holds ? { disc: this.mine.find((id) => !this.doc.things.some((t) => t.disc === id)) ?? this.mine[0] ?? null } : {}) }; }
  add(is: string) {
    const d = defs[is], { world, doc } = this; if (this.full(is)) return false; this.settle(); /* first, or the place that is found is free only for as long as something is held */ const mid = world.onFloor(world.w / 2, world.h * 0.55), t = this.make(is);
    const at = findCell(doc, { ...t, cell: d.wall ? hookAt(clamp(world.look.x, -10, 10), 14) : cellAt(mid?.x ?? 0, clamp(mid?.z ?? 0, -8, 8)) }) as Cell | null;
    if (!at) { this.tell(d.wall ? 'There’s no room left on the wall' : `There’s no room for ${d.lies ? 'another rug' : 'it'}`); return false; }
    const before = this.text; this.into(t); put(doc, t, at); this.commit(before); world.place(); this.sel = t; world.choose(t); this.again(); this.tell(`${d.name} added`, true); return true;
  }
  remove() {
    const t = this.sel; if (!t) return; if (t === this.doc.board) { this.tell('The sideboard stays. It can stand elsewhere.'); return; }
    this.settle(); const before = this.text; this.out(t);
    this.commit(before); this.sel = null; this.world.place(); this.world.choose(null); this.tell(`${its(t)} is gone. Undo brings it back.`); this.again();
  }
  turn(by: number) {
    const t = this.sel; if (!t || t === this.doc.board || defs[t.is].wall) return; this.settle(); const before = this.text, old = this.state(), was = t.deg!; let why: string | null = null;
    for (let i = 1; i <= 8; i++) { turn(this.doc, t, t.deg! + by * 45); why = this.wrong(t); if (!why) break; } // over the ways it can't stand
    if (why) this.put(old); if (t.deg === was) { this.tell(`There’s no room to turn ${low(its(t))}`); return; }
    this.commit(before, true); this.world.place(); this.world.choose(t); this.again();
  }
  step(dx: number, dy: number) {
    const t = this.sel; if (!t) return; this.good ??= { t, state: this.state(), before: this.text }; let at: Cell | string; const [x, y] = cellOf(t) as Cell;
    if (t === this.doc.board) { const p = shells[this.doc.shell].places, i = p.indexOf(placeOf(t)!) + (dx || dy); at = p[(i + p.length) % p.length]; }
    else at = defs[t.is].wall ? [clamp(x + dx, 1, 31), clamp(y - dy, 1, 24)] : [clamp(x + dx, 0, 13), clamp(y + dy, 0, 11)];
    const why = this.move(t, at); if (why) { this.tell(why); return; }
    this.commit(this.good.before, true); this.good = null; this.again(); if (t === this.doc.board) this.tell(PLACES[placeOf(t) as keyof typeof PLACES][0] as string, true);
  }
  stand(p: string) { this.settle(); const before = this.text, old = this.state(), t = this.doc.board, why = this.move(t, p); if (why) { this.put(old); this.world.place(); this.world.choose(t); this.tell(why); } else this.commit(before); this.again(); }

  // A change that shows at once. While a colour is being mixed (`trying`) it isn't written down; that is done once, at the end.
  alter(f: () => void, trying = false) {
    this.settle(); const before = this.trial ?? this.text; f(); if (trying) this.trial = before; else { this.trial = null; this.commit(before); }
    this.world.show(this.doc, this.mine); this.world.choose(this.sel); this.again();
  }
  mixed() { const b = this.trial; if (b === null) return; this.trial = null; this.commit(b); this.again(); }
  // The light brings another window and other places for the sideboard, so some things may have to move.
  light(shell: string) {
    if (shell === this.doc.shell) return; this.settle(); const before = this.text, was = shells[this.doc.shell], next = read({ ...(JSON.parse(before) as Room), shell, look: this.doc.look === was.look ? shells[shell].look : this.doc.look })!; let moved = 0, gone = 0;
    for (let f; (f = firstWrong(next) as [Thing, string] | null) && next.things.includes(f[0]) && moved + gone < MOST * 2;) {
      const [t] = f, at = findCell({ ...next, things: next.things.filter((o) => o !== t) }, t) as Cell | null;
      if (at && moved < MOST) { put(next, t, at, (riding(next, t) as Thing[]).filter((o) => !o.cell)); moved++; } else { next.things.splice(next.things.indexOf(t), 1); rest(next); gone++; }
    }
    if (next.shelf) { const at = nearest(next, next.shelf, next.shelf, Infinity) as Cell | null; next.shelf = at && { ...next.shelf, at }; } // the records make way for a window too
    this.take(next); this.commit(before); this.again();
    this.tell(gone ? `${gone === 1 ? 'One thing' : `${gone} things`} didn’t fit there. Undo brings the room back.` : moved ? `${moved === 1 ? 'One thing' : `${moved} things`} had to move a little` : shells[shell].name, !gone && !moved);
  }
  furnish(name: string) { this.settle(); const before = this.text, next = read(begin(name, this.mine)); if (!next) return; this.sel = null; this.take(next); this.commit(before); this.again(); this.tell(this.text === before ? 'That’s the room you have' : 'Undo brings your room back'); }

  // ---------- held by a finger ----------
  heldAt(t: Thing, x: number, y: number) { const d = defs[t.is], { world } = this; return d.wall ? (t.side === 'back' ? world.onWall(x, y) : null) : world.onHeight(x, y, d.hangs ?? (t === this.doc.board || d.lies ? 0 : Math.min(3, (d.high ?? 0) * 0.35))); }
  take_(t: Thing, x: number, y: number) { if (this.sel !== t) this.choose(t); else { this.settle(); this.mixed(); } const p = this.heldAt(t, x, y), s = t === this.doc.board ? { x: 0, y: 0, z: 0 } : standing(this.doc, t) as Point; if (p) this.grip = { t, state: this.state(), before: this.text, off: { x: s.x - p.x, y: s.y - p.y, z: s.z - p.z } }; }
  carry(x: number, y: number) { // what is held, to where the finger is
    const g = this.grip!, { t, off } = g, p = this.heldAt(t, x, y); if (!p) return; const d = defs[t.is], board = t === this.doc.board; let at: Cell | string;
    if (board) at = shells[this.doc.shell].places.map((k): [string, number] => { const [, X, Z] = PLACES[k as keyof typeof PLACES] as [string, number, number]; return [k, Math.hypot(X - p.x, Z - p.z)]; }).sort((a, b) => a[1] - b[1])[0][0];
    else at = (d.wall ? hookAt(p.x + off.x, p.y + off.y) : indoors(t, cellAt(p.x + off.x, p.z + off.z))) as Cell;
    if (g.up && `${at}` === `${board ? placeOf(t) : cellOf(t)}`) return;
    const first = !g.up, had = g.why; g.up = true; g.why = this.move(t, at, d.wall || d.lies || board ? 0 : 0.35); if (g.why && g.why !== had) this.tell(g.why); if (first) this.again();
  }
  letGo() {
    const g = this.grip; this.grip = null; if (!g?.up) return false; const { t } = g;
    if (g.why) { this.tell(g.why); this.put(g.state); /* also what a new table picked up on its way */ if (g.isNew) { this.out(t); this.sel = null; } } else { this.commit(g.before); if (g.isNew) this.tell(`${defs[t.is].name} added`, true); }
    this.good = null; this.world.place(); this.world.choose(this.sel); this.again(); return true;
  }
}

// ---------- the parts ----------
// A row that slides, of buttons that are one stop for the keyboard; the arrows go along it.
function Strip({ label, className = '', children, ...props }: { label: string; className?: string; children: ReactNode } & React.ComponentProps<'div'>) {
  const box = useRef<HTMLDivElement>(null), items = () => [...box.current!.querySelectorAll<HTMLButtonElement>('button')], stop = (to?: Element | null) => { const all = items(), on = all.includes(to as HTMLButtonElement) ? to : all.find((b) => b.ariaPressed === 'true') ?? all[0]; for (const b of all) b.tabIndex = b === on ? 0 : -1; };
  useLayoutEffect(() => { if (!box.current!.contains(document.activeElement)) stop(); else stop(document.activeElement); });
  useLayoutEffect(() => { const el = box.current!, on = el.querySelector('[aria-pressed=true]')?.getBoundingClientRect(), r = el.getBoundingClientRect(); if (on && on.right > r.right) el.scrollLeft += on.left - r.left - (r.width - on.width) / 2; }, []); // what is chosen is in sight
  useEffect(() => { // a wheel only goes up and down
    const el = box.current!, roll = (e: WheelEvent) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) { e.preventDefault(); el.scrollLeft += e.deltaY; } }; el.addEventListener('wheel', roll, { passive: false }); return () => el.removeEventListener('wheel', roll);
  }, []);
  const keys = (e: KeyboardEvent) => {
    const all = items(), at = all.indexOf(e.target as HTMLButtonElement), to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[e.key]; if (at < 0 || to === undefined) return;
    e.preventDefault(); const b = all[clamp(to, 0, all.length - 1)]; stop(b); b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
  };
  return <div {...props} ref={box} className={`deco-strip ${className}`} role="group" aria-label={label} onKeyDown={keys} onFocus={(e) => stop(e.target)}>{children}</div>;
}
const Small = ({ of }: { of: string }) => (SMALL[of] ? <img src={SMALL[of]} alt="" loading="lazy" decoding="async" draggable={false} /> : <i />);
const Dot = ({ colour, name, on, pick }: { colour: string; name: string; on: boolean; pick(): void }) => <button type="button" className="deco-dot" style={{ '--c': colour } as CSSProperties} aria-label={name} title={name} aria-pressed={on} onClick={pick} />;

function toHsv(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b);
  return [!d ? 0 : v === r ? (((g - b) / d + 6) % 6) * 60 : v === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60, v ? d / v : 0, v];
}
const toHex = ([h, s, v]: [number, number, number]) => `#${[5, 3, 1].map((n) => { const k = (n + h / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0'); }).join('')}`;

/** Any colour. `pick` is called with every move, with `true` until it is settled. */
function Mixer({ colour, near, pick, shut, aside }: { colour: string; aside: string; near: string[]; pick(hex: string, trying: boolean): void; shut(): void }) {
  // grey has no hue and black no strength, so what was set last is kept beside the colour
  const [hsv, setHsv] = useState(() => toHsv(colour)), [typed, setTyped] = useState<string | null>(null), last = useRef(colour), due = useRef(0), box = useRef<HTMLDivElement>(null), [h, s, v] = hsv;
  useEffect(() => { if (colour !== last.current) { last.current = colour; setHsv(toHsv(colour)); setTyped(null); } }, [colour]);
  useEffect(() => { box.current?.querySelector<HTMLElement>('[role=slider]')?.focus({ preventScroll: true }); return () => cancelAnimationFrame(due.current); }, []);
  const send = (next: [number, number, number], trying: boolean) => { const hex = toHex(next); setHsv(next); setTyped(null); last.current = hex; cancelAnimationFrame(due.current); if (trying) due.current = requestAnimationFrame(() => pick(hex, true)); else pick(hex, false); }; // once for a picture is enough
  const at = (e: Pointer<HTMLDivElement>): [number, number, number] => { const r = e.currentTarget.getBoundingClientRect(); return [h, clamp((e.clientX - r.left) / r.width, 0, 1), 1 - clamp((e.clientY - r.top) / r.height, 0, 1)]; };
  const keys = (e: KeyboardEvent) => { const a = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!a) return; e.preventDefault(); const by = e.shiftKey ? 0.1 : 0.02; send([h, clamp(s + a[0] * by, 0, 1), clamp(v + a[1] * by, 0, 1)], false); };
  return (
    <div className="deco-mixer deco-card" data-aside={aside} role="group" aria-label="Any colour" ref={box}>
      <div className="deco-pad" role="slider" tabIndex={0} aria-label="Strength and light" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s * 100)} aria-valuetext={`Strength ${Math.round(s * 100)}, light ${Math.round(v * 100)}`} style={{ '--h': h, '--s': s, '--v': v } as CSSProperties} onKeyDown={keys}
        onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); send(at(e), true); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) send(at(e), true); }} onPointerUp={(e) => send(at(e), false)} onPointerCancel={() => send(hsv, false)}><i style={{ background: toHex(hsv) }} /></div>
      <input type="range" className="deco-hue" min={0} max={359} value={Math.round(h) % 360} aria-label="Hue" style={{ '--h': h } as CSSProperties} onChange={(e) => send([+e.target.value, s, v], true)} onPointerUp={() => send(hsv, false)} onKeyUp={() => send(hsv, false)} />
      <label>Code<input type="text" value={typed ?? toHex(hsv)} maxLength={7} spellCheck={false} autoCapitalize="off" autoComplete="off" aria-invalid={typed !== null && !isColour(`#${typed.replace('#', '').toLowerCase()}`) || undefined}
        onChange={(e) => { const hex = `#${e.target.value.trim().replace('#', '').toLowerCase()}`; setTyped(e.target.value); if (isColour(hex)) { last.current = hex; setHsv(toHsv(hex)); pick(hex, false); } }} onBlur={() => setTyped(null)} /></label>
      <button type="button" className="deco-plain" aria-label="Done with this colour" title="Done" onClick={shut}><Check /></button>
      {near.length > 0 && <div className="deco-near"><span aria-hidden="true">In this room</span><Strip label="Colours in this room">{near.map((c) => <Dot key={c} colour={c} name={c} on={c === toHex(hsv)} pick={() => send(toHsv(c), false)} />)}</Strip></div>}
    </div>
  );
}

function Cover({ id }: { id: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = canvas.current!, seen = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; seen.disconnect(); drawCover(c.getContext('2d'), records[id], 0, 0, 192); }); seen.observe(c); return () => seen.disconnect(); }, [id]);
  return <canvas ref={canvas} width={192} height={192} aria-hidden="true" />;
}
const Covers = ({ label, note, ids, on, pick }: { label: string; note: ReactNode; ids: string[]; on(id: string): boolean; pick(id: string): void }) => (
  <Strip label={label} className="deco-tiles deco-covers"><p aria-hidden="true">{note}</p>{ids.filter((id) => records[id]).map((id) => <button key={id} type="button" aria-label={`${records[id].title}, ${records[id].artist}`} title={records[id].title} aria-pressed={on(id)} onClick={() => pick(id)}><Cover id={id} /><Check /></button>)}</Strip>
);

type Tab = 'pieces' | 'walls' | 'light' | 'rooms';
const TABS: Record<Tab, string> = { pieces: 'Pieces', walls: 'Walls and floor', light: 'Light', rooms: 'Rooms' };

/** `doc` is how the room is, `mine` the discs of whoever lives there, those shown first in front. `change` gives the room after each step, `done` is for leaving. */
// `tray` hears how much of the panel's height what one chooses from needs, and the room gets out of its way.
export function Decorate({ world, doc, mine, change, done, tray }: { world: World; doc: Room; mine: string[]; change(doc: Room): void; done(): void; tray?(high: number): void }) {
  const [, again] = useReducer((n: number) => n + 1, 0), [said, setSaid] = useState({ text: '', on: false }), [tab, setTab] = useState<Tab>('pieces'), [mixing, setMixing] = useState(false), [side, setSide] = useState<'wall' | 'floor'>('wall');
  const [kind, setKind] = useState(''), [style, setStyle] = useState(''), [words, setWords] = useState('');
  const floor = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null), hush = useRef(0), out = useRef({ change, done }), small = usePhone(); out.current = { change, done };
  // What can be seen in the room is only said to whoever can't see it.
  const tell = (text: string, seen = false) => { setSaid({ text, on: !seen }); clearTimeout(hush.current); hush.current = window.setTimeout(() => setSaid((s) => ({ ...s, on: false })), 2800); };
  const work = useRef<Work>(null); work.current ??= new Work(read(JSON.parse(JSON.stringify(doc)))!, world, mine, tell, again, (d) => out.current.change(d));
  const w = work.current, { sel } = w, def = sel && defs[sel.is], board = !!sel && sel === w.doc.board; w.mine = mine; w.world = world;

  useEffect(() => {
    world.deco = true; world.aim.deco = 1; world.show(w.doc, mine); world.choose(w.sel); world.wake?.(); floor.current?.focus({ preventScroll: true });
    return () => { w.letGo(); w.settle(); w.mixed(); world.deco = false; world.aim.deco = 0; world.choose(null); world.wake?.(); clearTimeout(hush.current); };
  }, [world]);
  // It was changed somewhere else, on another device perhaps.
  useEffect(() => { const next = read(JSON.parse(JSON.stringify(doc))); if (next && written(next) !== w.given && !w.grip) { w.past = []; w.future = []; w.take(next); w.given = w.text; } }, [doc]);
  useEffect(() => { setMixing(false); w.mixed(); }, [sel, tab, side]);
  // As high as the highest of what was there so far, or the room would move with everything that is pressed.
  const high = useRef(0), told = useRef(tray); told.current = tray;
  useLayoutEffect(() => {
    let wide = innerWidth; const el = foot.current!, look = () => { if (wide !== innerWidth) { wide = innerWidth; high.current = 0; el.style.minHeight = ''; } const n = Math.max(high.current, ...[...el.children].filter((o) => !o.matches('.deco-mixer')).map((o) => (o as HTMLElement).offsetHeight)); if (n === high.current) return; high.current = n; el.style.minHeight = `${n}px`; told.current?.(n + parseFloat(getComputedStyle(el).getPropertyValue('--off'))); };
    const seen = new ResizeObserver(look), kept = new MutationObserver(() => { seen.disconnect(); for (const o of el.children) seen.observe(o); }); kept.observe(el, { childList: true }); for (const o of el.children) seen.observe(o); look(); addEventListener('resize', look);
    return () => { seen.disconnect(); kept.disconnect(); removeEventListener('resize', look); high.current = 0; told.current?.(0); };
  }, []);

  useEffect(() => { if (document.activeElement === document.body) floor.current?.focus({ preventScroll: true }); }); // what had the focus is gone
  const focusThing = () => requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[aria-current=true]')?.focus({ preventScroll: true })), toTray = () => requestAnimationFrame(() => foot.current?.querySelector<HTMLElement>('.deco-tabs [aria-pressed=true]')?.focus({ preventScroll: true }));
  const leave = () => { const inside = list.current?.contains(document.activeElement) || foot.current?.contains(document.activeElement); w.choose(null); if (inside) toTray(); };
  const bin = () => { const inList = list.current?.contains(document.activeElement), i = w.all.indexOf(sel!); w.remove(); if (w.sel) return; if (inList) requestAnimationFrame(() => list.current?.querySelectorAll('button')[Math.min(i, w.all.length - 1)]?.focus()); else toTray(); };

  const settled = () => { setMixing(false); w.mixed(); requestAnimationFrame(() => foot.current?.querySelector<HTMLElement>('.deco-any')?.focus({ preventScroll: true })); };

  // The keys, before anything else gets them: the arrows would move the shelf, and Escape would leave the room.
  useEffect(() => {
    const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const key = (e: globalThis.KeyboardEvent) => {
      const k = e.key, a = ARROWS[k], mod = e.ctrlKey || e.metaKey, el = e.target as HTMLElement, own = () => { e.preventDefault(); e.stopPropagation(); }; if (!el.closest) return;
      const bar = el.closest('.bar'); if (bar && (k !== 'Escape' || bar.querySelector('[aria-expanded=true]'))) return; // what is over the room has keys of its own
      if (k === 'Escape') { own(); if (w.grip?.up) { w.grip.why = 'Left as it was'; w.letGo(); } else if (el.closest('.deco-mixer')) settled(); else if (w.sel) leave(); else if (list.current?.contains(el)) toTray(); else out.current.done(); return; }
      if (w.grip?.up) { own(); return; } // what a finger holds is put down first
      if (el.matches('input[type=text], input[type=search], select')) return;
      if (mod && k.toLowerCase() === 'z') { own(); if (e.shiftKey) w.redo(); else w.undo(); return; }
      if (mod && k.toLowerCase() === 'y') { own(); w.redo(); return; }
      if (mod || e.altKey) return;
      const row = a && el.closest('.deco-strip, [role=slider], input[type=range]');
      if (w.sel && !row) {
        if (a) { own(); w.step(...a); return; }
        if (k === 'r' || k === 'R') { own(); w.turn(e.shiftKey ? 1 : -1); return; }
        if (k === 'Delete' || k === 'Backspace') { own(); bin(); return; }
      }
      if (row) return;
      if (a && el === floor.current) { own(); world.turn(-a[0] * 0.09, a[1] * -0.09); } else if ('+=-'.includes(k)) { own(); world.nearer(k === '-' ? -0.2 : 0.2); }
    };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  });

  // ---------- fingers, mouse and wheel ----------
  const down = useRef(new Map<number, { x: number; y: number; x0: number; y0: number; far?: boolean }>()), pinch = useRef(0), looked = useRef(0);
  const at = (e: { clientX: number; clientY: number }): [number, number] => { const r = floor.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const apart = () => { const [a, b] = down.current.values(); return Math.hypot(a.x - b.x, a.y - b.y); };
  const press = (e: Pointer<HTMLDivElement>) => {
    if (e.button || (w.grip && !down.current.size)) return; const [x, y] = at(e); e.currentTarget.setPointerCapture(e.pointerId); down.current.set(e.pointerId, { x, y, x0: x, y0: y });
    if (down.current.size === 2) { pinch.current = apart(); w.letGo(); w.grip = null; return; }
    const t = down.current.size === 1 && world.pick(x, y)?.thing; if (t) w.take_(t, x, y);
  };
  const drag = (e: Pointer<HTMLDivElement>) => {
    const d = down.current.get(e.pointerId), [x, y] = at(e);
    if (!d) { const now = performance.now(); if (e.pointerType === 'mouse' && now - looked.current > 70) { looked.current = now; e.currentTarget.toggleAttribute('data-over', !!world.pick(x, y)); } return; }
    const dx = x - d.x, dy = y - d.y; d.x = x; d.y = y; d.far ||= Math.hypot(x - d.x0, y - d.y0) > (e.pointerType === 'mouse' ? 4 : 9); if (!d.far) return;
    if (down.current.size === 2) { const now = apart(); world.nearer((now - pinch.current) / 260); pinch.current = now; } else if (w.grip) w.carry(x, y); else world.turn(dx / world.w, dy / world.h);
  };
  const lift = (e: Pointer<HTMLDivElement>) => { const d = down.current.get(e.pointerId); if (!d) return; down.current.delete(e.pointerId); if (w.letGo() || d.far || down.current.size || e.type === 'pointercancel') return; if (!world.pick(d.x, d.y)) w.choose(null); };
  useEffect(() => { const el = floor.current!, roll = (e: WheelEvent) => { e.preventDefault(); world.nearer(-e.deltaY * (e.deltaMode ? 24 : 1) * (e.ctrlKey ? 0.01 : 0.0016)); }; el.addEventListener('wheel', roll, { passive: false }); return () => el.removeEventListener('wheel', roll); }, [world]);

  // Out of the tray. Sideways it slides, upwards a piece comes out of it: a browser makes up its own mind about what lies between, so it's told.
  const pulled = useRef(false);
  const pull = (e: Pointer<HTMLButtonElement>, is: string) => {
    if (e.button) return; const id = e.pointerId, x0 = e.clientX, y0 = e.clientY, mouse = e.pointerType === 'mouse', b = e.currentTarget, before = w.text; let on = false, wide = false; pulled.current = false;
    const steer = (m: TouchEvent) => { const t = m.touches[0], dx = Math.abs(t.clientX - x0), dy = y0 - t.clientY; if ((wide ||= dy > dx) && m.cancelable) m.preventDefault(); };
    const go = (m: globalThis.PointerEvent) => {
      if (m.pointerId !== id) return; const dx = m.clientX - x0, dy = m.clientY - y0;
      if (!on) { if (mouse ? Math.hypot(dx, dy) < 7 : !(dy < -12 && -dy > Math.abs(dx))) return; on = pulled.current = true; if (w.grip || w.full(is)) return stop(); w.settle(); w.choose(null); w.grip = { t: w.make(is), state: w.state(), before, isNew: true, off: { x: 0, y: 0, z: 0 } }; try { b.setPointerCapture(id); } catch { /* it let go already */ } }
      const g = w.grip; if (!g) return stop();
      if (!w.doc.things.includes(g.t)) { const r = foot.current?.getBoundingClientRect(); if (r && m.clientY > r.top - 6) return; w.into(g.t); w.sel = g.t; }
      w.carry(...at(m));
    };
    const stop = () => { removeEventListener('pointermove', go); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); b.removeEventListener('touchmove', steer); };
    const end = (m: globalThis.PointerEvent) => { if (m.pointerId !== id) return; stop(); if (on) { if (m.type === 'pointercancel' && w.grip) w.grip.why ??= 'It slipped'; w.letGo(); w.grip = null; floor.current?.focus({ preventScroll: true }); setTimeout(() => { pulled.current = false; }, 60); } };
    addEventListener('pointermove', go); addEventListener('pointerup', end); addEventListener('pointercancel', end); b.addEventListener('touchmove', steer, { passive: false });
  };

  // ---------- what there is ----------
  const styles = useMemo(() => [...new Set(Object.values(defs).filter((d) => !d.fixed).map(styleOf))], []);
  const found = useMemo(() => {
    const q = plain(words.trim()).split(/\s+/).filter(Boolean), order = Object.keys(KINDS);
    return Object.entries(defs).filter(([, d]) => !d.fixed && (!kind || d.kind === kind) && (!style || styleOf(d) === style) && q.every((one) => plain(`${d.name} ${KINDS[d.kind as keyof typeof KINDS]} ${styleOf(d)}`).includes(one))).sort((a, b) => order.indexOf(a[1].kind) - order.indexOf(b[1].kind));
  }, [kind, style, words]);
  useEffect(() => { const s = foot.current?.querySelector('.deco-tiles'); if (s) s.scrollLeft = 0; }, [kind, style, words]);
  const shell = shells[w.doc.shell], finish = w.doc.finish ?? {}, kinds = side === 'wall' ? walls : floors, now = finish[side];
  const near = () => { const c = new Set<string>(); for (const f of [finish.wall, finish.floor]) if (f) c.add(f[1]); if (!finish.wall) c.add(shell.wall); for (const t of w.all) c.add(hue(defs[t.is].tints, t.tint) as string); return [...c].filter((x) => isColour(x)).slice(0, 14); };
  const dress = (f: [string, string] | null, trying = false) => w.alter(() => { const next = { ...w.doc.finish }; if (f) next[side] = f; else delete next[side]; if (Object.keys(next).length) w.doc.finish = next; else delete w.doc.finish; }, trying);
  // A colour that was chosen goes along to another kind of wall; the one a wall came with doesn't.
  const wear = (k: string) => dress([k, now && now[1] !== kinds[now[0]][1] ? now[1] : kinds[k][1]]);
  const paint = (c: string, trying = false) => dress([w.doc.finish?.[side]?.[0] ?? (side === 'wall' ? 'plaster' : 'boards'), c], trying);
  // where the colours open: not over what is being coloured
  const spot = sel && (board ? boardAt(w.doc) : standing(w.doc, sel) as Point), aside = !spot || spot.x > 0 ? 'left' : 'right';
  const tintNow = sel && (hue(def!.tints, sel.tint) as string), paintNow = now?.[1] ?? (side === 'wall' ? shell.wall : '#8a6a4c');
  const any = <button type="button" className="deco-any" aria-expanded={mixing} aria-label="Any colour" title="Any colour" onClick={() => { setMixing(!mixing); if (mixing) w.mixed(); }} />;

  // A thing in the room is chosen: the lines over the pieces are about it, and the pieces make way only for covers.
  const covers = !!def && mine.length > 0 && (board || !!def.holds), shown = sel ? 'pieces' : tab;
  const ends = <>
    <button type="button" className="deco-plain" aria-label="Undo" title="Undo" aria-disabled={!w.past.length} onClick={() => w.undo()}><Icon d={UNDO} /></button>
    <button type="button" className="deco-plain" aria-label="Redo" title="Redo" aria-disabled={!w.future.length} onClick={() => w.redo()}><Icon d={REDO} /></button>
    <button type="button" className="deco-done" onClick={() => { w.settle(); w.mixed(); done(); }}>Done</button>
  </>;

  return (
    <div className="deco" data-holding={!!w.grip?.up || undefined}>
      <div ref={floor} className="deco-floor" tabIndex={0} role="application" aria-label={`Your room. ${w.doc.things.length} things in it.`} aria-describedby="deco-how" onPointerDown={press} onPointerMove={drag} onPointerUp={lift} onPointerCancel={lift} onContextMenu={(e) => e.preventDefault()} />
      {small && <div className="deco-top">{ends}</div>}
      <div ref={list} className="deco-list deco-card" role="group" aria-label="Things in the room">
        <p id="deco-how">Arrows move, R turns, Delete removes, Escape leaves.</p>
        {w.all.map((t, i) => <button key={i} type="button" aria-current={t === sel || undefined} onFocus={() => { if (w.sel !== t && !w.grip) w.choose(t); }} onClick={() => w.choose(t)}>{defs[t.is].name}<span className="sr">, {isColour(t.tint) ? t.tint : low(defs[t.is].tints[t.tint][0])}</span></button>)}
      </div>
      <p className="deco-say" role="status" data-on={said.on || undefined}>{said.text}</p>

      <div className="deco-foot" ref={foot}>
        {mixing && sel && def!.any && <Mixer key="tint" colour={tintNow!} near={near()} aside={aside} pick={(c, trying) => w.alter(() => { sel.tint = c; }, trying)} shut={settled} />}
        {mixing && !sel && tab === 'walls' && <Mixer key={side} colour={paintNow} near={near()} aside={aside} pick={paint} shut={settled} />}
        <div className="deco-tray">
          <div className="deco-head">
            {sel && def ? (
              <div key="chosen" className="deco-chosen" role="group" aria-label={def.name}>
                <button type="button" className="deco-plain" aria-label="Done with this" title="Done with this" onClick={leave}><Left /></button>
                <b>{def.name}</b>
                {board ? <div className="deco-chips" role="group" aria-label="Where it stands">{shell.places.map((p) => <button key={p} type="button" aria-pressed={placeOf(sel) === p} onClick={() => w.stand(p)}>{{ left: 'Back left', right: 'Back right', west: 'Left wall', east: 'Right wall' }[p]}</button>)}</div>
                  : !def.wall && <div role="group" aria-label="Turn"><button type="button" className="deco-plain" aria-label="Turn left" title="Turn left" onClick={() => w.turn(1)}><Icon d={CCW} /></button><button type="button" className="deco-plain" aria-label="Turn right" title="Turn right" onClick={() => w.turn(-1)}><Icon d={CW} /></button></div>}
                {!board && <button type="button" className="deco-plain" aria-label="Remove" title="Remove" onClick={bin}><Icon d={BIN} /></button>}
              </div>
            ) : <div key="tabs" className="deco-tabs sorter" role="group" aria-label="What to change">{(Object.entries(TABS) as [Tab, string][]).map(([k, text]) => <button key={k} type="button" aria-pressed={k === tab} onClick={() => setTab(k)}>{k === 'walls' ? <>Walls<span> and floor</span></> : text}</button>)}</div>}
            {!small && <div className="deco-ends">{ends}</div>}
          </div>

          {sel && def && <Strip label="Colour" className="deco-dots">{Object.entries(def.tints).map(([k, [name, c]]) => <Dot key={k} colour={c} name={name} on={sel.tint === k} pick={() => { setMixing(false); w.alter(() => { sel.tint = k; }); }} />)}{isColour(sel.tint) && <Dot colour={sel.tint} name={`Your colour, ${sel.tint}`} on pick={() => setMixing(true)} />}{def.any && any}</Strip>}
          {!sel && tab === 'pieces' && <div className="deco-find">
            <Strip label="Kind" className="deco-chips">{[['', 'All'], ...Object.entries(KINDS)].map(([k, text]) => <button key={k} type="button" aria-pressed={k === kind} onClick={() => setKind(k)}>{text}</button>)}</Strip>
            {styles.length > 1 && <span className="deco-style"><select aria-label="Style" value={style} onChange={(e) => setStyle(e.target.value)}><option value="">Any style</option>{styles.map((s) => <option key={s}>{s}</option>)}</select><Down /></span>}
            <label className="find"><Glass /><input type="search" placeholder="Find a piece" aria-label="Find a piece" autoComplete="off" spellCheck={false} value={words} onChange={(e) => setWords(e.target.value)} /></label>
          </div>}
          {!sel && tab === 'walls' && <div className="deco-find">
            <div className="deco-chips" role="group" aria-label="Which">{(['wall', 'floor'] as const).map((k) => <button key={k} type="button" aria-pressed={k === side} onClick={() => setSide(k)}>{k === 'wall' ? 'Walls' : 'Floor'}</button>)}</div>
            <Strip label="Colour" className="deco-dots">{now && !PAINTS.some(([, c]) => c === now[1]) && <Dot colour={now[1]} name={now[1] === kinds[now[0]][1] ? 'As it comes' : `Your colour, ${now[1]}`} on pick={() => {}} />}{now && now[1] !== kinds[now[0]][1] && <Dot colour={kinds[now[0]][1]} name="As it comes" on={false} pick={() => paint(kinds[now[0]][1])} />}{PAINTS.map(([name, c]) => <Dot key={c} colour={c} name={name} on={now?.[1] === c} pick={() => { setMixing(false); paint(c); }} />)}{any}</Strip>
          </div>}

          {covers && !board && <Covers label="The cover in it" note="In the frame" ids={mine} on={(id) => sel!.disc === id} pick={(id) => w.alter(() => { sel!.disc = id; })} />}
          {covers && board && <Covers label={`Records on the wall, up to ${LEDGE}`} note={<>On the wall<br />{w.doc.ledge.length} of {LEDGE}</>} ids={mine} on={(id) => w.doc.ledge.includes(id)} pick={(id) => {
            const on = w.doc.ledge.includes(id); if (!on && w.doc.ledge.length >= LEDGE) return tell(`The wall holds ${LEDGE}`);
            const was = w.doc.ledge; w.doc.ledge = on ? was.filter((d) => d !== id) : [...was, id]; const why = w.first(), then = w.doc.ledge; w.doc.ledge = was; if (why) return tell(why); w.alter(() => { w.doc.ledge = then; });
          }} />}
          {!covers && shown === 'pieces' && <Strip label="Pieces to add" className="deco-tiles">
            {found.map(([is, d]) => <button key={is} type="button" title={d.name} onPointerDown={(e) => pull(e, is)} onClick={(e) => { if (pulled.current) { pulled.current = false; return; } if (!w.add(is)) return; if (e.detail === 0) focusThing(); else floor.current?.focus({ preventScroll: true }); /* so that the arrows move it */ }}><Small of={is} /><span>{d.name}</span></button>)}
            {!found.length && <p>Nothing like that here. <button type="button" onClick={() => { setWords(''); setKind(''); setStyle(''); }}>Show all</button></p>}
          </Strip>}
          {shown === 'walls' && <Strip label={side === 'wall' ? 'What the walls are of' : 'What the floor is of'} className="deco-tiles">
            <button type="button" aria-pressed={!now} onClick={() => dress(null)}><Small of={`light-${w.doc.shell}`} /><span>As it comes</span></button>
            {Object.entries(kinds).map(([k, [name]]) => <button key={k} type="button" aria-pressed={now?.[0] === k} onClick={() => wear(k)}><Small of={`${side}-${k}`} /><span>{name}</span></button>)}
          </Strip>}
          {shown === 'light' && <Strip label="Light" className="deco-tiles deco-big">{Object.entries(shells).map(([k, s]) => <button key={k} type="button" aria-pressed={k === w.doc.shell} onClick={() => w.light(k)}><Small of={`light-${k}`} /><span>{s.name}</span></button>)}</Strip>}
          {shown === 'rooms' && <Strip label="Furnished rooms" className="deco-tiles deco-big">{Object.entries(rooms).map(([k, r]) => <button key={k} type="button" onClick={() => w.furnish(k)}><Small of={`room-${k}`} /><span>{r.name}</span><small>{r.line}</small></button>)}</Strip>}
        </div>
      </div>
    </div>
  );
}
