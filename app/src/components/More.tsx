// What the one menu of discs and songs is asked for with: a right click, a long press, Shift F10 or the Menu key, and the three dots. What is in it is in Menu.tsx. Nothing here belongs
// to a tile or a row but the note of what it shows: the page is listened to as a whole, as there can be hundreds of them.
import { createPortal } from 'react-dom';
import { covered } from '~/lib/home';
import { Live, useLive } from '~/lib/live';
import { cd } from '~/lib/player';
import type { Album, Disc, Track } from '~/lib/types';
import { Dots } from './icons';
import { asking, type Spot } from './Pop';
import './more.css';

/** A disc, or with `song` one song of it, whose number on it is `n`. `play`: how it is played from where it stands, if that isn't as from any page. `paged`: it is seen on a page, and has one. `shelf`: it stands on the shelf. */
export interface Thing { disc: Disc | Album; song?: Track; n?: number; play?(): unknown; paged?: boolean; shelf?: boolean }
export const asked = asking<Thing>();
export const nameOf = ({ disc, song }: Thing) => song?.title ?? disc.title;
/** A song the search found, which is a disc with the one that was looked for. */
export const found = (d: Disc): Thing => ({ disc: d, song: { title: d.pick!.title, ms: 0, yt: [d.pick!.id] }, paged: true });

const things = new WeakMap<Element, Thing>(), grounds = new WeakMap<Element, Find>();
type Find = (x: number, y: number, by: number) => Thing | null | undefined;
/** The `ref` of the row or the tile that shows this. */
export const menuOf = (thing: Thing) => (el: Element | null) => { if (el) things.set(el, thing); };
/** The same for what draws its discs itself: `find` says what is at that place in the window, for a finger give or take `by`. */
export function menuOn(el: Element, find: Find) { grounds.set(el, find); return () => { grounds.delete(el); }; }

const open = (what: Thing, at: HTMLElement, where: Spot | undefined, keys: boolean) => asked.set({ what, at, where, n: asked.now.n + 1, keys });
const pointed = new Live({ li: null as HTMLElement | null }); // the tile a mouse is on, or was on last
/** The three dots. */
export const More = ({ of }: { of: Thing }) => <button type="button" className="dots" aria-haspopup="menu" aria-label={`More for ${nameOf(of)}`} title="More" onClick={(e) => { const b = e.currentTarget; open(of, b, b, !e.detail); }}><Dots /></button>;
/** Those of the tiles, which are one button for all of them: it is put in the one that a mouse is on, as in each of hundreds it would only make the page slower. A finger holds the tile instead, and what has the keyboard has the menu itself. */
export function MoreOnTile() {
  const { li } = useLive(pointed);
  return li && createPortal(<button type="button" className="dots" tabIndex={-1} aria-hidden title="More" onClick={(e) => { const of = things.get(li), at = main(li); if (of && at) open(of, at, e.currentTarget, false); }}><Dots /></button>, li);
}

const HOLD = 500, STILL = 8, FINGER = 22; // how long a finger rests on it, how far it may stray meanwhile, and how much of the page it covers
const WRITTEN = 'input:not([type=range]), textarea, select, [contenteditable]';
interface Hit { thing: Thing; on: HTMLElement; ground: boolean }

// What is meant by something on the page. Text fields and links that lead out of Seedee keep the menu of the browser.
function meant(el: Element, x = 0, y = 0, by = 0): Hit | null {
  const a = el.closest<HTMLAnchorElement>('a[href]');
  if (el.closest(WRITTEN) || (a && (a.target === '_blank' || a.origin !== location.origin))) return null;
  for (let e: Element | null = el; e; e = e.parentElement) { const ground = grounds.has(e), thing = things.get(e) ?? grounds.get(e)?.(x, y, by); if (thing) return { thing, on: e as HTMLElement, ground }; }
  return null;
}
// What has the keyboard once the menu is gone: the tile, or what the row itself does. On the shelf nothing can have it but what is around it.
const main = (on: HTMLElement) => on.querySelector<HTMLElement>('.tile') ?? on.querySelector<HTMLElement>(':scope > button:not(.dot, .love)') ?? on.querySelector<HTMLElement>('a[href], button');
const browse = () => { const box = document.getElementById('browse'), now = document.activeElement as HTMLElement | null; return now && box?.contains(now) ? now : box; };

