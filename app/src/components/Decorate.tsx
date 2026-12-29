// Furnishing one's lounge: the pieces to choose from (Pieces.tsx), what the walls and the floor are of, the light, and whole rooms to begin with. Everything can be done
// with a pointer, a finger or the keyboard. What one chooses from lies below the room, on the page itself: a line for what it is about, one for what is asked of it, and the
// pieces. They stay when a thing in the room is chosen, and only the lines over them turn to it. This draws no room: `world` does that (lounge/world.js), so load it
// only once there is one.
import { useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as Pointer, type ReactNode } from 'react';
import { inside } from '~/lib/back';
import { keyOf, letters } from '~/lib/keys';
import { LAMPS, LEDGE, MOST, PANES, bare, boardAt, carry, firstTrouble, lampsIn, makeWay, nearest, oldBoard, radians, readRoom, sizeOf, standing, ON_TOP, topOver, trouble, writeRoom } from '~/lounge/doc.js';
import { FLOORS, WALLS } from '~/lounge/finishes.js';
import { byId, drawCover } from '~/lounge/records.js';
import { FEEL } from '~/lounge/moving.js';
import { ROOMS, begin } from '~/lounge/rooms.js';
import { SHELLS } from '~/lounge/shells.js';
import { ROOM } from '~/lounge/stuff.js';
import { hue, isColour } from '~/lounge/tints.js';
import { heightOf, isWindow, windowsOf } from '~/lounge/windows.js';
import { Goes, Pieces, Small, Strip, calm, clamp, defOf, defs, flat, idOf, low, smallOf, use, usePhone, type Cell, type Hand, type Thing, type Tints } from './Pieces';
import { Check, Left } from './icons';
import { Arrows, Over, Turn } from './Moving';
import { Moves, sizeIn, sizesUnder, type Eye } from './moves';
import type { Room } from '../../../server/app/types.ts';
import './decorate.css';

// The room as lounge/places.js has it, and not as it is written down: that is what `Room` is.
type Doc = { look: string; shell: string; board: Thing; things: Thing[]; ledge: string[]; shelf: Thing | null; windows: Thing[]; own?: boolean; finish?: Room['finish'] };
type Point = { x: number; y: number; z: number }; type Spot = { at: Cell; side?: string; deg?: number };
/** What decorating asks of the room that is drawn. Places on the screen are counted from its own corner. */
export interface World {
  w: number; h: number; readonly wide: number; readonly tall: boolean; deco?: boolean; aim: { deco: number; x: number; up: number; along: number; into: number; zoom: number }; look: { x: number }; order?: string[];
  show(doc: unknown, ids: string[]): void; place(but?: { thing: unknown; lift: number } | null): void; choose(t: unknown, bad?: boolean): void; pick(x: number, y: number): { thing: Thing } | null; picks(x: number, y: number): { thing: Thing; part?: string }[];
  windowAt(x: number, y: number): Thing | null; readonly facingWall: { side: string; at: Cell } | null; slide(t: unknown, bad?: boolean): void; glaze(): void;
  onFloor(x: number, y: number): Point | null; eye: Eye; before?: (() => void) | null; after?: (() => void) | null;
  turn(dx: number, dy: number): void; drift(dx: number, dy: number): void; nearer(by: number): void; seek(t: unknown, middle?: boolean, enough?: number): number; outline(t: unknown): number[] | null; readonly sight: string; calm: boolean; shell: { paint: { trim: { color: { getHexString(): string } } } }; clear: { top: number; bottom: number }; wake?: () => void;
}

const shells = SHELLS as unknown as Record<string, { name: string; look: string; wall: string; dark: boolean; places: string[] }>, rooms = ROOMS as unknown as Record<string, { name: string; line: string; style?: string; room: Room }>, records = byId as Record<string, { id: string; title: string; artist: string }>;
// While somebody decorates, the window that belongs to the light is among the windows like any other. But as long as nobody has touched it (`own`) nothing is written down about it, and it's drawn as ever.
const paneOf = (shell: string) => structuredClone(windowsOf({ shell })) as Thing[], read = (room: unknown) => { const doc = readRoom(room) as unknown as Doc | null; if (doc && !doc.windows) { doc.windows = paneOf(doc.shell); doc.own = true; } return doc; }, written = (doc: Doc) => JSON.stringify(writeRoom(doc.own ? { ...doc, windows: null } : doc)), { w: W, d: D } = ROOM;
const walls = WALLS as unknown as Tints, floors = FLOORS as unknown as Tints;
const PAINTS: [string, string][] = [['White', '#f4f2ec'], ['Chalk', '#dcd6c8'], ['Blush', '#e3b7a8'], ['Clay', '#b9684a'], ['Mustard', '#d3a13a'], ['Sage', '#8b9d83'], ['Forest', '#22402f'], ['Sky', '#a9c3d2'], ['Petrol', '#1f4752'], ['Ink', '#1d2735'], ['Plum', '#4b2740'], ['Walnut', '#5a3826'], ['Soot', '#232224']];

const STANDS = { left: 'Back left', right: 'Back right', west: 'Left wall', east: 'Right wall' }, RUGS = [['s', 'S', 'Small'], ['m', 'M', 'Middle'], ['l', 'L', 'Large'], ['xl', 'XL', 'Very large']], WALLED = ['back', 'left', 'right'];
const its = (t: Thing) => `The ${low(defOf(t).name)}`;
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const UNDO = 'M8.5 5L4.5 9l4 4M5 9h9a5 5 0 010 10h-4', REDO = 'M15.5 5l4 4-4 4M19 9h-9a5 5 0 000 10h4', CCW = 'M4.5 5v5h5M5 10a7.500 7.500 0 11-.5 4.500', CW = 'M19.500 5v5h-5M19 10a7.500 7.500 0 10.5 4.500', BIN = 'M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 12.500h9.400L17.500 7M10.200 10.500v5.500M13.800 10.500v5.500', MOVE = 'M12 3.500v17M3.500 12h17M9.300 6.200L12 3.500l2.700 2.700M9.300 17.800l2.700 2.700 2.700-2.700M6.200 9.300L3.500 12l2.700 2.700M17.800 9.300l2.700 2.700-2.700 2.700', TOP = 'M5 5h14M12 20V9.500M7.500 13.500L12 9l4.500 4.500';

