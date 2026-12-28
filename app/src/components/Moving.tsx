// What lies over the room while a thing in it is moved or turned: thin lines to what caught it, a dot under what a finger holds up, the round handle that turns it, and four arrows. It is on the page
// and not in the room, and follows after each picture of that, so it never makes the room draw one of its own.
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent as Pointer } from 'react';
import { footOf, marks } from '~/lounge/moving.js';
import { radians, sizeOf, standing } from '~/lounge/places.js';
import type { Desk, Moves } from './moves';
import './moving.css';

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const LINES = 6, NEAR = 54, EDGE = 26; // lines there can be at once; pixels from the middle of a thing to its handle at least, and from that to the edge of the picture

/** `turns`: whether what is chosen can be turned. */
export function Over({ desk, moves, world, turns, name }: { desk: Desk; moves: Moves; world: { w: number; h: number; after?: (() => void) | null }; turns: boolean; name: string }) {
  const svg = useRef<SVGSVGElement>(null), dot = useRef<SVGGElement>(null), knob = useRef<HTMLButtonElement>(null), t = desk.sel;
  const follow = useRef(() => {});
  follow.current = () => {
    const { doc, sel: t, world: { eye } } = desk, on = t ? moves.lines : [], ends = t && on.length ? marks(doc, t, on) as [number[], number[]][] : [];
    [...svg.current!.querySelectorAll('line')].forEach((el, i) => { const m = ends[i]; el.style.display = m ? '' : 'none'; if (m) { const [[x1, y1], [x2, y2]] = m.map((p) => eye.spot(p)); for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) el.setAttribute(k, v.toFixed(1)); } });
    const up = !!t && moves.lifted; dot.current!.style.display = up ? '' : 'none'; if (up) dot.current!.setAttribute('transform', `translate(${eye.spot(footOf(doc, t)).map((v) => v.toFixed(1)).join()})`);
    const b = knob.current; if (!b || !t || t.side) return;
    // before the thing, on the side it looks to, so it goes round with it
    const a = radians(t.deg!), h = (standing(doc, t) as { y: number }).y, far = Math.hypot(...sizeOf(t) as [number, number]) / 2 + 0.6, m = eye.spot([t.at[0], h, t.at[1]]), p = eye.spot([t.at[0] + Math.sin(a) * far, h, t.at[1] + Math.cos(a) * far]), dx = p[0] - m[0], dy = p[1] - m[1], n = Math.hypot(dx, dy) || 1, k = Math.max(1, NEAR / n);
    b.style.translate = `${Math.min(world.w - EDGE, Math.max(EDGE, m[0] + dx * k)).toFixed(1)}px ${Math.min(world.h - EDGE, Math.max(EDGE, m[1] + dy * k)).toFixed(1)}px`;
  };
  useEffect(() => { world.after = () => follow.current(); return () => { world.after = null; }; }, [world]);
  useLayoutEffect(() => follow.current());

  const spot = (e: Pointer<HTMLElement>): [number, number] => { const r = svg.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: 5, ArrowUp: 5, ArrowRight: -5, ArrowDown: -5, PageUp: 45, PageDown: -45 }[e.key]; if (!by) return; e.preventDefault(); if (Math.abs(by) > 5) moves.turn(by > 0 ? 1 : -1, { on: e.repeat }); else moves.turn(by > 0 ? 1 : -1, { little: true, on: e.repeat });
  };
  return (
    <div className="over">
      <svg ref={svg} aria-hidden="true">{Array.from({ length: LINES }, (_, i) => <line key={i} />)}<g ref={dot}><circle r="7" /><circle r="3" /></g></svg>
      {turns && t && !moves.held?.up && <button ref={knob} type="button" className="over-turn" role="slider" aria-label={`Turn the ${name.toLowerCase()}`} aria-valuemin={0} aria-valuemax={359} aria-valuenow={t.deg} aria-valuetext={`${t.deg} degrees`} title="Turn" onKeyDown={keys}
        onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); moves.grab(...spot(e)); }} onPointerMove={(e) => { if (moves.spin) moves.to(...spot(e), e.ctrlKey || e.metaKey); }}
        onPointerUp={() => { moves.letGo(); }} onPointerCancel={() => { if (moves.spin) moves.letGo('Left as it was'); }}><Icon d="M18.500 9.500A7.200 7.200 0 105.600 15M18.800 4.800v4.900h-4.900" /></button>}
    </div>
  );
}

const ARROWS: [string, number, number, string][] = [['To the back', 0, -1, 'M12 19V5M6 11l6-6 6 6'], ['To the left', -1, 0, 'M19 12H5M11 6l-6 6 6 6'], ['To the right', 1, 0, 'M5 12h14M13 6l6 6-6 6'], ['To the front', 0, 1, 'M12 5v14M6 13l6 6 6-6']];
/** Four arrows, for whoever has no keys and wants it exactly there. Held down they go on. */
export function Arrows({ moves, wall }: { moves: Moves; wall: boolean }) {
  const timer = useRef(0), stop = () => clearTimeout(timer.current); useEffect(() => stop, []);
  return (
    <div className="over-arrows" role="group" aria-label="Move by a little">
      {ARROWS.map(([name, x, z, d], i) => <button key={name} type="button" aria-label={wall && !x ? (z < 0 ? 'Up' : 'Down') : name} onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const go = (on: boolean) => { moves.step(x, z, { on }); timer.current = window.setTimeout(go, on ? 70 : 400, true); }; stop(); go(false); }}
        onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onClick={(e) => { if (!e.detail) moves.step(x, z); /* pressed by a key, or by what reads it aloud */ }} style={{ gridArea: 'ulrd'[i] }}><Icon d={d} /></button>)}
    </div>
  );
}
