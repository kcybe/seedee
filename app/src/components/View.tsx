// What the shelf shows, and in which order: a button that says it, and a menu to choose from. The same on the shelf and on the collection page.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ORDERS, SHOWS, type Order, type Show, type View as Seen } from '~/lib/collection';
import { say, see, useCollection, useUser } from '~/lib/use';
import { Check, Down } from './icons';

const { last: _, ...KNOWN } = ORDERS; // to a server that can't say when a disc was last heard
const entries = <K extends string>(names: Record<K, string>) => Object.entries(names) as [K, string][];

export function View() {
  const own = useCollection(), user = useUser(), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null);
  const { show, order } = own.view, items = () => [...menu.current!.querySelectorAll<HTMLElement>('[role=menuitemradio]')];
  useLayoutEffect(() => {
    if (!open) return;
    menu.current!.toggleAttribute('data-end', menu.current!.getBoundingClientRect().right > innerWidth - 12); // it would leave the window on that side
    items().find((o) => o.ariaChecked === 'true')?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    // a touch beside it only shuts it, and doesn't also play the disc that is there
    const leave = (e: PointerEvent) => { if (box.current?.contains(e.target as Node)) return; setOpen(false); if ((e.target as Element).matches('#stage, .floor')) e.stopPropagation(); };
    addEventListener('pointerdown', leave, true);
    return () => removeEventListener('pointerdown', leave, true);
  }, [open]);
  if (!user || !own.discs.length) return null; // a guest has nothing to sort

  const shut = () => { setOpen(false); button.current?.focus({ preventScroll: true }); };
  const pick = (change: Partial<Seen>) => { shut(); setBusy(true); void see(own, change).catch((e: Error) => say(e.message)).finally(() => setBusy(false)); };
  // The keys that move the shelf and work the player have their own meaning in here.
  const keys = (e: KeyboardEvent) => {
    if (!open) { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); } return; }
    e.stopPropagation();
    const all = items(), at = all.indexOf(document.activeElement as HTMLElement), to = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[e.key];
    if (e.key === 'Escape') { e.preventDefault(); shut(); } else if (to !== undefined) { e.preventDefault(); all.at(to % all.length)!.focus(); }
  };
  const group = <K extends string>(title: string, names: Record<K, string>, now: K, choose: (k: K) => void, beside: (k: K) => string | number | false) => (
    <div role="group" aria-label={title}>
      <p aria-hidden="true">{title}</p>
      {entries(names).map(([k, text]) => <button key={k} type="button" role="menuitemradio" aria-checked={k === now} tabIndex={-1} onClick={() => choose(k)}><Check /><span>{text}</span><small>{beside(k)}</small></button>)}
    </div>
  );
  return (
    <div className="chooser" ref={box} onKeyDown={keys} onWheel={(e) => { if (open) e.stopPropagation(); }} onBlur={(e) => { if (e.relatedTarget && !box.current?.contains(e.relatedTarget)) setOpen(false); }}>
      <button ref={button} type="button" aria-haspopup="menu" aria-expanded={open} aria-busy={busy || undefined} aria-label={`${SHOWS[show]}, sorted by ${ORDERS[order].toLowerCase()}`} onClick={() => setOpen(!open)}>{SHOWS[show]}<Down /></button>
      {open && (
        <div className="menu" ref={menu} role="menu" aria-label="Show and sort" tabIndex={-1}>
          {group<Show>('Show', SHOWS, show, (show) => pick({ show }), (k) => (k === 'all' ? own.discs : own.favourites).length)}
          {group<Order>('Sort by', own.tells ? ORDERS : KNOWN as typeof ORDERS, order, (order) => pick({ order }), (k) => (k === 'played' || k === 'last') && order === k && !Object.keys(own[k]).length && 'Nothing yet')}
        </div>
      )}
    </div>
  );
}