// ---------- what is done to the room ----------
// Where a new piece may go when it couldn't be seen in the middle: first in front of what is there, and at the back last. In the measures of the room.
const ON = [[0, 0], [-0.3, 0], [0.3, 0], [0, 0.3], [0, -0.3], [-0.38, 0.3], [0.38, 0.3], [-0.38, -0.3], [0.38, -0.3]]; // parts of a table, from its middle
const AROUND = [[0, 5], [-6, 4], [6, 4], [0, 9], [-7, 9], [7, 9], [-11, 3], [11, 3], [-12, 9], [12, 9], [-6, -3], [6, -3], [-12, -5], [12, -5]];
const BY = [[1.95, 0.9], [-2.1, 0.9], [3.2, 1.2], [-3.4, 1.4], [3, -0.4], [-2.85, -0.35], [4.5, 0.6], [5.6, 0.2], [6.6, 0.4], [-4.7, 1.5], [-6, 1.5], [0, 2]]; // on the sideboard: beside the player first, where they are seen from close by, and before it last, where they hide its keys
const NIGH = [-1.5, 0.2]; // as near to it as can be. In a tall picture there is only a little more to be seen than the player, so the first one goes there
// One of these lives as long as somebody decorates. The document in it is changed in place, because the room knows each thing by itself and only moves what was moved. How things are moved is in moves.ts.
class Work {
  past: string[] = []; future: string[] = []; sel: Thing | null = null; clock = 0; moves: Moves;
  coming: Thing | null = null; // a new piece on its way out of the row or the grid, before it is in the room
  trial: string | null = null; // how it was before a colour that is still being mixed
  given = '';
  near = false;
  constructor(public doc: Doc, public world: World, public mine: string[], public tell: (s: string, seen?: boolean) => void, public again: () => void, public change: (doc: Room) => void) { this.given = this.text; this.moves = new Moves(this); }
  get text() { return written(this.doc); }
  get all() { return [this.doc.board, ...this.doc.things, ...this.doc.windows]; }
  // What is on a wall comes after all that stands on the floor, here as when it is written down.
  into(t: Thing) { const { things, windows } = this.doc; if (isWindow(t)) { this.doc.own = false; windows.push(t); return; } const i = things.findIndex((o) => o.side); things.splice(t.side || i < 0 ? things.length : i, 0, t); }
  has(t: Thing) { return this.doc.things.includes(t) || this.doc.windows.includes(t); }
  out(t: Thing) { const { doc } = this, list = isWindow(t) ? doc.windows : doc.things, i = list.indexOf(t); if (i < 0) return; list.splice(i, 1); if (isWindow(t)) doc.own = false; }

  // `before`: how the room was; `same`: a further step of the last change, as a key that is still held makes them
  commit(before: string, same = false) {
    const { doc } = this; if (!doc.own && !before.includes('"windows":') && JSON.stringify(doc.windows) === JSON.stringify(paneOf(doc.shell))) doc.own = true; // it is where it was
    const now = this.text; if (now === before) return;
    if (!(same && this.past.length && performance.now() - this.clock < 1500)) this.past.push(before);
    this.clock = performance.now(); if (this.past.length > 100) this.past.shift();
    this.future = []; this.give();
  }
  give() { this.given = this.text; this.change(JSON.parse(this.given) as Room); }
  // Another document. What is as before in it stays the same object, so that it isn't built again.
  take(next: Doc) {
    const old = [...this.doc.things], { sel } = this, keep = (t: Thing) => { const i = old.findIndex((o) => o.is === t.is && o.tint === t.tint && o.disc === t.disc && o.size === t.size); if (i < 0) return t; const [o] = old.splice(i, 1); delete o.cell; delete o.low; return Object.assign(o, t); };
    const panes = [...this.doc.windows], like = [(o: Thing, t: Thing) => o.side === t.side && `${o.at}` === `${t.at}`, (o: Thing, t: Thing) => `${o.size}` === `${t.size}` && o.tint === t.tint, () => true];
    for (const f of like) next.windows = next.windows.map((t) => { if (this.doc.windows.includes(t)) return t; const i = panes.findIndex((o) => o.is === t.is && f(o, t)); if (i < 0) return t; const [o] = panes.splice(i, 1); delete (o as Partial<Thing>).tint; return Object.assign(o, t); });
    next.things = next.things.map(keep); next.board = Object.assign(this.doc.board, next.board); if (next.shelf && this.doc.shelf) next.shelf = Object.assign(this.doc.shelf, next.shelf); this.doc = next; this.trial = null;
    if (sel && !sel.is) this.sel = next.ledge.length ? this.moves.records : null; else if (sel && !this.all.includes(sel)) this.sel = null;
    this.world.show(this.doc, this.mine); this.world.choose(this.sel); this.again();
  }
  back(from: string[], to: string[], said: string) { this.settle(); if (!from.length) return; to.push(this.text); this.clock = 0; this.take(read(from.pop()!)!); this.moves.follow(); this.give(); this.tell(said, true); }
  undo() { this.back(this.past, this.future, 'Undone'); }
  redo() { this.back(this.future, this.past, 'Done again'); }

  state = () => new Map(this.all.map((t) => [t, { ...t, at: [...t.at] as Cell, size: t.size, cell: t.cell, low: t.low }]));
  put(m: Map<Thing, Thing>) { for (const [t, v] of m) Object.assign(t, v); }
  settle() { this.moves.letGo(); } // what is held is put down
  choose(t: Thing | null) { if (this.sel !== t) { this.settle(); this.mixed(); this.clock = 0; } this.sel = t; this.world.choose(t); this.again(); }
  first(): string | null { const f = firstTrouble(this.doc.own ? { ...this.doc, windows: null } : this.doc) as [Thing, string] | null; return f && (this.doc.things.includes(f[0]) ? `${its(f[0])} is in the way` : f[1]); }

