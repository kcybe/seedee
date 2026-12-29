// Choosing a piece for a room, and one that is in it already. At rest that is a row below the room, and all of it a grid that scrolls down: beside the room where there is
// space for both, and on a phone a sheet over its lower part. What is then done with a piece is up to whoever shows this (Hand); it knows nothing of the room but what is in it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type KeyboardEvent, type PointerEvent as Pointer, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { CHOICE, STYLES, byKind, find, goesWith, pieces, styleOf } from '~/lounge/find.js';
import { KINDS } from '~/lounge/pieces.js';
import { hue, isColour } from '~/lounge/tints.js';
import { idOf as id } from '~/lounge/windows.js';
import { Down, Glass, Plus } from './icons';
import { Shut } from './Shut';
import './pieces.css';

export type Cell = [number, number];
/** A thing in the room, as lounge/places.js has it. The records on the wall are one too, without an `is`, and so are windows: their `size` is how wide and tall they are, and without a `tint` they are like the skirting. */
export type Thing = { is: string; at: Cell; deg?: number; side?: string; tint: string; size?: string | Cell; disc?: string | null; cell?: Cell; low?: boolean };
export type Tints = Record<string, [string, string]>;
export interface Def { name: string; also?: string[]; kind: string; part?: string; style?: string; tints: Tints; size: [number, number]; high?: number; any?: boolean; floor?: boolean; wall?: boolean; lies?: boolean; hangs?: number; tops?: boolean; top?: number; holds?: boolean; fixed?: boolean; lamp?: object; round?: boolean; /** Which window it is. */ glass?: string }
type Group<T> = { kind?: string; name: string; list: T[] };
/** What is done with a piece. */
export interface Hand {
  /** `tint`: in this colour, or any of its own as #rrggbb. `like`: another one of this window, as large and of the same colour, also if that is the one of the skirting. */
  add(is: string, tint?: string, like?: Thing): void;
  /** A pointer went down on it. Out of the row it is pulled upwards, out of the grid sideways, or anywhere once it was held a moment. True of `pulled` if that was no press then. */
  pull(e: Pointer<HTMLButtonElement>, is: string, from: 'row' | 'grid', tint?: string): void; pulled(): boolean;
  /** Chooses a thing that is in the room, and turns the eye to it. */
  go(t: Thing): void;
  /** Leads to the walls and the floor. */
  walls(): void;
}

/** All there is to choose from, by the name it has there; a window has another one in the room. */
export const defs = CHOICE as unknown as Record<string, Def>, idOf = id as (t: Thing) => string, defOf = (t: Thing) => defs[idOf(t)];
// Drawn on the workbench. Each is fetched when it comes into sight, so none may end up in the code.
const SMALL = Object.fromEntries(Object.entries(import.meta.glob<string>('../lounge/small/*.webp', { eager: true, query: '?url&no-inline', import: 'default' })).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v]));
export const smallOf = (is: string): string | undefined => SMALL[is];
export const Small = ({ of }: { of: string }) => (SMALL[of] ? <img src={SMALL[of]} alt="" loading="lazy" decoding="async" draggable={false} /> : <i />);
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), low = (s: string) => s[0].toLowerCase() + s.slice(1);
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const phone = matchMedia('(max-width: 700px)'), usePhone = () => useSyncExternalStore((f) => { phone.addEventListener('change', f); return () => phone.removeEventListener('change', f); }, () => phone.matches); // as in decorate.css
/** A phone held sideways: what lies below the room would cover most of it. */
export const flat = matchMedia('(max-height: 500px) and (min-width: 701px)');

// ---------- what was used lately ----------
const USED = 'seedee.used', LATELY = 8;
const used = (): string[] => { try { const all: unknown = JSON.parse(localStorage.getItem(USED) ?? '[]'); return Array.isArray(all) ? [...new Set(all)].filter((is) => typeof is === 'string' && Object.hasOwn(defs, is) && !defs[is].fixed).slice(0, LATELY) : []; } catch { return []; } };
/** A piece has come into the room. */
export function use(is: string) { try { localStorage.setItem(USED, JSON.stringify([is, ...used().filter((o) => o !== is)].slice(0, LATELY))); } catch { /* then it isn't kept */ } }

