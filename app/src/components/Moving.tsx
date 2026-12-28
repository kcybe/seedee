// What lies over the room while a thing in it is moved or turned: thin lines to what caught it, a dot under what a finger holds up, the round handle that turns it, and four arrows. It is on the page
// and not in the room, and follows after each picture of that, so it never makes the room draw one of its own.
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent as Pointer } from 'react';
import { footOf, marks } from '~/lounge/moving.js';
import { radians, sizeOf, standing } from '~/lounge/places.js';
import { PIECES } from '~/lounge/pieces.js';
import type { Desk, Moves } from './moves';
import './moving.css';

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const LINES = 6, NEAR = 54, EDGE = 26, KNOB = 20; // lines there can be at once; pixels from the middle of a thing to its handle at least, from that to the edge of the picture, and to the thing it turns
const flat = (t: { is: string }) => (PIECES as unknown as Record<string, { lies?: boolean }>)[t.is].lies;

/** `turns`: whether what is chosen can be turned. */
export function Over({ desk, moves, world, turns, name }: { desk: Desk; moves: Moves; world: { w: number; h: number; clear: { top: number; bottom: number }; outline(t: unknown): number[] | null; after?: (() => void) | null }; turns: boolean; name: string }) {
  const svg = useRef<SVGSVGElement>(null), dot = useRef<SVGGElement>(null), knob = useRef<HTMLButtonElement>(null), by = useRef<number | null>(null), t = desk.sel;
  const follow = useRef(() => {});
  follow.current = () => {
    const { doc, sel: t, world: { eye } } = desk, on = t ? moves.lines : [], ends = t && on.length ? marks(doc, t, on) as [number[], number[]][] : [];
    [...svg.current!.querySelectorAll('line')].forEach((el, i) => { const m = ends[i]; el.style.display = m ? '' : 'none'; if (m) { const [[x1, y1], [x2, y2]] = m.map((p) => eye.spot(p)); for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) el.setAttribute(k, v.toFixed(1)); } });
    const up = !!t && moves.lifted; dot.current!.style.display = up ? '' : 'none'; if (up) dot.current!.setAttribute('transform', `translate(${eye.spot(footOf(doc, t)).map((v) => v.toFixed(1)).join()})`);
    // the arrows are at the side where they cover less of what they move, but never go away from under a finger
    const box = t ? world.outline(t) : null, arrows = svg.current!.closest('.deco')?.querySelector<HTMLElement>('.over-arrows');
    if (arrows && box && !arrows.dataset.on) { const w = arrows.offsetWidth, at = arrows.offsetTop, over = (x: number) => Math.max(0, Math.min(box[2], x + w) - Math.max(box[0], x)) * Math.max(0, box[3] - Math.max(box[1], at)); arrows.toggleAttribute('data-left', over(0) < over(world.w - w) - 200); }
    const b = knob.current; if (!b || !t || t.side) return; const put = (x: number, y: number) => { b.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; }, { top, bottom } = world.clear, end = world.h - bottom;
    if (moves.spin?.last) return put(...moves.spin.last); // under the finger that has it
    // before the thing, on the side it looks to, so it goes round with it
    const a = radians(t.deg!), h = (standing(doc, t) as { y: number }).y, far = Math.hypot(...sizeOf(t) as [number, number]) / 2 + 0.6, m = eye.spot([t.at[0], h, t.at[1]]), p = eye.spot([t.at[0] + Math.sin(a) * far, h, t.at[1] + Math.cos(a) * far]), dx = p[0] - m[0], dy = p[1] - m[1], n = Math.hypot(dx, dy) || 1, k = Math.max(1, NEAR / n);
    const x = m[0] + dx * k, y = m[1] + dy * k, within = (v: number, from: number, to: number) => Math.min(to - EDGE, Math.max(from + EDGE, v)), upon = (x: number, y: number) => box![0] - KNOB < x && x < box![2] + KNOB && box![1] - KNOB < y && y < box![3] + KNOB;
    if (box && !flat(t)) {
      // not on the thing itself: farther out that way, or else below it, beside it or above, whatever there is room for, and in the corner that is nearest if it fills the picture
      let out = 0; while (upon(x + dx / n * out, y + dy / n * out) && out < 600) out += 4; const [l, u, r, d] = box, mid = (l + r) / 2;
      const free = [[x + dx / n * out, y + dy / n * out], [mid, d + KNOB + 2], [r + KNOB + 2, m[1]], [l - KNOB - 2, m[1]], [mid, u - KNOB - 2]].find(([x, y]) => x === within(x, 0, world.w) && y === within(y, top, end))
        ?? [EDGE, world.w - EDGE].flatMap((x) => [end - EDGE, top + EDGE].map((y) => [x, y])).filter(([x, y]) => !upon(x, y)).sort((p, q) => Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y))[0]; if (free) return put(free[0], free[1]);
    }
    put(within(x, 0, world.w), within(y, top, end));
  };
  useEffect(() => { world.after = () => follow.current(); return () => { world.after = null; }; }, [world]);
  useLayoutEffect(() => follow.current());

  const spot = (e: Pointer<HTMLElement>): [number, number] => { const r = svg.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  // Only the finger that took it lets it go. If the button is ever gone from under that, so is the turn.
  const done = (e: Pointer<HTMLElement>, why?: string) => { if (e.pointerId !== by.current) return; by.current = null; if (moves.spin) moves.letGo(why); };
  useEffect(() => () => { if (moves.spin) moves.letGo(); }, [turns]);
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: 5, ArrowUp: 5, ArrowRight: -5, ArrowDown: -5, PageUp: 45, PageDown: -45 }[e.key]; if (!by) return; e.preventDefault(); if (Math.abs(by) > 5) moves.turn(by > 0 ? 1 : -1, { on: e.repeat }); else moves.turn(by > 0 ? 1 : -1, { little: true, on: e.repeat });
  };
  return (
    <div className="over">
      <svg ref={svg} aria-hidden="true">{Array.from({ length: LINES }, (_, i) => <line key={i} />)}<g ref={dot}><circle r="7" /><circle r="3" /></g></svg>
      {turns && t && (moves.spin || !moves.held?.up) && <button ref={knob} type="button" className="over-turn" role="slider" aria-label={`Turn the ${name.toLowerCase()}`} aria-valuemin={0} aria-valuemax={359} aria-valuenow={t.deg} aria-valuetext={`${t.deg} degrees`} title="Turn" onKeyDown={keys}
        onPointerDown={(e) => { if (e.button || moves.spin) return; moves.grab(...spot(e)); if (!moves.spin) return; by.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (moves.spin && e.pointerId === by.current) moves.to(...spot(e), e.ctrlKey || e.metaKey); }}
        onPointerUp={(e) => done(e)} onPointerCancel={(e) => done(e, 'Left as it was')} onLostPointerCapture={(e) => done(e)}><Icon d="M18.500 9.500A7.200 7.200 0 105.600 15M18.800 4.800v4.900h-4.900" /></button>}
    </div>
  );
}