  full(is: string) { const s = defs[is].glass ? this.doc.windows.length >= PANES && `A room holds ${PANES} windows` : defs[is].lamp && lampsIn(this.doc) >= LAMPS ? 'Four lamps are as many as a room can have' : this.doc.things.length >= MOST ? `A room holds ${MOST} things` : null; if (s) this.tell(s); return !!s; }
  // It isn't in the room yet, so it is where nothing can be standing on it. A rug is as large as it is of use, if there is room for that. `like`: the window it is another one of.
  make(is: string, tint?: string, like?: Thing): Thing {
    const d = defs[is]; if (d.glass) { // another one is like the last of its kind
      const kind = d.glass, last = like ?? this.doc.windows.findLast((q) => q.is === kind), colour = tint === undefined ? (last ? last.tint : Object.values(d.tints)[0][1]) : d.tints[tint]?.[1] ?? tint; return { is: kind, side: 'back', at: [-50, -50], size: [...(last?.size ?? d.size) as Cell], ...(colour && { tint: colour }) } as Thing;
    }
    const t: Thing = { is, at: [-50, -50], ...(d.wall ? { side: 'back' } : { deg: this.near ? this.doc.board.deg! : 0 }), tint: tint ?? Object.keys(d.tints)[0], ...(d.holds ? { disc: this.mine.find((id) => !this.doc.things.some((t) => t.disc === id)) ?? this.mine[0] ?? null } : {}) };
    if (d.lies) for (const size of ['l', 'm', 's']) { if (size === 'm') delete t.size; else t.size = size; if (nearest(this.doc, t, { at: [W / 2, D / 2] }, Infinity)) break; }
    return t;
  }
  // Where a new piece might go, the best first: something small on a table, first of all on the one that is chosen or that the chosen thing stands on, and the rest in the middle of what one sees.
  // On the sideboard it looks where that looks, and from close by there is no other place.
  *places(t: Thing): Generator<Spot> {
    if (t.side) { yield* this.hooks(t); return; } const { doc, world, sel } = this, d = defOf(t), mine = sel && !sel.side && sel.is && defOf(sel).tops ? topOver(doc, sel.at) : sel, mid = world.onFloor(world.w / 2, world.h * 0.55), near: Cell = [W / 2 + (mid?.x ?? 0), D / 2 + clamp(mid?.z ?? 0, -8, 8)], off = (o: Thing) => (o === mine ? -1 : Math.hypot(o.at[0] - near[0], o.at[1] - near[1]));
    const { deg } = t, { board } = doc, only = this.near ? board : undefined, place = (at: Cell, far: number, deg = t.deg) => { const got = nearest(doc, t, { at, deg }, far, undefined, only) as Cell | null; return got && { at: got, deg }; };
    if (d.tops) for (const o of only ? [only] : [doc.board, ...doc.things].filter((o) => defOf(o).top).sort((a, b) => off(a) - off(b))) {
      // the middle of it, and then more and more to the sides. Where it stands free comes before where others push it aside, or they would all end up in one heap
      const [w, l] = sizeOf(o), a = radians(o.deg), c = Math.cos(a), n = Math.sin(a), pushed: Spot[] = [], out = ([x]: number[]) => Math.max(0, Math.abs(x - world.aim.along) - world.wide - 0.5);
      const by = world.tall ? [NIGH, ...BY] : BY;
      for (const [x, z] of o !== board ? ON.map(([i, j]) => [i * w, j * l]) : only ? [...by].sort((a, b) => +!a[0] - +!b[0] || out(a) - out(b)) : by) {
        const to: Cell = [o.at[0] + x * c + z * n, o.at[1] - x * n + z * c], got = place(to, 2.5, o === board ? o.deg : deg); if (!got || topOver(doc, got.at) !== o) continue;
        if (Math.hypot(got.at[0] - to[0], got.at[1] - to[1]) < 0.3) yield got; else pushed.push(got);
      }
      yield* pushed;
    }
    const first = place(only ? only.at : near, Infinity); if (!first) return; yield first; if (only) return;
    for (const [x, z] of d.lies ? [] : AROUND) { const at = place([W / 2 + x, D / 2 + z], 8); if (at) yield at; }
  }
  // On a wall: on the one that is looked at, at the height where such things hang, and on the others only if there is no room on that.
  *hooks(t: Thing): Generator<Spot> {
    const { doc, world } = this, on = world.facingWall, high = isWindow(t) ? doc.windows.findLast((q) => q.is === t.is && `${q.size}` === `${t.size}`)?.at[1] ?? heightOf(t.is, t.size as Cell) : 14;
    for (const side of [...new Set([on?.side ?? 'back', ...WALLED])]) {
      const near = side === on?.side ? clamp(on.at[0], 5, (side === 'back' ? W : D) - 5) : side === 'left' ? D - 9 : side === 'right' ? 9 : W / 2, place = (x: number, far = 1.2) => nearest(doc, t, { side, at: [x, high] }, far) as Cell | null; let first: Cell | null = null;
      // at the usual height if there is any room at that, and with a little air between it and what it would touch
      for (let k = 0; !first && k < 26; k += 2) first = place(near + k) ?? place(near - k); first ??= place(near, Infinity); if (!first) continue; const by = first[0] - near; yield { at: (Math.abs(by) > 0.3 && nearest(doc, t, { side, at: [first[0] + Math.sign(by) * 1.2, first[1]] }, 0.2) as Cell | null) || first, side };
      for (const [x, z] of AROUND) { const at = nearest(doc, t, { side, at: [near + x, high + (isWindow(t) ? 0 : z / 4)] }, 8) as Cell | null; if (at) yield { at, side }; }
    }
  }
  // Where there is no wall left for a window, whatever hangs there makes way.
  squeeze(t: Thing): { spot: Spot; way: [Thing, Spot][] } | null {
    const on = this.world.facingWall, room = bare(this.doc); for (const side of [...new Set([on?.side ?? 'back', ...WALLED])]) {
      const at = nearest(room, t, { side, at: [side === on?.side ? on.at[0] : W / 2, heightOf(t.is, t.size as Cell)] }, Infinity) as Cell | null, way = at && makeWay({ ...this.doc, windows: [...this.doc.windows, { ...t, side, at }] }, { ...t, side, at }) as [Thing, Spot][] | null; if (at && way) return { spot: { at, side }, way };
    }
    return null;
  }
  add(is: string, tint?: string, like?: Thing) {
    const d = defs[is], { world, doc } = this; if (this.full(is)) return false; this.settle(); /* first, or the place that is found is free only for as long as something is held */ const before = this.text, aim = { ...world.aim }, t = this.make(is, tint, like);
    let all = this.places(t), next = all.next(), way: Thing[] = []; if (next.done && !d.wall && !this.near) { t.deg = 90; all = this.places(t); next = all.next(); } // what doesn't fit facing us may still stand along a side
    let less = false; if (d.glass) for (const size of sizesUnder(t)) { // one as large as that fits nowhere, but a smaller one may
      if (size) { t.size = size; all = this.places(t); next = all.next(); } if (next.done) { const got = this.squeeze(t); if (got) { for (const [o, to] of got.way) carry(doc, o, to); way = got.way.map(([o]) => o); next = { done: false, value: got.spot }; } } if (!next.done) { less = !!size; break; }
    }
    if (next.done) { this.tell(this.near ? this.moves.on(this.doc.board).length >= ON_TOP ? 'No more fits on the sideboard' : 'There’s no room left on the sideboard' : d.wall ? 'There’s no room left on the walls' : `There’s no room for ${d.lies ? 'another rug' : 'it'}`); return false; }
    const spots: Spot[] = [next.value]; let best: { seen: number; spot: Spot } | null = null;
    // it faces the room from whichever side it stands at
    const look = ({ at, side, deg }: Spot) => { t.at = at; if (side) t.side = side; else t.deg = deg; const on = d.tops && topOver(this.doc, at) === this.doc.board; if (!on && t.deg === 90 && at[0] > W / 2 + 6 && !trouble(this.doc, t, { deg: 270 })) t.deg = 270; world.place(); Object.assign(world.aim, aim); return world.seek(t); };
    this.into(t); for (let i = 0; i < 12 && spots[i]; i++) { const spot = spots[i], seen = look(spot); if (!best || seen > best.seen + 0.05) best = { seen, spot }; if (seen > 0.7) break; this.out(t); const n = all.next(); this.into(t); if (!n.done) spots.push(n.value); } if (t.at !== best!.spot.at) look(best!.spot);
    this.commit(before); this.sel = t; world.glaze(); world.choose(t); this.again(); const on = t.side ? undefined : topOver(this.doc, t.at) as Thing | undefined; const said = less ? `Only a smaller ${low(d.name)} had room` : `${d.name} added`; this.tell(way.length ? `${said}. ${way.length > 1 ? `${way.length} things` : way[0].is ? its(way[0]) : 'Your records'} made way.` : d.tops && on ? `${d.name} added, on ${low(its(on))}` : said, !way.length && !less); return true;
  }
  remove() {
    const t = this.sel; if (!t) return; if (t === this.doc.board) { this.tell('The sideboard stays. It can stand elsewhere.'); return; } if (!t.is) { this.tell('Press the covers to take them down'); return; }
    this.settle(); const before = this.text, on = this.moves.on(t); for (const o of [t, ...on]) this.out(o);
    this.commit(before); this.sel = null; this.world.glaze(); this.world.place(); this.world.choose(null); this.tell(on.length ? `${its(t)} and ${on.length === 1 ? low(its(on[0])) : `${on.length} things`} on it are gone. Undo brings them back.` : `${its(t)} is gone. Undo brings it back.`); this.again();
  }
  // The sideboard goes to one of the four places it always had, or as near to that as it can.
  stand(p: string) {
    const { doc } = this, t = doc.board, to = oldBoard(p) as { at: Cell; deg: number }, at = nearest(doc, t, to, 3) as Cell | null; if (!at) { this.tell(trouble(doc, t, to) ?? 'There’s no room for it there'); return; }
    this.settle(); const before = this.text; carry(doc, t, { ...to, at }); this.commit(before); this.world.place(); this.world.choose(t); this.again();
  }