// ---------- buttons that are one stop for the keyboard ----------
const buttons = (box: HTMLElement) => [...box.querySelectorAll<HTMLButtonElement>('button')], isOn = (b: HTMLElement) => b.ariaPressed === 'true' || b.ariaCurrent === 'true';
function stop(box: HTMLElement, to?: Element | null) { const all = buttons(box), on = all.includes(to as HTMLButtonElement) ? to : all.find(isOn) ?? all.find((b) => b.getAttribute('tabindex') === '0') ?? all[0]; for (const b of all) b.tabIndex = b === on ? 0 : -1; }
function step(box: HTMLElement, b: HTMLButtonElement | undefined) { if (!b) return; stop(box, b); b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); }
const along = (strip: Element, to: HTMLElement) => strip.scrollBy({ left: to.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - to.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
const useStop = (box: { current: HTMLElement | null }) => useLayoutEffect(() => stop(box.current!, box.current!.contains(document.activeElement) ? document.activeElement : null));

/** A row that slides, of buttons; the arrows go along it. */
export function Strip({ label, className = '', children, ...props }: { label: string; className?: string; children: ReactNode } & ComponentProps<'div'>) {
  const box = useRef<HTMLDivElement>(null); useStop(box);
  useLayoutEffect(() => { const el = box.current!, on = buttons(el).find(isOn)?.getBoundingClientRect(), r = el.getBoundingClientRect(); if (on && on.right > r.right) el.scrollLeft += on.left - r.left - (r.width - on.width) / 2; }, []); // what is chosen is in sight
  useEffect(() => { // a wheel only goes up and down
    const el = box.current!, roll = (e: WheelEvent) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) { e.preventDefault(); el.scrollLeft += e.deltaY; } }; el.addEventListener('wheel', roll, { passive: false }); return () => el.removeEventListener('wheel', roll);
  }, []);
  const keys = (e: KeyboardEvent) => {
    const all = buttons(box.current!), at = all.indexOf(e.target as HTMLButtonElement), to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[e.key]; if (at < 0 || to === undefined) return;
    e.preventDefault(); step(box.current!, all[clamp(to, 0, all.length - 1)]);
  };
  return <div {...props} ref={box} className={`deco-strip ${className}`} role="group" aria-label={label} onKeyDown={keys} onFocus={(e) => stop(box.current!, e.target)}>{children}</div>;
}

// ---------- a piece ----------
const Colour = ({ is, tint }: { is: string; tint: string }) => <b style={{ background: hue(defs[is].tints, tint) as string }} aria-hidden="true" />, inColour = (is: string, tint: string) => { const d = defs[is], own = d.glass ? Object.values(d.tints).find(([, c]) => c === tint) : d.tints[tint]; return own ? low(own[0]) : tint ?? 'like the skirting'; };
// The picture has only the first of its colours, so if it was found by another one, that is shown beside it.
const Piece = ({ is, from, hand, tint }: { is: string; from: 'row' | 'grid'; hand: Hand; tint?: string }) => (
  <button type="button" className="deco-tile" title={defs[is].name} aria-label={tint && `${defs[is].name}, ${inColour(is, tint)}`} onPointerDown={(e) => hand.pull(e, is, from, tint)} onClick={() => { if (!hand.pulled()) hand.add(is, tint); }}><Small of={is} /><span>{defs[is].name}</span>{tint && <Colour is={is} tint={tint} />}</button>
);
// A thing that is in the room, in its own colour, and another one like it. `no`: which it is of several that are the same.
function Here({ t, on, no, hand, plain }: { t: Thing; on: boolean; no: string; hand: Hand; plain(is: string): string }) {
  const is = idOf(t), d = defs[is], colour = inColour(is, t.tint), looks = t.tint ?? (d.glass && plain(d.glass));
  return (
    <div className="deco-here">
      <button type="button" className="deco-tile" title={d.name} aria-label={`${d.name}, ${colour}${no}`} aria-pressed={on} onClick={() => hand.go(t)}><Small of={is} /><span>{d.name}</span>{looks && <Colour is={is} tint={looks} />}</button>
      {!d.fixed && <button type="button" className="deco-more" aria-label={`Another ${low(d.name)}, ${colour}${no}`} title="Another one" onClick={() => hand.add(is, t.tint, d.glass ? t : undefined)}><Plus /></button>}
    </div>
  );
}

