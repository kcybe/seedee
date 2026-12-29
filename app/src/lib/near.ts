// Which of hundreds of tiles are near the window. Only those are drawn in full. The others keep their place and their name, so the keyboard, a screen reader
// and the browser's own search find every one, and the page is as long as it is.
import { useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';

const MANY = 60; // fewer are all drawn in full

/** For a list of `keys`, each in an `<li>` as large as any other. `across`: it is one row that is scrolled by itself, and not a grid on the sheet. */
export function useNear(keys: string[], across = false) {
  const box = useRef<HTMLUListElement>(null), n = keys.length, many = n > MANY, [[from, to], see] = useState([0, 0]), [held, hold] = useState('');
  useLayoutEffect(() => {
    if (!many) return;
    const ul = box.current!, sheet = across ? ul : ul.closest('dialog')!, side = across ? 'left' : 'top', place = (e: Element) => e.getBoundingClientRect()[side];
    let beside = 1, size = 0; // how many stand side by side, and how much further on the next of them are
    const measure = () => { beside = across ? 1 : getComputedStyle(ul).gridTemplateColumns.split(' ').length; size = place(ul.children[beside]!) - place(ul.children[0]!); look(); };
    const look = () => {
      if (!(size > 0)) return; // the sheet is shut
      const gone = place(sheet) - place(ul.children[0]!), room = across ? sheet.clientWidth : sheet.clientHeight, a = Math.floor((gone - room) / size) * beside, b = Math.ceil((gone + 2 * room) / size) * beside; // and as much again before and after
      see((was) => (was[0] === a && was[1] === b ? was : [a, b]));
    };
    const now = () => flushSync(look), sizes = new ResizeObserver(() => flushSync(measure)); // before anything is painted
    measure(); sizes.observe(ul); sizes.observe(sheet); sheet.addEventListener('scroll', now, { passive: true });
    return () => { sizes.disconnect(); sheet.removeEventListener('scroll', now); };
  }, [many, n, across]);
  // The one that has the focus, or was pressed, stays as it is wherever it goes. What comes to one that is far goes on to what takes its place.
  const touch = (e: SyntheticEvent<HTMLUListElement>) => {
    const at = e.target as Element, i = many ? [...box.current!.children].indexOf(at.closest('li')!) : -1, far = at.closest('.far');
    if (i < 0) return;
    if (!far) return hold(keys[i]!);
    const press = e.nativeEvent as MouseEvent; if (press.ctrlKey || press.metaKey || press.shiftKey) return; // a tab of its own
    flushSync(() => hold(keys[i]!)); const now = box.current!.children[i]!.querySelector('a')!;
    if (e.type === 'click') { e.preventDefault(); now.click(); } else now.focus();
  };
  return { list: { ref: box, onFocus: touch, onClick: touch }, near: (i: number) => !many || (i >= from! && i < to!) || keys[i] === held };
}