  stands(p: string) { const { at, deg } = this.doc.board, to = oldBoard(p) as { at: Cell; deg: number }; return deg === to.deg && Math.hypot(at[0] - to.at[0], at[1] - to.at[1]) < 0.02; }

  // A change that shows at once. While a colour is being mixed (`trying`) it isn't written down; that is done once, at the end.
  alter(f: () => void, trying = false) {
    this.settle(); const before = this.trial ?? this.text; f(); if (trying) this.trial = before; else { this.trial = null; this.commit(before); }
    this.world.show(this.doc, this.mine); this.world.choose(this.sel); this.again();
  }
  paint(t: Thing, tint?: string, trying = false) { this.alter(() => { if (tint) t.tint = tint; else delete (t as Partial<Thing>).tint; if (isWindow(t)) this.doc.own = false; }, trying); }
  mixed() { const b = this.trial; if (b === null) return; this.trial = null; this.commit(b); this.again(); }
  // The light brings another window, so some things may have to move.
  light(shell: string) {
    if (shell === this.doc.shell) return; this.settle(); const before = this.text, was = shells[this.doc.shell], next = read({ ...(JSON.parse(before) as Room), shell, look: this.doc.look === was.look ? shells[shell].look : this.doc.look })!, asked = () => firstTrouble(next.own ? { ...next, windows: null } : next) as [Thing, string] | null; let moved = 0, gone = 0;
    for (let f; (f = asked()) && moved + gone < MOST * 2;) {
      const [t] = f, at = moved < MOST ? nearest(next, t, t, Infinity) as Cell | null : null, i = next.things.indexOf(t);
      if (at) { carry(next, t, { at }); moved++; } else if (i >= 0) { next.things.splice(i, 1); gone++; } else if (t === (next.shelf as unknown)) next.shelf = null; else break;
    }
    this.take(next); this.commit(before); this.again();
    this.tell(gone ? `${gone === 1 ? 'One thing' : `${gone} things`} didn’t fit there. Undo brings the room back.` : moved ? `${moved === 1 ? 'One thing' : `${moved} things`} had to move a little` : shells[shell].name, !gone && !moved);
  }
  furnish(name: string) { this.settle(); const before = this.text, next = read(begin(name, this.mine)); if (!next) return; this.sel = null; this.take(next); this.commit(before); this.again(); this.tell(this.text === before ? 'That’s the room you have' : 'Undo brings your room back'); }
}

// ---------- the parts ----------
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

type Tab = 'pieces' | 'here' | 'walls' | 'light' | 'rooms';
const TABS: Record<Tab, string> = { pieces: 'Pieces', here: 'In this room', walls: 'Walls and floor', light: 'Light', rooms: 'Rooms' };