/** A few pieces of the same taste as the one that is chosen, which aren't in the room yet. */
export function Goes({ is, have, hand, near }: { is: string; have: Set<string>; hand: Hand; near: boolean }) {
  const some = goesWith(is, have).filter((o) => !near || defs[o].tops); if (!some.length) return null;
  return <div className="deco-goes"><span aria-hidden="true">Goes with this</span><Strip label="Goes with this">{some.map((o) => <button key={o} type="button" aria-label={defs[o].name} title={defs[o].name} onPointerDown={(e) => hand.pull(e, o, 'row')} onClick={() => { if (!hand.pulled()) hand.add(o); }}><Small of={o} /></button>)}</Strip></div>;
}

// ---------- the row and the grid ----------
interface Props {
  /** What is chosen from: all there is, what is in the room, or nothing just now. */
  show: 'pieces' | 'here' | null;
  /** What is said of the thing that is chosen, in the place of the kinds. */
  about: ReactNode;
  /** There is something else to choose from in the place of the row. */
  aside: boolean;
  things: Thing[]; chosen: Thing | null; hand: Hand;
  /** The colour of a window that nobody has painted. */
  plain(is: string): string;
  /** Only what can stand on the sideboard. */
  near?: boolean;
  /** Whether the grid is open, and where it is laid. */
  open: boolean; setOpen(open: boolean): void; over: { current: HTMLElement | null };
}
export function Pieces({ show, about, aside, things, plain, chosen, hand, near = false, open, setOpen, over }: Props) {
  const [kind, setKind] = useState(''), [style, setStyle] = useState(''), [words, setWords] = useState(''), small = usePhone(), row = useRef<HTMLDivElement>(null), here = show === 'here';
  const { none, groups, tints, there, walls } = useMemo(() => { const all = find(words, style) as Found; if (!near || all.none) return all; const groups = all.groups.map((g) => ({ ...g, list: g.list.filter((is) => defs[is].tops) })).filter((g) => g.list.length).sort((a, b) => +(b.kind === 'toy') - +(a.kind === 'toy')); return { ...all, groups, none: groups.length ? undefined : 'That’s too large for the sideboard.' }; }, [words, style, near]), typed = !!words.trim(), styles = useMemo(() => [...new Set((pieces() as string[]).map((is) => styleOf(defs[is]) as string))].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)), []);
  const mine = useMemo(() => byKind(things, defOf) as Group<Thing>[], [things, things.length, show, open, chosen]);
  const kinds = useMemo(() => [...new Set(groups.map((g) => g.kind).filter((k) => k !== undefined))], [groups]), only = kind && kinds.includes(kind) ? kind : '';
  useEffect(() => { row.current?.querySelector('.deco-tiles')?.scrollTo(0, 0); }, [kind, style, words, here]);
  useEffect(() => { const strip = row.current?.querySelector('.deco-tiles'), on = here && chosen && strip?.querySelector<HTMLElement>('.deco-tile[aria-pressed=true]'); if (on) along(strip!, on); }, [chosen, here]);
  const no = (t: Thing) => { const same = things.filter((o) => idOf(o) === idOf(t) && o.tint === t.tint); return same.length > 1 ? `, ${same.indexOf(t) + 1} of ${same.length}` : ''; }, thing = there && things.find((t) => t.is === there);
  const note = none && <p>{none} {thing ? <button type="button" onClick={() => hand.go(thing)}>Show it</button> : walls && <button type="button" onClick={hand.walls}>Go there</button>}</p>;
  // On a phone what was looked for is over with the sheet, as the row doesn't say what it is.
  useEffect(() => { if (!open && small) { setWords(''); setStyle(''); } }, [open, small]);
  const late = useLate(open, small && !calm() ? 260 : 0), byWords = useRef(false), unfold = (words: boolean) => { byWords.current = words; flushSync(() => setOpen(true)); }; // at once, or a phone wouldn't bring its keyboard

  const search = (into: () => HTMLElement | null) => (
    <label className="find"><Glass /><input type="search" placeholder="Find a piece" aria-label="Find a piece" autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="search" maxLength={60} value={words} onChange={(e) => { setWords(e.target.value); setKind(''); }} onKeyDown={(e) => {
      if (e.key === 'Escape' && words) { e.preventDefault(); e.stopPropagation(); setWords(''); } else if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); into()?.querySelector<HTMLElement>('.deco-tile[tabindex="0"], .deco-tile')?.focus(); }
    }} /></label>
  ), taste = styles.length > 1 && <span className="deco-style"><select aria-label="Style" value={style} onChange={(e) => setStyle(e.target.value)}><option value="">Any style</option>{styles.map((s) => <option key={s}>{s}</option>)}</select><Down /></span>;
  const all = <button type="button" className="deco-all" onClick={() => unfold(false)}>See all</button>, rest = show && !(open && !small);

  return <>
    <p className="sr" role="status">{typed && !here ? none ?? `${groups.reduce((n, g) => n + g.list.length, 0)} found` : ''}</p>
    {about ? <div className="deco-about">{about}{rest && <div className="deco-more-of-it">{!here && !aside && !small && search(() => row.current)}{all}</div>}</div> : rest && (here
      ? <div className="deco-find"><p>{things.length === 1 ? 'One thing' : `${things.length} things`} in this room</p>{all}</div>
      : <div className="deco-find">
        <Strip label="Kind" className="deco-chips">{[['', 'All'], ...kinds.map((k) => [k, KINDS[k as keyof typeof KINDS]])].map(([k, text]) => <button key={k} type="button" aria-pressed={k === only && !typed} onClick={() => { setWords(''); setKind(k); }}>{text}</button>)}</Strip>
        {small ? <button type="button" className="find" onClick={() => unfold(true)}><Glass />Find a piece</button> : <>{taste}{search(() => row.current)}</>}{all}
      </div>)}
    {rest && !aside && <div ref={row}><Strip label={here ? 'In this room' : 'Pieces to add'} className="deco-tiles">
      {here ? mine.flatMap((g) => g.list).map((t) => <Here key={keyOf(t)} t={t} no={no(t)} on={t === chosen} hand={hand} plain={plain} />) : <>
        {note}{groups.filter((g) => typed || !only || g.kind === only).flatMap((g) => g.list).map((is) => <Piece key={is} is={is} tint={tints[is]} from="row" hand={hand} />)}
      </>}
    </Strip></div>}
    {late && show && over.current && createPortal(<Grid key={show} going={!open} small={small} label={here ? 'In this room' : 'All pieces'} words={typed ? words : ''} note={here ? undefined : note} byWords={byWords.current} from={only} shut={() => setOpen(false)}
      groups={here ? mine : groups} lately={!here && !typed && !style} item={(x) => (typeof x === 'string' ? <Piece key={x} is={x} tint={tints[x]} from="grid" hand={hand} /> : <Here key={keyOf(x)} t={x} no={no(x)} on={x === chosen} hand={hand} plain={plain} />)}
      head={here ? <h2>In this room</h2> : (into) => <>{search(into)}{taste}</>} />, over.current)}
  </>;
}
interface Found { none?: string; there?: string; walls?: boolean; tints: Record<string, string>; groups: Group<string>[] }
const ORDER = [...Object.values(STYLES).map(([name]) => name), 'Basics'].reverse();
const numbers = new WeakMap<Thing, number>(); let count = 0; const keyOf = (t: Thing) => { if (!numbers.has(t)) numbers.set(t, count++); return numbers.get(t)!; }; // two of the same are still two
// Still there for so long after it isn't, to get away in.
function useLate(on: boolean, ms: number) { const [late, setLate] = useState(on); useEffect(() => { if (on || !ms) { setLate(on); return; } const t = setTimeout(() => setLate(false), ms); return () => clearTimeout(t); }, [on, ms]); return on || late; }

