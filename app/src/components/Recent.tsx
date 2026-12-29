// What an empty search shows above the store: the last ones that led somewhere. And going through what a search found with the keys.
import { Link, type AnyRouter } from '@tanstack/react-router';
import { useRef, type KeyboardEvent } from 'react';
import { Live, useLive } from '~/lib/live';
import { forgetAll, forgetOne, recent, remember } from '~/lib/recent';
import { signedIn } from '~/lib/server';
import { Cross } from './icons';
import './recent.css';

/** `empty`: the field has the focus, or had it, and nothing is in it. `enter`: what somebody pressed Enter for, and the first of what is found for that opens (routes/search.tsx). */
export const seeking = new Live({ empty: false, enter: '' });
/** What was searched for led somewhere. Not for who was signed out in another tab. */
export function led(router: AnyRouter) { const { pathname, search } = router.state.location; if (pathname === '/search' && signedIn()) remember(String((search as { q?: string }).q ?? '')); }
const field = () => document.getElementById('find') as HTMLInputElement;

export function Recent() {
  const { all } = useLive(recent), list = useRef<HTMLUListElement>(null);
  if (!all.length) return null;
  const take = (q: string, n: number) => { forgetOne(q); requestAnimationFrame(() => { const left = list.current?.querySelectorAll<HTMLElement>('button'); (left?.[Math.min(n, left.length - 1)] ?? field()).focus(); }); };
  return (
    <section className="recent" aria-labelledby="recent">
      <header><h2 id="recent">Last searched</h2><button type="button" className="text-btn" onClick={() => { forgetAll(); field().focus(); }}>Clear all</button></header>
      <ul ref={list}>{all.map((q, n) => <li key={q}><Link to="/search" search={{ q }} state={{ find: true }} replace><bdi>{q}</bdi></Link><button type="button" aria-label={`Forget ${q}`} title="Forget this one" onClick={() => take(q, n)}><Cross /></button></li>)}</ul>
    </section>
  );
}

const FOUND = '#page :is(.tile, a.face, .songs li > a, .persons a)', LAST = '#page .recent li > a';
/** The first of what can be gone through, from the field. */
export const firstFound = () => document.querySelector<HTMLElement>(`${LAST}, ${FOUND}`);
/** ↓ and ↑ go through all that was found, in the order it is read in, and ← and → along the row. Of hundreds not all are there (lib/near.ts), but the first and the last always are, and what stands
 * beside the one that has the focus. */
export function walk(e: KeyboardEvent<HTMLElement>) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.defaultPrevented || !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  const on = e.target as HTMLElement; if (on.closest('input, textarea, select, dialog:not(#store)')) return;
  const all = [...document.querySelectorAll<HTMLElement>(on.closest('.recent') ? LAST : FOUND)], row = on.closest('li'), i = all.findIndex((o) => o === on || (row && o.closest('li') === row)), across = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  let to: HTMLElement | undefined;
  if (across) { if (all[i] !== on) return; to = all[i + across]; if (!to) return; const a = on.getBoundingClientRect(), b = to.getBoundingClientRect(); if (Math.abs(a.top - b.top) > 4 || Math.sign(b.left - a.left) !== across) return void e.preventDefault(); }
  else if (e.key === 'Home') to = all[0]; else if (e.key === 'End') to = all.at(-1);
  else if (i < 0) { if (on.id !== 'page' || e.key === 'ArrowUp') return; to = all[0]; } // from a button above them the page is scrolled, as anywhere
  else if (i === 0 && e.key === 'ArrowUp') to = field(); else to = all[i + (e.key === 'ArrowDown' ? 1 : -1)];
  if (!to && i < 0) return;
  e.preventDefault(); to?.focus({ focusVisible: true }); // or WebKit doesn't show it after a click
}
