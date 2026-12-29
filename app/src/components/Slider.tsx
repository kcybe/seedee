// Going a long way along the shelf: the slider by the buttons, the letter over the discs, and typing one.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { covered } from '~/lib/home';
import { letters } from '~/lib/keys';
import { findTyped, signOf } from '~/lib/letters';
import { Live, useLive } from '~/lib/live';
import { cd, tell } from '~/lib/player';
import type { Album } from '~/lib/types';
import { useCollection, useThere } from '~/lib/use';
import './slider.css';

const MANY = 20; // a shelf with fewer discs is at hand as it is
const KNOB = 22; // as wide as in slider.css

const sign = new Live({ text: '', on: false });
let timer: ReturnType<typeof setTimeout>;
const show = (text: string) => { clearTimeout(timer); sign.set(text ? { text, on: true } : { on: false }); };
const hide = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => sign.set({ on: false }), ms); };

/** `front` is the disc in front. */
export function Slider({ front }: { front: Album }) {
  const own = useCollection(), { sweeps } = useLive(cd), box = useRef<HTMLDivElement>(null), stands = useRef({ shelf: [] as Album[], order: '' });
  const [at, setAt] = useState<number | null>(null), hand = useRef<{ x: number; off: number } | null>(null); // the place where a hand holds it, and that hand
  // While the shelf makes way for others it tells what stands there still, and then moves once. A hand on it is already among the new ones.
  if (!sweeps || at !== null) stands.current = { shelf: [...own.shelf], order: own.view.order };
  const { shelf, order } = stands.current, most = shelf.length - 1;
  const here = Math.max(0, at === null ? shelf.indexOf(front) : Math.round(at)), disc = shelf[here];

  function follow() {
    const { shelf, view: { order } } = own, most = shelf.length - 1;
    const { left, width } = box.current!.getBoundingClientRect(), long = width - KNOB, x = hand.current!.x + hand.current!.off - left - KNOB / 2;
    const to = Math.min(1, Math.max(0, x / long)) * most, near = Math.round(to);
    // a disc likes to be in front rather than nearly so, and where they are too close together for a finger to stop between two, it always is
    if (!(tell((e) => e.pull(long / most < 4 ? near : near + 4 * (to - near) ** 3)) ?? true)) return leave();
    setAt(to); show(signOf(shelf[near], order, own.last));
  }
  function take(e: PointerEvent) {
    if (e.button || hand.current) return;
    const { left, width } = box.current!.getBoundingClientRect(), off = left + KNOB / 2 + (width - KNOB) * (here / most) - e.clientX;
    hand.current = { x: e.clientX, off: Math.abs(off) <= KNOB ? off : 0 }; // the knob doesn't jump under a finger that isn't quite in the middle of it
    e.currentTarget.setPointerCapture(e.pointerId); follow();
  }
  function leave() { if (!hand.current) return; hand.current = null; tell((e) => e.release()); if (!cd.now.sweeps) setAt(null); hide(450); }
  // discs came or went while it is held: the hand is where it was, and what is there now comes to the front
  useLayoutEffect(() => { if (hand.current) { if (own.shelf.length < MANY) leave(); else follow(); } }, [own.version]);
  useLayoutEffect(() => { if (!sweeps && !hand.current) setAt(null); }, [sweeps]);
  useEffect(() => leave, []);
  // a finger on it moves nothing else, and no browser its own way
  useEffect(() => { const el = box.current, stop = (e: Event) => e.preventDefault(); el?.addEventListener('touchstart', stop, { passive: false }); return () => el?.removeEventListener('touchstart', stop); }, [most + 1 < MANY]);

  if (most + 1 < MANY) return null;
  return (
    <div className="slide" ref={box} data-held={at === null ? undefined : ''} style={{ '--at': (at ?? here) / most } as CSSProperties}
      onPointerDown={take} onPointerMove={(e) => { if (hand.current) { hand.current.x = e.clientX; follow(); } }} onLostPointerCapture={leave} onMouseDown={(e) => e.preventDefault()}>
      <input id="slider" type="range" min={1} max={most + 1} step={1} value={here + 1} aria-label="Disc on the shelf" aria-valuetext={`Disc ${here + 1} of ${most + 1}, ${disc?.title} by ${disc?.artist}`}
        onChange={(e) => { const to = +e.target.value - 1; tell((p) => p.leaf(own.shelf.indexOf(shelf[to]!))); }} />
      <i />
    </div>
  );
}

/** The letter, large, while the slider or the keys go past the discs. It listens to the keys as well. */
export function Sign() {
  const own = useCollection(), { text, on } = useLive(sign);
  useThere('sign', on);
  useEffect(() => {
    let typed = '', last = 0;
    // before the engine hears of it: a space in the middle of a name isn't meant for the music
    const press = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.defaultPrevented || !letters.now.on) return;
      const el = e.target instanceof Element ? e.target : null, going = typed && e.timeStamp - last < 900;
      if (document.body.dataset.view !== 'browse' || covered() || document.querySelector('[role=menu]') || el?.closest('input:not([type=range]), textarea, select, [contenteditable]')) return;
      if (e.key === ' ' && going) { typed += ' '; last = e.timeStamp; e.preventDefault(); e.stopImmediatePropagation(); return; }
      if ([...e.key].length !== 1 || !/[\p{L}\p{N}]/u.test(e.key)) return;
      typed = (going ? typed : '') + e.key; last = e.timeStamp;
      const to = findTyped(own.shelf, own.view.order, typed); if (to < 0) return;
      tell((p) => p.leaf(to)); show(signOf(own.shelf[to], own.view.order, own.last)); hide(900);
    };
    addEventListener('keydown', press, true); return () => removeEventListener('keydown', press, true);
  }, [own]);
  return <div className="sign" data-on={on ? '' : undefined} data-words={text.length > 4 || undefined} aria-hidden="true">{text}</div>;
}
