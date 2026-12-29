// Which of hundreds of tiles are near the window: only those are there. The others are their names, where they would be, so that the page is as long as it is
// and whoever searches it finds them all. The first and the last are always there, for the keyboard to come in by, and the one that has the focus
// with those before and after it, for Tab to go on to.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';

const MANY = 60; // fewer are all there
// What was pressed or had the focus last, for each page of the history: on the way back it has it again, so that nobody with a keyboard begins anew at the first of hundreds.
// Without the router's name for that page nothing is remembered, or it would be given to one that is opened anew.
const left = new Map<string, string>(); export const here = () => (history.state as { __TSR_key?: string } | null)?.__TSR_key;

/** Leads to the one with that id, and `keys` says that a key did. */
export type Way = (id: string, keys?: boolean) => void;

/** For a list of `keys`, each in an `<li>` as large as the others: a grid on the sheet, or `across` it one row that is scrolled by itself. `beside`: how many
 * stand side by side, or 0 as long as that isn't known; `tall`: how tall they are. `near` is asked for each such line. */
export function useNear(keys: string[], across = false) {
  const box = useRef<HTMLUListElement>(null), n = keys.length, many = n > MANY;
  const [{ beside, tall, from, to }, set] = useState({ beside: +across, tall: 0, from: 0, to: 0 }), [held, hold] = useState(() => left.get(here() ?? '') ?? ''), sizes = useRef<ResizeObserver>(null);
  useLayoutEffect(() => {
    if (!many) return;
    const ul = box.current!, sheet = across ? ul : ul.closest('dialog')!, side = across ? 'left' : 'top', now = { beside: 1, tall: 0, from: 0, to: 0 };
    let step = 0, wide = 0; // from one line to the next, and how wide the sheet was when that was measured
    let top: { n: number; off: number } | null = null, put = NaN; // the first disc in the window and how far down it is, and where the sheet was put for it
    const above = () => sheet.getBoundingClientRect()[side] - ul.firstElementChild!.getBoundingClientRect()[side];
    const look = () => {
      if (!(step > 0)) return; // the sheet is shut
      const gone = above(), room = across ? sheet.clientWidth : sheet.clientHeight;
      now.from = Math.floor((gone - room) / step); now.to = Math.ceil((gone + 2 * room) / step); // as much again before and after what is seen
      set((was) => (Object.keys(now) as (keyof typeof now)[]).every((k) => was[k] === now[k]) ? was : { ...now });
    };
    // Not while the sheet has another width already and nothing was measured since, nor when it is where it was put: whoever turns a phone and turns it back is where they were.
    const mark = () => {
      if (across || !(step > 0) || sheet.scrollTop === put || sheet.clientWidth !== wide || Math.abs(ul.firstElementChild!.getBoundingClientRect().height - now.tall) > .1) return;
      const gone = above(), r = Math.ceil(gone / step); top = gone > 0 ? { n: r * now.beside, off: r * step - gone } : null; put = NaN;
    };
    const measure = () => {
      const had = [now.beside, step].join(), { width, height } = ul.firstElementChild!.getBoundingClientRect(), { gridTemplateColumns: columns, rowGap, columnGap } = getComputedStyle(ul);
      if (!height) return;
      if (across) step = width + parseFloat(columnGap);
      else { now.beside = columns.split(' ').length; now.tall = height; step = height + parseFloat(rowGap); ul.style.minHeight = `${Math.ceil(n / now.beside) * step - parseFloat(rowGap)}px`; } // at once: where somebody was is gone back to before the rest is there
      wide = sheet.clientWidth;
      if (top && had !== [now.beside, step].join()) { // other rows, and the same disc in the window. The browser would hold on to a tile that is about to stand elsewhere
        ul.style.overflowAnchor = 'none'; requestAnimationFrame(() => { ul.style.overflowAnchor = ''; });
        sheet.scrollTop += Math.floor(top.n / now.beside) * step - top.off - above(); put = sheet.scrollTop;
      }
      look();
    };
    const seen = sizes.current = new ResizeObserver(() => flushSync(measure)), scrolled = () => { mark(); flushSync(look); }; // before anything of it is painted
    if (!across) ul.style.minHeight = `${n * 40}rem`; // more than enough while it is measured, or the sheet would be cut to the few tiles that are there and lose its place
    measure(); mark(); seen.observe(ul); seen.observe(sheet); sheet.addEventListener('scroll', scrolled, { passive: true });
    return () => { seen.disconnect(); sheet.removeEventListener('scroll', scrolled); ul.style.minHeight = ''; };
  }, [many, n, across]);
  useLayoutEffect(() => { const one = many && box.current!.firstElementChild, seen = sizes.current; if (!one || !seen) return; seen.observe(one); return () => seen.unobserve(one); }, [many, n, across, keys[0]]); // the list itself stays as long as it is when its tiles get smaller
  useEffect(() => {
    if (!held || !keys.includes(held)) return;
    // a frame later, as the page that comes takes the focus first
    const soon = requestAnimationFrame(() => { const now = document.activeElement; if (!now || now === document.body || now.id === 'page') box.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(held)}"] a`)?.focus({ preventScroll: true }); });
    return () => cancelAnimationFrame(soon);
  }, []);
  const touch = (e: SyntheticEvent) => { const { key } = (e.target as Element).closest('li')?.dataset ?? {}; if (!key) return; const page = here(); if (page) left.set(page, key); if (many) hold(key); };
  /** Goes to one of them, wherever it is: it is there at once, in the middle of the window, and has the focus. WebKit doesn't show which that is if the last thing was a click, so for keys it is told to. */
  const go: Way = useCallback((key, keys) => {
    if (many) flushSync(() => hold(key));
    const at = box.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"] a`); at?.scrollIntoView({ block: 'center', inline: 'nearest' }); at?.focus({ preventScroll: true, ...(keys && { focusVisible: true }) });
  }, [many]);
  const line = held ? Math.floor(keys.indexOf(held) / beside) : -1, last = Math.ceil(n / beside) - 1;
  return { list: { ref: box, onFocus: touch, onClickCapture: touch }, go, many, beside, tall, near: (l: number) => !many || l === 0 || l === last || (line >= 0 && Math.abs(l - line) <= 1) || (l >= from && l < to) };
}