const ARROWS: [string, number, number, string][] = [['To the back', 0, -1, 'M12 19V5M6 11l6-6 6 6'], ['To the left', -1, 0, 'M19 12H5M11 6l-6 6 6 6'], ['To the right', 1, 0, 'M5 12h14M13 6l6 6-6 6'], ['To the front', 0, 1, 'M12 5v14M6 13l6 6 6-6']];
/** Four arrows, for whoever has no keys and wants it exactly there. Held down they go on. */
export function Arrows({ moves, wall }: { moves: Moves; wall: boolean }) {
  const timer = useRef(0), root = useRef<HTMLDivElement>(null), stop = () => { clearTimeout(timer.current); delete root.current?.dataset.on; }; useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div ref={root} className="over-arrows" role="group" aria-label="Move by a little">
      {ARROWS.map(([name, x, z, d], i) => <button key={name} type="button" aria-label={wall && !x ? (z < 0 ? 'Up' : 'Down') : name} onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const go = (on: boolean) => { moves.step(x, z, { on }); timer.current = window.setTimeout(go, on ? 70 : 400, true); }; stop(); root.current!.dataset.on = ''; go(false); }}
        onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onClick={(e) => { if (!e.detail) moves.step(x, z); /* pressed by a key, or by what reads it aloud */ }} style={{ gridArea: 'ulrd'[i] }}><Icon d={d} /></button>)}
    </div>
  );
}

/** Turns by an eighth, and held down it goes on turning by a little, for whoever can't drag the handle: all of that is one step for Undo. */
export function Turn({ moves, way, name, d }: { moves: Moves; way: 1 | -1; name: string; d: string }) {
  const timer = useRef(0), went = useRef(false), stop = () => clearTimeout(timer.current); useEffect(() => stop, []);
  return <button type="button" className="deco-plain over-hold" aria-label={name} title={`${name}. Hold it to turn by a little`} onContextMenu={(e) => e.preventDefault()}
    onPointerDown={(e) => { if (e.button) return; went.current = false; const go = () => { moves.turn(way, { little: true, on: went.current }); went.current = true; timer.current = window.setTimeout(go, 110); }; stop(); timer.current = window.setTimeout(go, 450); }}
    onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop} onClick={(e) => { const held = went.current && e.detail; went.current = false; if (!held) moves.turn(way); }}><Icon d={d} /></button>;
}