interface GridProps {
  going: boolean; small: boolean; label: string; words: string; note?: ReactNode; byWords: boolean; from: string; lately: boolean; groups: (Group<string> | Group<Thing>)[];
  item(x: string | Thing): ReactNode; head: ReactNode | ((into: () => HTMLElement | null) => ReactNode); shut(): void;
}
/** All of it at once, under headings that stay in sight. The names of them over it lead to each, and it is one stop for the keyboard: arrows go all four ways, and Page Up and Page Down from heading to heading. */
function Grid({ going, small, label, words, note, byWords, from, lately, groups, item, head, shut }: GridProps) {
  const box = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), [now, setNow] = useState(''), led = useRef(''), [tall, setTall] = useState(false), [before] = useState(used); // what is used while this is open doesn't move what is there
  const rows = lately && before.length ? [{ name: 'Used lately', list: before }, ...groups] : groups, jumps = !words && rows.length > 1;
  useStop(list);
  // Which heading one is at. The last ones may never get to the top, so whoever was led to one stays there until they scroll by themselves.
  const heads = () => [...list.current!.querySelectorAll<HTMLElement>('section')], see = () => { const top = list.current!.scrollTop + 48; setNow(led.current || (heads().findLast((s) => s.offsetTop <= top) ?? heads()[0])?.dataset.name || ''); };
  const jump = (name: string, keys: boolean) => {
    const s = heads().find((s) => s.dataset.name === name); if (!s) return; led.current = name; setNow(name); list.current!.scrollTo({ top: s.offsetTop, behavior: calm() || keys ? 'auto' : 'smooth' }); if (keys) { const b = s.querySelector('button'); stop(list.current!, b); b?.focus({ preventScroll: true }); }
  };
  useLayoutEffect(() => { const el = box.current!; (byWords || !small && !flat.matches ? el.querySelector<HTMLElement>('input') ?? el : el).focus({ preventScroll: true }); if (from) { const s = heads().find((s) => s.dataset.kind === from); if (s) { led.current = s.dataset.name!; list.current!.scrollTop = s.offsetTop; } } see(); }, []);
  const was = useRef(words); useLayoutEffect(() => { if (was.current === words) return; was.current = words; led.current = ''; list.current!.scrollTop = 0; see(); }, [words]);
  useEffect(() => { const strip = box.current!.querySelector('.deco-chips'), on = strip?.querySelector<HTMLElement>('[aria-current]'); if (on) along(strip!, on); }, [now]);
  // Once something is looked for a sheet is as high as it can be, and stays so: a press on a piece takes the field its focus, and what is pressed mustn't move away then.
  // What a phone's keyboard covers can still be scrolled to.
  useEffect(() => { const v = visualViewport, look = () => box.current?.style.setProperty('--covered', `${v ? Math.max(0, Math.round(innerHeight - v.height * v.scale)) : 0}px`); look(); v?.addEventListener('resize', look); return () => v?.removeEventListener('resize', look); }, []);
  const keys = (e: KeyboardEvent) => {
    const el = list.current!, all = buttons(el), b = e.target as HTMLButtonElement, at = all.indexOf(b); if (at < 0) return; let to: HTMLButtonElement | undefined; led.current = '';
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') to = all[clamp(at + (e.key === 'ArrowRight' ? 1 : -1), 0, all.length - 1)]; else if (e.key === 'Home') to = all[0]; else if (e.key === 'End') to = all.at(-1);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { // the nearest in the next row, also under another heading
      const down = e.key === 'ArrowDown', r = b.getBoundingClientRect(), x = r.left + r.width / 2, those = all.filter((o) => o.className === b.className).map((o) => ({ o, r: o.getBoundingClientRect() })).filter((o) => (down ? o.r.top > r.top + 4 : o.r.top < r.top - 4)), top = those.length ? (down ? Math.min : Math.max)(...those.map((o) => o.r.top)) : 0;
      to = those.filter((o) => Math.abs(o.r.top - top) < 4).sort((a, b) => Math.abs(a.r.left + a.r.width / 2 - x) - Math.abs(b.r.left + b.r.width / 2 - x))[0]?.o;
    } else if (e.key === 'PageDown' || e.key === 'PageUp') { const s = heads(), i = s.indexOf(b.closest('section')!); to = s[clamp(e.key === 'PageDown' ? i + 1 : s[i].querySelector('button') === b ? i - 1 : i, 0, s.length - 1)].querySelector('button') ?? undefined; if (to) { e.preventDefault(); list.current!.scrollTop = to.closest('section')!.offsetTop; stop(el, to); to.focus({ preventScroll: true }); return; } } else return;
    e.preventDefault(); step(el, to);
  };
  // A sheet is drawn down by its head, or by what is in it once that can't go any further up.
  useEffect(() => {
    const el = box.current!; if (!small) return; let from: { x: number; y: number; at: number } | null = null, down = 0, on = false;
    const start = (e: TouchEvent) => { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp } : null; on = false; down = 0; };
    const move = (e: TouchEvent) => {
      if (!from) return; const t = e.touches[0], dy = t.clientY - from.y; if (!on) { const y = Math.abs(dy); if (Math.max(y, Math.abs(t.clientX - from.x)) < 6) return; if (e.defaultPrevented || dy < 0 || y < Math.abs(t.clientX - from.x) || (list.current!.contains(e.target as Node) && list.current!.scrollTop > 0)) { from = null; return; } on = true; }
      if (e.cancelable) e.preventDefault(); down = Math.max(0, dy); el.style.transition = 'none'; el.style.translate = `0 ${down}px`;
    };
    const end = (e: TouchEvent) => { if (!on || !from) return; const quick = down / Math.max(1, e.timeStamp - from.at) > 0.5; from = null; on = false; el.style.transition = ''; if (e.type === 'touchend' && (down > 110 || (quick && down > 24))) { el.style.translate = ''; shut(); } else el.style.translate = ''; };
    el.addEventListener('touchstart', start, { passive: true }); el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  }, [small]);

  const into = () => list.current, free = () => { led.current = ''; };
  return <>
    {small && !going && <div className="deco-behind" onClick={shut} />}
    <div className="deco-grid" ref={box} role="group" aria-label={label} tabIndex={-1} data-tall={tall || undefined} onFocus={(e) => { if (e.target instanceof HTMLInputElement) setTall(true); }} data-going={going || undefined} inert={going}>
      <div className="deco-grid-head">{small && <i aria-hidden="true" />}<div>{typeof head === 'function' ? head(into) : head}<Shut shut={shut} /></div>
        {jumps && <Strip label="Kinds" className="deco-chips">{rows.map((g) => <button key={g.name} type="button" aria-current={g.name === now || undefined} onClick={(e) => jump(g.name, e.detail === 0)}>{g.name}</button>)}</Strip>}
      </div>
      <div className="deco-all-of-it" ref={list} onScroll={see} onWheel={free} onTouchStart={free} onKeyDown={keys} onFocus={(e) => stop(list.current!, e.target)}>
        {note}
        {rows.map((g) => <section key={g.name} data-name={g.name} data-kind={g.kind}>{!(note && rows.length === 1) && <h2 aria-label={`${g.name}, ${g.list.length}`}>{g.name} <small>{g.list.length}</small></h2>}<div>{g.list.map(item)}</div></section>)}
      </div>
    </div>
  </>;
}