/** `doc` is how the room is, `mine` the discs of whoever lives there, those shown first in front. `change` gives the room after each step, `done` is for leaving. */
// `tray` hears how much of the panel's height what one chooses from needs, and of its width, and the room gets out of its way.
// `near`: one is close to the sideboard, and `reach` goes there (1) or back into the room (0). `back` is a step back once there is nothing to be let go of any more.
export function Decorate({ world, doc, mine, change, done, tray, near = false, reach, back = done }: { world: World; doc: Room; mine: string[]; change(doc: Room): void; done(): void; tray?(high: number, wide: number): void; near?: boolean; reach?(to: 0 | 1): void; back?(): void }) {
  const [, again] = useReducer((n: number) => n + 1, 0), [said, setSaid] = useState({ text: '', on: false }), [tab, setTab] = useState<Tab>('pieces'), [mixing, setMixing] = useState(false), [side, setSide] = useState<'wall' | 'floor'>('wall');
  const [all, setAll] = useState(near && flat.matches); // all the pieces are open, beside the room or on a phone over it. From close by a phone held sideways begins with them, or they would lie over the player
  const root = useRef<HTMLDivElement>(null), floor = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null), hush = useRef(0), out = useRef({ change, back }), small = usePhone(), beside = all && !small; out.current = { change, back };
  // What can be seen in the room is only said to whoever can't see it.
  const tell = (text: string, seen = false) => { setSaid({ text, on: !seen }); clearTimeout(hush.current); hush.current = window.setTimeout(() => setSaid((s) => ({ ...s, on: false })), 2800); };
  const work = useRef<Work>(null); work.current ??= new Work(read(JSON.parse(JSON.stringify(doc)))!, world, mine, tell, again, (d) => out.current.change(d));
  const w = work.current, { sel, moves } = w, def = sel?.is ? defOf(sel) : undefined, name = sel && moves.name(sel), board = !!sel && sel === w.doc.board, onWall = !!sel && !sel.is; const little = !!sel && moves.on(w.doc.board).includes(sel); w.mine = mine; w.world = world; w.near = near;
  const [placing, setPlacing] = useState(false); // "Move" is on: what is chosen goes where one taps
  useEffect(() => setPlacing(false), [sel]);
  // From close by there is only the sideboard and what stands on it. For anything else one goes back into the room first.
  const closer = () => { w.settle(); setPlacing(false); if (!little) w.choose(null); setTab('pieces'); setAll(flat.matches); reach?.(1); if (little) world.seek(sel); }, away = () => { if (!near) return; w.settle(); w.near = false; reach?.(0); };
  const place = (on: boolean) => { setPlacing(on); if (on) { moves.named(); tell('Tap where it should go'); } };

  useEffect(() => {
    world.deco = true; world.aim.deco = 1; world.show(w.doc, mine); world.choose(w.sel); world.before = () => moves.tick(); world.wake?.(); floor.current?.focus({ preventScroll: true });
    if (import.meta.env.DEV) (window as unknown as { __feel: unknown }).__feel = FEEL; // to be tried otherwise
    return () => { w.settle(); w.mixed(); moves.end(); world.before = null; world.deco = false; Object.assign(world.aim, { deco: 0, up: 0, along: 0, into: 0, zoom: 0 }); world.clear = { top: 0, bottom: 0 }; world.choose(null); world.wake?.(); clearTimeout(hush.current); };
  }, [world]);
  // It was changed somewhere else, on another device perhaps.
  useEffect(() => { const next = read(JSON.parse(JSON.stringify(doc))); if (next && written(next) !== w.given && !moves.held && !moves.spin && !w.coming) { w.past = []; w.future = []; w.take(next); w.given = w.text; } }, [doc]);
  useEffect(() => { setMixing(false); w.mixed(); }, [sel, tab, side]);
  // As high as the highest of what was there so far, or the room would move with everything that is pressed.
  const high = useRef(0), told = useRef(tray), fit = useRef(() => {}); told.current = tray;
  useLayoutEffect(() => {
    let wide = innerWidth, less = 0; const el = foot.current!, look = () => {
      if (wide !== innerWidth) { wide = innerWidth; high.current = 0; el.style.minHeight = ''; } const n = Math.max(high.current, ...[...el.children].filter((o) => !o.matches('.deco-mixer')).map((o) => (o as HTMLElement).offsetHeight)), at = getComputedStyle(el), by = parseFloat(at.right) || 0;
      if (n === high.current && by === less) return; high.current = n; less = by; el.style.minHeight = `${n}px`; told.current?.(n + parseFloat(at.getPropertyValue('--off')), by);
    };
    const seen = new ResizeObserver(look), kept = new MutationObserver(() => { seen.disconnect(); for (const o of el.children) seen.observe(o); }); kept.observe(el, { childList: true }); for (const o of el.children) seen.observe(o); fit.current = look; look(); addEventListener('resize', look);
    return () => { seen.disconnect(); kept.disconnect(); removeEventListener('resize', look); high.current = 0; told.current?.(0, 0); };
  }, []);
  // With all the pieces beside the room there is less below it.
  useLayoutEffect(() => { high.current = 0; foot.current!.style.minHeight = ''; fit.current(); }, [beside]);
  const close = () => { setAll(false); requestAnimationFrame(() => (foot.current?.querySelector<HTMLElement>('.deco-all') ?? floor.current)?.focus({ preventScroll: true })); };
  useLayoutEffect(() => (all ? inside(close) : undefined), [all]);
  useLayoutEffect(() => { if (all) again(); }, []); // they go over the room, which wasn't there yet when they were asked for

  // What lies over the picture, so that nothing one needs to see is put under it.
  useLayoutEffect(() => { const t = foot.current!.querySelector('.deco-tray')!, bottom = flat.matches ? Math.max(0, floor.current!.getBoundingClientRect().bottom - t.getBoundingClientRect().top) : 0; world.clear = { top: small ? 52 : 0, bottom }; });

  useEffect(() => { if (document.activeElement === document.body) floor.current?.focus({ preventScroll: true }); }); // what had the focus is gone
  const toTray = () => requestAnimationFrame(() => foot.current?.querySelector<HTMLElement>('.deco-tabs [aria-pressed=true]')?.focus({ preventScroll: true }));
  const leave = () => { const low = foot.current?.contains(document.activeElement); w.choose(null); if (low) toTray(); };
  const bin = () => { const low = foot.current?.contains(document.activeElement); w.remove(); if (!w.sel && low) toTray(); };

  const settled = () => { setMixing(false); w.mixed(); requestAnimationFrame(() => foot.current?.querySelector<HTMLElement>('.deco-any')?.focus({ preventScroll: true })); };

  // The keys, before anything else gets them: the arrows would move the shelf, and Escape would leave the room.
  useEffect(() => {
    const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const key = (e: globalThis.KeyboardEvent) => {
      const k = keyOf(e), a = ARROWS[k], mod = e.ctrlKey || e.metaKey, el = e.target as HTMLElement, own = () => { e.preventDefault(); e.stopPropagation(); }; if (!el.closest) return;
      const bar = el.closest('.bar'); if (bar && (k !== 'Escape' || bar.querySelector('[aria-expanded=true]'))) return; // what is over the room has keys of its own
      if (k === 'Escape' && el.matches('.find input') && (el as HTMLInputElement).value) return; // that is emptied first
      if (k === 'Escape') { own(); if (held.current) held.current(); else if (moves.held || moves.spin) moves.letGo('Left as it was'); else if (el.closest('.deco-mixer')) settled(); else if (placing) setPlacing(false); else if (all && (small || el.closest('.deco-grid'))) close(); else if (w.sel) leave(); else if (all) close(); else out.current.back(); return; }
      if (moves.held || moves.spin || w.coming) { own(); return; } // what a finger holds is put down first
      if (el.matches('input[type=text], input[type=search], select')) return;
      if (mod && k.toLowerCase() === 'z') { own(); if (e.shiftKey) w.redo(); else w.undo(); return; }
      if (mod && k.toLowerCase() === 'y') { own(); w.redo(); return; }
      if (mod || e.altKey || (k.length === 1 && !letters.now.on)) return;
      const row = a && el.closest('.deco-strip, .deco-grid, [role=slider], input[type=range]');
      if (w.sel && !row) {
        if (a) { own(); moves.step(...a, { far: e.shiftKey, on: e.repeat }); return; }
        if (k === 'r' || k === 'R') { own(); moves.turn(e.shiftKey ? 1 : -1, { on: e.repeat }); return; }
        if (k === ',' || k === '.') { own(); moves.turn(k === ',' ? 1 : -1, { little: true, on: e.repeat }); return; }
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
    if (e.button || moves.spin || ((moves.held || w.coming) && !down.current.size)) return; // while one finger turns a thing another one is nothing
    const [x, y] = at(e); e.currentTarget.setPointerCapture(e.pointerId); down.current.set(e.pointerId, { x, y, x0: x, y0: y });
    if (down.current.size === 2) { pinch.current = apart(); moves.letGo(); return; }
    // while a place is being asked for, only what is meant can be taken, and whatever else is touched is a place too
    const finger = e.pointerType !== 'mouse'; if (down.current.size === 1 && (!placing || moves.under(x, y, finger).includes(sel!))) { w.mixed(); moves.press(x, y, finger); }
  };
  const drag = (e: Pointer<HTMLDivElement>) => {
    const d = down.current.get(e.pointerId), [x, y] = at(e);
    if (!d) { const now = performance.now(); if (e.pointerType === 'mouse' && now - looked.current > 70) { looked.current = now; e.currentTarget.toggleAttribute('data-over', !!(world.pick(x, y) ?? (near ? null : world.windowAt(x, y)))); } return; }
    const dx = x - d.x, dy = y - d.y; d.x = x; d.y = y; d.far ||= Math.hypot(x - d.x0, y - d.y0) > (e.pointerType === 'mouse' ? 4 : 9); if (!d.far) return;
    if (down.current.size === 2) { const now = apart(); world.nearer((now - pinch.current) / 260); pinch.current = now; } else if (moves.held) moves.to(x, y, e.ctrlKey || e.metaKey); else if (!moves.spin) world.turn(dx / world.w, dy / world.h);
  };
  const lift = (e: Pointer<HTMLDivElement>) => { const d = down.current.get(e.pointerId); if (!d) return; down.current.delete(e.pointerId); if (moves.spin) return; const got = !!moves.held; if (e.type === 'pointercancel' ? moves.letGo('Left as it was') || true : moves.letGo() || d.far || down.current.size) return; if (placing) moves.goTo(d.x, d.y); else if (got) moves.tap(); else w.choose(null); };
  useEffect(() => { const el = floor.current!, roll = (e: WheelEvent) => { e.preventDefault(); world.nearer(-e.deltaY * (e.deltaMode ? 24 : 1) * (e.ctrlKey ? 0.01 : 0.0016)); }; el.addEventListener('wheel', roll, { passive: false }); return () => el.removeEventListener('wheel', roll); }, [world]);

  // Out of the row or the grid. The row slides sideways, so a piece comes out of it upwards; the grid goes up and down, so there it is sideways, or any way once a finger has
  // rested on it. A browser makes up its own mind about what lies between, so it's told. A finger that only rested and went nowhere has pressed. Whoever takes the piece back
  // to where it came from, or presses Escape, has changed their mind.
  const pulled = useRef(false), calmed = useRef(0), held = useRef<(() => void) | null>(null);
  const pull: Hand['pull'] = (e, is, from, tint) => {
    if (e.button) return; const id = e.pointerId, x0 = e.clientX, y0 = e.clientY, mouse = e.pointerType === 'mouse', b = e.currentTarget; let on = false, ready = false, over = false, ours = false, far = 0, x = x0, y = y0, ghost: HTMLElement | null = null; pulled.current = false; clearTimeout(calmed.current);
    const out_ = (dx: number, dy: number, far: number) => (from === 'row' ? dy < -far && -dy > Math.abs(dx) : Math.abs(dx) > far && Math.abs(dx) > Math.abs(dy));
    const steer = (m: TouchEvent) => { const t = m.touches[0]; if ((ours ||= on || ready || out_(t.clientX - x0, t.clientY - y0, 3)) && m.cancelable) m.preventDefault(); };
    // what one holds, until it is in the room; not under the finger
    const show = () => { if (ghost) ghost.style.translate = `${x}px ${y - (mouse ? 0 : 40)}px`; }, hide = () => { ghost?.remove(); ghost = null; };
    const raise = () => { const src = smallOf(is); if (src && !ghost) { ghost = Object.assign(new Image(), { src, className: 'deco-ghost', alt: '' }); root.current!.append(ghost); } show(); };
    const quit = () => { over = pulled.current = true; held.current = null; clearTimeout(rest); hide(); if (!w.coming) return; w.coming = null; if (!moves.letGo('Left as it was')) again(); };
    const begin = () => {
      on = pulled.current = true; if (moves.held || moves.spin || w.full(is)) { over = true; hide(); return; } if (!defs[is].tops) away();
      w.settle(); w.choose(null); w.coming = w.make(is, tint); held.current = quit; again(); try { b.setPointerCapture(id); } catch { /* it let go already */ } raise();
    };
    const rest = mouse || from === 'row' ? 0 : window.setTimeout(() => { ready = true; held.current = quit; raise(); }, 380);
    const back = () => [foot.current, small ? null : root.current!.querySelector('.deco-grid')].some((el) => { const r = el?.getBoundingClientRect(); return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
    const go = (m: globalThis.PointerEvent) => {
      if (m.pointerId !== id || over) return; const dx = m.clientX - x0, dy = m.clientY - y0; x = m.clientX; y = m.clientY; far = Math.max(far, Math.hypot(dx, dy));
      if (!on) { if (far > 8) clearTimeout(rest); if (mouse ? far < 7 : ready ? far <= 8 : !out_(dx, dy, 12)) return; begin(); if (over) return; }
      const t = w.coming; if (!t) { over = true; hide(); return; } show(); const there = w.has(t);
      if (back()) { if (there) { moves.away(); raise(); } return; }
      if (!there) { const r = floor.current!.getBoundingClientRect(); if (x < r.left || x > r.right || y < r.top || y > r.bottom) return; const was = moves.remember(); w.into(t); w.sel = t; moves.bring(t, was, !mouse); }
      if (moves.held?.got && !moves.held.got.bad) hide(); // it can be seen in the room now
      moves.to(...at(m), m.ctrlKey || m.metaKey);
    };
    const end = (m: globalThis.PointerEvent) => {
      if (m.pointerId !== id) return; clearTimeout(rest); hide(); held.current = null; removeEventListener('pointermove', go); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); b.removeEventListener('touchmove', steer);
      const calm = () => { clearTimeout(calmed.current); calmed.current = window.setTimeout(() => { pulled.current = false; }, 400); }; // the click that may follow is no press
      if (!on && !over) { // after a long press not every phone sends a click
        if (mouse || m.type !== 'pointerup' || far > 8 || m.timeStamp - e.timeStamp < 380) return; const late = window.setTimeout(() => { pulled.current = true; calm(); hand.add(is, tint); }, 120); b.addEventListener('click', () => clearTimeout(late), { once: true }); return;
      }
      calm(); if (over) return; const t = w.coming; w.coming = null; if (!moves.letGo(m.type === 'pointercancel' ? 'It slipped' : undefined)) again();
      if (t && w.has(t)) { use(is); if (small) setAll(false); floor.current?.focus({ preventScroll: true }); } else b.focus({ preventScroll: true });
    };
    addEventListener('pointermove', go); addEventListener('pointerup', end); addEventListener('pointercancel', end); b.addEventListener('touchmove', steer, { passive: false });
  };
  // On a phone the room comes out from under the pieces once something is chosen. The keys go to the room, so that the arrows move what one has.
  const hand: Hand = {
    pull, pulled: () => { const was = pulled.current; pulled.current = false; return was; },
    add: (is, tint, like) => { if (!defs[is].tops) away(); if (!w.add(is, tint, like)) return; moves.named(); use(is); if (small) setAll(false); floor.current?.focus({ preventScroll: true }); },
    go: (t) => { const on = moves.on(w.doc.board).includes(t); if (!on) away(); w.choose(t); moves.named(); world.seek(t, true); if (small) setAll(false); floor.current?.focus({ preventScroll: true }); },
    walls: () => { w.choose(null); setTab('walls'); setAll(false); toTray(); },
  };

  // ---------- what there is ----------
  const shell = shells[w.doc.shell], finish = w.doc.finish ?? {}, kinds = side === 'wall' ? walls : floors, now = finish[side];
  const hues = () => { const c = new Set<string>(); for (const f of [finish.wall, finish.floor]) if (f) c.add(f[1]); if (!finish.wall) c.add(shell.wall); for (const t of w.all) if (t.tint) c.add(hue(defOf(t).tints, t.tint) as string); return [...c].filter((x) => isColour(x)).slice(0, 14); };
  const dress = (f: [string, string] | null, trying = false) => w.alter(() => { const next = { ...w.doc.finish }; if (f) next[side] = f; else delete next[side]; if (Object.keys(next).length) w.doc.finish = next; else delete w.doc.finish; }, trying);
  // A colour that was chosen goes along to another kind of wall; the one a wall came with doesn't.
  const wear = (k: string) => dress([k, now && now[1] !== kinds[now[0]][1] ? now[1] : kinds[k][1]]);
  const paint = (c: string, trying = false) => dress([w.doc.finish?.[side]?.[0] ?? (side === 'wall' ? 'plaster' : 'boards'), c], trying);
  // where the colours open: not over what is being coloured
  const spot = def && (board ? boardAt(w.doc) : standing(w.doc, sel!) as Point), aside = !spot || spot.x > 0 ? 'left' : 'right';
  // The skirting is what a window is painted like that nobody has painted.
  const plain = (is: string) => (is === 'tall' ? '#1d2023' : world.shell.paint.trim.color.getHexString().padStart(7, '#')), trim = def?.glass ? plain(sel!.is) : '';
  const tintNow = def && (sel!.tint ? hue(def.tints, sel!.tint) as string : trim), paintNow = now?.[1] ?? (side === 'wall' ? shell.wall : '#8a6a4c');
  const any = <button type="button" className="deco-any" aria-expanded={mixing} aria-label="Any colour" title="Any colour" onClick={() => { setMixing(!mixing); if (mixing) w.mixed(); }} />;

  // A thing in the room is chosen: the lines over the pieces are about it, and the pieces make way only for covers.
  const covers = !!sel && mine.length > 0 && (board || onWall || !!def?.holds), shown = sel && tab !== 'here' ? 'pieces' : tab;
  const on = sel ? moves.on(sel) : [];
  const toRoom = near && !placing /* the arrows can be there */ && <button type="button" className="chip leave" aria-label="Back to the room" onClick={() => { away(); again(); }}><Left /><span>{small ? 'Room' : 'Back to the room'}</span></button>;
  const closeUp = reach && !near && (board || little) && <button type="button" className="deco-pill" onClick={closer}>Look from close by</button>;
  const ends = <>
    <button type="button" className="deco-plain" aria-label="Undo" title="Undo" aria-disabled={!w.past.length} onClick={() => w.undo()}><Icon d={UNDO} /></button>
    <button type="button" className="deco-plain" aria-label="Redo" title="Redo" aria-disabled={!w.future.length} onClick={() => w.redo()}><Icon d={REDO} /></button>
    <button type="button" className="deco-done" onClick={() => { w.settle(); w.mixed(); done(); }}>Done</button>
  </>;

  return (
    <div className="deco" ref={root} data-holding={!!(moves.held?.up || moves.spin || w.coming) || undefined} data-moving={moves.held?.up && !w.coming ? 'held' : placing ? 'asked' : undefined} data-beside={beside || undefined} data-chosen={!!sel || undefined}>
      <div ref={floor} className="deco-floor" tabIndex={0} role="application" aria-label={`Your room. ${sel ? `${name} ${onWall ? 'are' : 'is'} chosen.` : `${w.all.length === 1 ? 'One thing' : `${w.all.length} things`} in it.`}`} aria-describedby="deco-how" onPointerDown={press} onPointerMove={drag} onPointerUp={lift} onPointerCancel={lift} onContextMenu={(e) => e.preventDefault()} />
      <Over desk={w} moves={moves} world={world} turns={!!def && !def.wall && !placing /* there are buttons for it, and four arrows where it would be */} name={name ?? ''} />
      {placing && sel && <Arrows moves={moves} wall={!!sel.side} />}
      {small ? <div className="deco-top">{toRoom}{ends}</div> : near && <div className="deco-top">{toRoom}</div>}
      <p id="deco-how" className="deco-how">{sel?.side ? 'Arrows move it, with Shift by more, and round the corner if you press once more there. Delete removes it, Escape lets go.' : sel ? 'Arrows move it, with Shift by more. R turns it, comma and full stop turn it a little. Delete removes it, Escape lets go.' : near ? 'Arrows look along the sideboard, plus and minus go nearer and back. Escape goes one step back.' : 'Arrows look about. Choose a thing under In this room.'}</p>
      <p className="deco-say" role="status" data-on={said.on || undefined}>{said.text}</p>

      <div className="deco-foot" ref={foot}>
        {mixing && sel && def?.any && <Mixer key="tint" colour={tintNow!} near={hues()} aside={aside} pick={(c, trying) => w.paint(sel, c, trying)} shut={settled} />}
        {mixing && !sel && tab === 'walls' && <Mixer key={side} colour={paintNow} near={hues()} aside={aside} pick={paint} shut={settled} />}
        <div className="deco-tray">
          <div className="deco-head">
            {sel ? (
              <div key="chosen" className="deco-chosen" role="group" aria-label={name!}>
                <button type="button" className="deco-plain" aria-label="Done with this" title="Done with this" onClick={leave}><Left /></button>
                <b>{name}</b>
                {board && <div className="deco-chips" role="group" aria-label="Where it stands">{shell.places.map((p) => <button key={p} type="button" aria-pressed={w.stands(p)} onClick={() => w.stand(p)}>{STANDS[p as keyof typeof STANDS]}</button>)}</div>}
                {onWall && w.doc.shelf && <div className="deco-chips"><button type="button" onClick={() => moves.backToBoard()}>Over the sideboard</button></div>}
                <div role="group" aria-label="Move and turn">
                  <button type="button" className="deco-plain" aria-label="Move" title="Move" aria-pressed={placing} onClick={() => place(!placing)}><Icon d={MOVE} /></button>
                  {def && !def.wall && <><Turn moves={moves} way={1} name="Turn left" d={CCW} /><Turn moves={moves} way={-1} name="Turn right" d={CW} /></>}
                  {def?.lies && moves.covered(sel) && <button type="button" className="deco-plain" aria-label="To the top" title="To the top" onClick={() => moves.toTop()}><Icon d={TOP} /></button>}
                </div>
                {def && !board && <button type="button" className="deco-plain" aria-label="Remove" title="Remove" onClick={bin}><Icon d={BIN} /></button>}
              </div>
            ) : <div key="tabs" className="deco-tabs sorter" role="group" aria-label="What to change">{(Object.entries(TABS) as [Tab, string][]).map(([k, text]) => <button key={k} type="button" aria-pressed={k === tab} onClick={() => { setTab(k); if (k !== 'pieces' && k !== 'here') setAll(false); }}>{k === 'walls' ? <>Walls<span> and floor</span></> : k === 'here' ? <>In <span>this </span>room</> : text}</button>)}</div>}
            {!small && <div className="deco-ends">{ends}</div>}
          </div>

          {!sel && beside && <p className="deco-hint">{tab === 'here' ? 'Press a thing to choose it and to see where it is.' : 'Press a piece to add it, or drag it to where it should stand.'}</p>}
          <Pieces show={shown === 'pieces' || shown === 'here' ? shown : null} aside={covers}
            about={placing ? <p className="deco-hint">Tap where it should go</p> : onWall ? <p className="deco-hint">{w.doc.shelf ? 'They stay here when the sideboard moves' : 'They go along with the sideboard'}</p> : sel && def && <>{(def.lies || def.glass) && <div className="deco-chips deco-sizes" role="group" aria-label="Size">{RUGS.filter(([k]) => def.lies || k !== 'xl').map(([k, short, long]) => <button key={k} type="button" aria-label={long} title={long} aria-pressed={sizeIn(sel) === k} onClick={() => moves.size(k)}>{short}</button>)}</div>}<Strip label="Colour" className="deco-dots">{def.glass && <Dot colour={trim} name="Like the skirting" on={!sel.tint} pick={() => { setMixing(false); w.paint(sel); }} />}{Object.entries(def.tints).map(([k, [name, c]]) => <Dot key={k} colour={c} name={name} on={sel.tint === (def.glass ? c : k)} pick={() => { setMixing(false); w.paint(sel, def.glass ? c : k); }} />)}{isColour(sel.tint) && !(def.glass && Object.values(def.tints).some(([, c]) => c === sel.tint)) && <Dot colour={sel.tint} name={`Your colour, ${sel.tint}`} on pick={() => setMixing(true)} />}{def.any && any}</Strip>{closeUp}{on.length ? <div className="deco-goes"><span aria-hidden="true">On it</span><Strip label="On it">{on.map((t, i) => <button key={i} type="button" aria-label={defOf(t).name} title={defOf(t).name} onClick={() => { w.choose(t); moves.named(); }}><Small of={t.is} /></button>)}</Strip></div> : board ? w.doc.ledge.length > 0 && <button type="button" className="deco-pill" onClick={() => w.choose(moves.records)}>Move the records</button> : !closeUp && <Goes is={idOf(sel)} have={new Set(w.all.map((t) => idOf(t)))} hand={hand} near={near} />}</>} things={w.all} plain={plain} chosen={sel} hand={hand} near={near} open={all} setOpen={(open) => (open ? setAll(true) : close())} over={root} />
          {!sel && tab === 'walls' && <div className="deco-find">
            <div className="deco-chips" role="group" aria-label="Which">{(['wall', 'floor'] as const).map((k) => <button key={k} type="button" aria-pressed={k === side} onClick={() => setSide(k)}>{k === 'wall' ? 'Walls' : 'Floor'}</button>)}</div>
            <Strip label="Colour" className="deco-dots">{now && !PAINTS.some(([, c]) => c === now[1]) && <Dot colour={now[1]} name={now[1] === kinds[now[0]][1] ? 'As it comes' : `Your colour, ${now[1]}`} on pick={() => {}} />}{now && now[1] !== kinds[now[0]][1] && <Dot colour={kinds[now[0]][1]} name="As it comes" on={false} pick={() => paint(kinds[now[0]][1])} />}{PAINTS.map(([name, c]) => <Dot key={c} colour={c} name={name} on={now?.[1] === c} pick={() => { setMixing(false); paint(c); }} />)}{any}</Strip>
          </div>}

          {covers && !board && !onWall && <Covers label="The cover in it" note="In the frame" ids={mine} on={(id) => sel!.disc === id} pick={(id) => w.alter(() => { sel!.disc = id; })} />}
          {covers && (board || onWall) && <Covers label={`Records on the wall, up to ${LEDGE}`} note={<>On the wall<br />{w.doc.ledge.length} of {LEDGE}</>} ids={mine} on={(id) => w.doc.ledge.includes(id)} pick={(id) => {
            const on = w.doc.ledge.includes(id); if (!on && w.doc.ledge.length >= LEDGE) return tell(`The wall holds ${LEDGE}`);
            const was = w.doc.ledge; w.doc.ledge = on ? was.filter((d) => d !== id) : [...was, id]; const why = w.first(), then = w.doc.ledge; w.doc.ledge = was; if (why) return tell(why); if (!then.length) w.sel = sel?.is ? sel : null; w.alter(() => { w.doc.ledge = then; });
          }} />}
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
