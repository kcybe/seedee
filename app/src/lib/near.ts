// Which of hundreds of tiles are near the window: only those are there. The others are their names, where they would be, so that the page is as long as it is
// and whoever searches it finds them all. The first and the last are always there, for the keyboard to come in by, and the one that has the focus.
import { useEffect, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';

const MANY = 60; // fewer are all there
// What was pressed or had the focus last, for each page of the history: on the way back it has it again, so that nobody with a keyboard begins anew at the first of hundreds.
const left = new Map<string, string>(), here = () => (history.state as { __TSR_key?: string } | null)?.__TSR_key ?? '';

/** For a list of `keys`, each in an `<li>` as large as the others: a grid on the sheet, or `across` it one row that is scrolled by itself. `beside`: how many
 * stand side by side, or 0 as long as that isn't known; `tall`: how tall they are. `near` is asked for each such line. */
export function useNear(keys: string[], across = false) {
  const box = useRef<HTMLUListElement>(null), n = keys.length, many = n > MANY;
  const [{ beside, tall, from, to }, set] = useState({ beside: +across, tall: 0, from: 0, to: 0 }), [held, hold] = useState(() => left.get(here()) ?? '');
  useLayoutEffect(() => {
    if (!many) return;
    const ul = box.current!, sheet = across ? ul : ul.closest('dialog')!, side = across ? 'left' : 'top', now = { beside: 1, tall: 0, from: 0, to: 0 };
    let step = 0; // from one line to the next
    const look = () => {
      if (!(step > 0)) return; // the sheet is shut
      const gone = sheet.getBoundingClientRect()[side] - ul.firstElementChild!.getBoundingClientRect()[side], room = across ? sheet.clientWidth : sheet.clientHeight;
      now.from = Math.floor((gone - room) / step); now.to = Math.ceil((gone + 2 * room) / step); // as much again before and after what is seen
      set((was) => (Object.keys(now) as (keyof typeof now)[]).every((k) => was[k] === now[k]) ? was : { ...now });
    };
    const measure = () => {
      const { width, height } = ul.firstElementChild!.getBoundingClientRect(), { gridTemplateColumns: columns, rowGap, columnGap } = getComputedStyle(ul);
      if (!height) return;
      if (across) step = width + parseFloat(columnGap);
      else { now.beside = columns.split(' ').length; now.tall = height; step = height + parseFloat(rowGap); ul.style.minHeight = `${Math.ceil(n / now.beside) * step - parseFloat(rowGap)}px`; } // at once: where somebody was is gone back to before the rest is there
      look();
    };
    const sizes = new ResizeObserver(() => flushSync(measure)), scrolled = () => flushSync(look); // before anything of it is painted
    if (!across) ul.style.minHeight = `${n * 40}rem`; // more than enough while it is measured, or the sheet would be cut to the few tiles that are there and lose its place
    measure(); sizes.observe(ul); sizes.observe(sheet); sheet.addEventListener('scroll', scrolled, { passive: true });
    return () => { sizes.disconnect(); sheet.removeEventListener('scroll', scrolled); ul.style.minHeight = ''; };
  }, [many, n, across]);
  useEffect(() => {
    if (!held || !keys.includes(held)) return;
    // a frame later, as the page that comes takes the focus first
    const soon = requestAnimationFrame(() => { const now = document.activeElement; if (!now || now === document.body || now.id === 'page') box.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(held)}"] a`)?.focus({ preventScroll: true }); });
    return () => cancelAnimationFrame(soon);
  }, []);
  const touch = (e: SyntheticEvent) => { const { key } = (e.target as Element).closest('li')?.dataset ?? {}; if (!key) return; left.set(here(), key); if (many) hold(key); };
  const line = held ? Math.floor(keys.indexOf(held) / beside) : -1, last = Math.ceil(n / beside) - 1;
  return { list: { ref: box, onFocus: touch, onClickCapture: touch }, many, beside, tall, near: (l: number) => !many || l === 0 || l === last || l === line || (l >= from && l < to) };
}