/** Listens to the whole page, until what it gives is called. */
export function listen() {
  const off = new AbortController(), on = <K extends keyof DocumentEventMap>(what: K, f: (e: DocumentEventMap[K]) => void, passive = false) => document.addEventListener(what, f, { capture: true, passive, signal: off.signal });
  let press: { x: number; y: number; el: Element; hit: Hit } | null = null, timer: ReturnType<typeof setTimeout>, scrolled = -Infinity, held = false, last = 0; // `held`: the finger that asked for it is still there, and lets go of nothing
  const cancel = () => { clearTimeout(timer); press = null; };
  const show = ({ thing, on, ground }: Hit, where: Spot) => {
    if (ground) on.dispatchEvent(new PointerEvent('pointercancel', { pointerId: last, bubbles: true })); // or the disc would go in when it is let go of
    const at = ground ? browse() : main(on); if (at) open(thing, at, where, false);
  };
  const fire = () => {
    const p = press; cancel(); if (!p?.el.isConnected) return;
    const hit = p.hit.ground ? meant(p.el, p.x, p.y, FINGER) : p.hit; if (hit?.thing.disc !== p.hit.thing.disc) return; // the shelf has moved on under it
    held = true; show(hit, { x: p.x, y: p.y, by: FINGER });
  };
  on('pointerdown', (e) => {
    cancel(); held = false; last = e.pointerId;
    if (e.pointerType === 'mouse' || !e.isPrimary || e.timeStamp - scrolled < 100) return; // a finger that stops a list wants nothing else yet
    const el = e.target as Element, hit = meant(el, e.clientX, e.clientY, FINGER); if (!hit) return;
    press = { x: e.clientX, y: e.clientY, el, hit }; timer = setTimeout(fire, HOLD);
  }, true);
  on('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const li = (e.target as Element).closest<HTMLElement>('.grid:not(.aside) li'); if (li && things.has(li)) pointed.set({ li }); }, true);
  on('pointermove', (e) => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > STILL) cancel(); }, true);
  on('pointerup', () => { cancel(); if (held) setTimeout(() => { held = false; }, 400); }, true);
  on('pointercancel', (e) => { if (e.isTrusted) cancel(); }, true);
  on('scroll', (e) => { scrolled = e.timeStamp; cancel(); }, true);
  on('click', (e) => { if (held) { held = false; e.preventDefault(); e.stopPropagation(); } });
  on('dragstart', (e) => { if (press || held) e.preventDefault(); }); // a link that is held comes along with the finger
  on('contextmenu', (e) => {
    let el = e.target as Element; const pop = el.closest<HTMLDialogElement>('dialog.pop'), finger = !!press || held || (e as Partial<PointerEvent>).pointerType === 'touch';
    if (pop && (el !== pop || finger)) { if (!el.closest(WRITTEN)) e.preventDefault(); return; }
    if (e.shiftKey) return; // for whoever wants the one of the browser
    if (pop) { e.preventDefault(); pop.close(); el = document.elementFromPoint(e.clientX, e.clientY) ?? el; } // beside a menu: that one goes, and what is there now has its own
    const hit = meant(el, e.clientX, e.clientY); if (!hit) return;
    e.preventDefault();
    if (!finger) show(hit, { x: e.clientX, y: e.clientY, by: 0 }); else if (press) fire(); // some browsers know a long press before the time is up
  });
  on('keydown', (e) => {
    held = false; if (!(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) || e.ctrlKey || e.altKey || e.metaKey) return;
    const el = document.activeElement as HTMLElement | null; if (!el) return;
    if (el.closest('dialog.pop')) { if (!el.closest(WRITTEN)) e.preventDefault(); return; }
    const hit = meant(el), at = hit ? (el === hit.on ? main(hit.on) : el) : browse();
    // Nothing that has the keyboard is a disc on the shelf. There it is the one in front.
    const thing = hit?.thing ?? (document.body.dataset.view === 'browse' && cd.now.front && !covered() && !el.closest(WRITTEN) && (el === document.body || el.matches('#page') || el.closest('#browse')) ? { disc: cd.now.front, shelf: true } : null);
    if (!thing || !at) return;
    e.preventDefault(); if (!e.repeat) open(thing, at, hit ? undefined : document.querySelector<HTMLElement>('#b-disc .dots') ?? undefined, true);
  });
  return () => { cancel(); off.abort(); };
}
