// Takes a row of a list to another place in it: with a mouse by all of it that isn't a button, with a finger by its grip, as anywhere else a finger scrolls.
// Until it is let go the rows are only drawn elsewhere. Then `drop` hears which row went how far. Escape puts it back.
const START = 4, EDGE = 40; // how far it goes before it is a drag, and how near the edge of what scrolls the list goes along

/** Gives what ends it, with a row that is still in the hand put back. */
export function sortable(list: HTMLElement, scroller: HTMLElement, drop: (from: number, by: number) => void) {
  let end = (_dropped = false) => {};
  const down = (e: PointerEvent) => {
    const at = e.target as Element, row = at.closest<HTMLElement>('li');
    if (!row || e.button || !e.isPrimary || at.closest('button') || (e.pointerType === 'touch' && !at.closest('.grip'))) return;
    end();
    const rows = [...list.children] as HTMLElement[], from = rows.indexOf(row), boxes = rows.map((r) => ({ top: r.offsetTop, high: r.offsetHeight })), own = boxes[from], last = boxes.at(-1)!;
    const least = boxes[0].top - own.top, most = last.top + last.high - own.top - own.high, began = e.clientY + scroller.scrollTop, hears = new AbortController(), { signal } = hears;
    let y = e.clientY, by = 0, to = from, frame = 0;
    const draw = () => {
      const { top, bottom } = scroller.getBoundingClientRect(), roll = Math.min(0, y - top - EDGE) + Math.max(0, y - bottom + EDGE);
      if (roll && (roll < 0 ? by > least : by < most)) scroller.scrollTop += roll / 4;
      by = Math.max(least, Math.min(most, y + scroller.scrollTop - began));
      // it changes places with a row once it covers half of that
      to = from; while (to > 0 && own.top + by < boxes[to - 1].top + boxes[to - 1].high / 2) to--; while (to < rows.length - 1 && own.top + own.high + by > boxes[to + 1].top + boxes[to + 1].high / 2) to++;
      rows.forEach((r, n) => { r.style.translate = `0 ${n === from ? by : n < from && n >= to ? own.high : n > from && n <= to ? -own.high : 0}px`; });
    };
    const goOn = () => { frame = requestAnimationFrame(goOn); draw(); };
    end = (dropped = false) => {
      hears.abort(); end = () => {};
      if (!frame) return;
      cancelAnimationFrame(frame); delete list.dataset.moving; delete row.dataset.held; rows.forEach((r) => { r.style.translate = ''; });
      if (dropped && to !== from) drop(from, to - from);
      // the rest of the way it goes by itself
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) requestAnimationFrame(() => row.animate([{ translate: `0 ${own.top + by - row.offsetTop}px` }, { translate: '0 0' }], { duration: 160, easing: 'ease-out' }));
    };
    const mine = (f: (e: PointerEvent) => void) => (now: PointerEvent) => { if (now.pointerId === e.pointerId) f(now); };
    addEventListener('pointermove', mine((now) => {
      if (now.pointerType === 'mouse' && !now.buttons) return end(); // it was let go where nobody told us: over a menu, or outside the window
      y = now.clientY;
      if (!frame && Math.abs(y - e.clientY) >= START) { row.setPointerCapture(e.pointerId); /* also out of the window */ list.dataset.moving = row.dataset.held = ''; goOn(); }
    }), { signal });
    addEventListener('pointerup', mine((now) => { y = now.clientY; if (frame) draw(); end(true); }), { signal });
    addEventListener('pointercancel', mine(() => end()), { signal });
    addEventListener('keydown', (key) => { if (key.key === 'Escape' && frame) { key.preventDefault(); key.stopImmediatePropagation(); end(); } }, { capture: true, signal });
  };
  list.addEventListener('pointerdown', down);
  return () => { end(); list.removeEventListener('pointerdown', down); };
}
