// What opens at a button that stands in every row, a menu or a small panel. There is one for the whole app instead of one for each row.
// It has a dialog of its own, over everything and as large as the window: while the pages are open nothing outside their dialog can be
// pressed, no list can cut it off in there, and a press beside it lands on that dialog and only shuts it.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Live } from '~/lib/live';
import './pop.css';

/** Where it opens, if not at the button: at something else, or at a place in the window, which a finger covers `by` so much around it. */
export type Spot = HTMLElement | { x: number; y: number; by: number };
/** What was asked for, and the button it was asked with, or whatever has the keyboard again after. `n` counts, so that each has a dialog to itself: the one before may have shut and not be gone yet. `keys`: it was pressed with the keyboard. */
interface Asked<T> { what: T | null; at: HTMLElement | null; where?: Spot; n: number; keys: boolean }
export const asking = <T,>() => new Live<Asked<T>>({ what: null, at: null, n: 0, keys: false });

/** What belongs on the button. In a page full of them only the one that is pressed is drawn again. */
export function useOpener<T>(asked: Live<Asked<T>>, popup: 'menu' | 'dialog', what: T) {
  const ref = useRef<HTMLButtonElement>(null), open = useSyncExternalStore(asked.follow, () => !!ref.current && asked.now.at === ref.current);
  return { ref, 'aria-haspopup': popup, 'aria-expanded': open, onClick: (e: MouseEvent) => asked.set({ what, at: ref.current, where: undefined, n: asked.now.n + 1, keys: !e.detail }) } as const;
}

const GAP = 8, LOW = 250; // a panel that would have to be lower than this stands beside its button instead, and a menu if not all of it can be seen
const within = (v: number, from: number, to: number) => Math.max(from, Math.min(v, to));

/** Puts it under the button, or over it where there is more room, and wholly inside the window. It stands beside it if there is less room than `low` either way. */
function place(box: HTMLElement, panel: HTMLElement, at: Spot, low: number) {
  if ('nodeType' in at && !at.getClientRects().length) return; // the button is gone, and this stays where it was
  const b = 'nodeType' in at ? at.getBoundingClientRect() : { left: at.x - at.by, right: at.x + at.by, top: at.y - at.by + GAP - 2, bottom: at.y + at.by - GAP + 2 }, edge = getComputedStyle(box), seen = visualViewport; // which is without the part that a phone's keyboard covers
  const left = (seen?.offsetLeft ?? 0) + parseFloat(edge.paddingLeft), right = (seen ? seen.offsetLeft + seen.width : innerWidth) - parseFloat(edge.paddingRight);
  const top = (seen?.offsetTop ?? 0) + parseFloat(edge.paddingTop), bottom = (seen ? seen.offsetTop + seen.height : innerHeight) - parseFloat(edge.paddingBottom);
  panel.style.maxWidth = `${right - left}px`; panel.style.maxHeight = `${bottom - top}px`;
  const wide = panel.offsetWidth, all = panel.offsetHeight, under = bottom - b.bottom - GAP, over = b.top - GAP - top, below = under >= all || (over < all && under >= over), room = below ? under : over;
  const fits = room >= Math.min(all, low), high = fits ? Math.min(all, room) : all;
  let x = b.left + wide <= right ? b.left : b.right - wide, y = below ? b.bottom + GAP : b.top - GAP - high;
  if (!fits) { x = b.left - GAP - wide >= left ? b.left - GAP - wide : b.right + GAP; y = b.top; }
  Object.assign(panel.style, { left: `${within(x, left, right - wide)}px`, top: `${within(y, top, bottom - high)}px`, maxHeight: `${fits ? room : bottom - top}px` });
}

/** `children` get what shuts it. A `menu` goes when its button is out of sight; a panel stays, since something may be written in it. */
export function Pop<T>({ asked, menu = false, className = '', children, ...name }: { asked: Live<Asked<T>>; menu?: boolean; className?: string; 'aria-label'?: string; 'aria-labelledby'?: string; children(shut: () => void): ReactNode }) {
  const box = useRef<HTMLDialogElement>(null), panel = useRef<HTMLDivElement>(null), beside = useRef(false), low = menu ? Infinity : LOW, [{ at, where = at!, n, keys: typed }] = useState(asked.now);
  const items = () => [...panel.current!.querySelectorAll<HTMLElement>('[role=menuitem]')];
  const ring = (focusVisible: boolean) => ({ preventScroll: true, focusVisible }); // WebKit would draw it for the mouse too
  const shut = () => { if (!box.current?.open) return; /* what took a while is done, and somebody has gone on to something else */ const how = ring(!!document.activeElement?.matches(':focus-visible')); box.current.close(); if (!how.focusVisible) { at!.blur(); at!.focus(how); } };
  useLayoutEffect(() => {
    if (box.current!.open) return;
    const how = ring(typed); // and not by what has the focus: after a click in Safari that is still the page, which a script gave it
    at!.focus(how); box.current!.showModal(); // a dialog that shuts takes the keyboard back to where it was, which in Safari isn't the button that was clicked
    panel.current!.querySelector<HTMLElement>('button:enabled, input')!.focus(how);
  }, []);
  useLayoutEffect(() => place(box.current!, panel.current!, where, low)); // each time it is drawn: with an error it takes more room
  useEffect(() => {
    const move = (e: Event) => { if (!(e.target instanceof Node && panel.current!.contains(e.target))) place(box.current!, panel.current!, where, low); };
    const on = [[window, 'scroll'], [window, 'resize'], [visualViewport, 'scroll'], [visualViewport, 'resize']] as const;
    for (const [what, e] of on) what?.addEventListener(e, move, { capture: true, passive: true }); // the lists scroll by themselves when the next song begins
    let was = false;
    const sight = new IntersectionObserver((all) => { const now = all.at(-1)!.isIntersecting; if (was && !now) shut(); was = now; });
    if (menu) sight.observe(at!);
    return () => { sight.disconnect(); for (const [what, e] of on) what?.removeEventListener(e, move, true); };
  }, []);
  const keys = (e: KeyboardEvent) => {
    e.stopPropagation(); // the keys that move the shelf and work the player have their own meaning in here
    if (!menu) return;
    if (e.key === 'Tab') return shut(); // and it goes on from the button
    const all = items(), i = all.indexOf(document.activeElement as HTMLElement), to = { ArrowDown: i + 1, ArrowUp: i < 0 ? -1 : i - 1, Home: 0, End: -1 }[e.key];
    if (to !== undefined) { e.preventDefault(); all.at(to % all.length)!.focus(); }
  };
  return (
    <dialog className="pop" ref={box} {...name} onKeyDown={keys} onClose={() => { if (asked.now.n === n) asked.set({ what: null, at: null }); }}
      onPointerDown={(e) => { beside.current = e.target === box.current; }} onClick={(e) => { if (beside.current && e.target === box.current) shut(); } /* and not when words were marked in here and the mouse let go of them outside */}>
      <div className={`menu ${className}`} ref={panel} tabIndex={-1} {...(menu && { role: 'menu', ...name })}>{children(shut)}</div>
    </dialog>
  );
}
