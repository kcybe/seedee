// What comes next (lib/line.ts): the button beside a song or a disc that puts it in line, and the list beside the player:
// what waits there, to be put in order and thinned out, the songs still to come on the disc, and those that were heard.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { idOf } from '~/lib/collection';
import { canPlay } from '~/lib/keeping';
import { kept, songHere } from '~/lib/kept.ts';
import { keyOf } from '~/lib/keys';
import { inLine, move, putBack, takeOut, useHeard, useLine, waiting, type Waiting } from '~/lib/line';
import { useLive } from '~/lib/live';
import { cd, tell } from '~/lib/player';
import { link } from '~/lib/server';
import { sortable } from '~/lib/sortable';
import type { Disc } from '~/lib/types';
import { say, toast, useDiscs } from '~/lib/use';
import { Cross, Down, Grip, Queue, Up } from './icons';
import { menuOf, type Thing } from './More';
import { asking, Pop, useOpener } from './Pop';
import './line.css';

/** A disc, or one song of it. `name` is what is said of it. */
export interface Asked { disc: Disc; song?: { at: number } | { id: string; title: string }; name: string }
const asked = asking<Asked>();

export function QueueButton(what: Asked) {
  const opener = useOpener(asked, 'menu', what);
  useEffect(() => { const at = opener.ref.current; return () => { if (asked.now.at === at) asked.set({ what: null, at: null }); }; }, [idOf(what.disc), what.name]); // another disc has gone in, and the row is another song's by now
  // Its name starts with neither “Play” nor “Next”, which the buttons beside it and on the player go by.
  // Beside a song it waits to be pointed at, as the other buttons of a row do; a disc's own stands with its heart
  return <button type="button" className={what.song ? 'dot add queue' : 'dot queue'} aria-label={`Put ${what.name} in line`} title="Play next or later" {...opener}><Queue /></button>;
}

// One for the whole app, at whichever button was pressed.
export function Queuer() {
  const { what, n } = useLive(asked), { queue } = useDiscs();
  if (!what) return null;
  const { disc, song, name } = what, put = (next: boolean) => { queue(disc, song, next).catch((e: Error) => say(e.message)); };
  return (
    <Pop key={n} asked={asked} menu aria-label={`Put ${name} in line`}>
      {(shut) => <>
        <button type="button" role="menuitem" tabIndex={-1} onClick={() => { shut(); put(true); }}>Play next</button>
        <button type="button" role="menuitem" tabIndex={-1} onClick={() => { shut(); put(false); }}>Play later</button>
      </>}
    </Pop>
  );
}

const named = (w: Waiting) => w.song?.title ?? w.album.title;
const OVER = 10; // what is above the first row at the top of the list (line.css)
const MORE = 30; // songs of a disc at a time: loved songs and a radio have hundreds
interface Row { key: string; n?: number; title: string; by?: string; away: boolean; of: Thing; go(): void }

// Songs that are there to be pressed. The second press of a double click lands on whatever has moved up to there, so it doesn't count.
const Rows = ({ all, by }: { all: Row[]; by: string }) => (
  <ol aria-labelledby={by}>
    {all.map((r) => <li key={r.key} ref={menuOf({ ...r.of, play: r.go })}><button type="button" title={r.away ? `${r.title}, not on this device` : r.title} data-away={r.away || undefined} onClick={(e) => { if (e.detail < 2) r.go(); }}><i>{r.n}</i><span>{r.title}{r.by && <small>{r.by}</small>}</span></button></li>)}
  </ol>
);

export function Line() {
  const all = useLine(), heard = useHeard(), { sleeve: disc, song } = useLive(cd), { up } = useLive(link), [told, setTold] = useState(''), [most, setMost] = useState(MORE);
  useLive(kept); useEffect(() => setMost(MORE), [disc]);
  const box = useRef<HTMLDivElement>(null), line = useRef<HTMLOListElement>(null), held = useRef<{ row: Element; list: Element | null } | null>(null), undo = useRef<(() => void) | null>(null);
  // It opens with what comes next at its top. What was heard is above that, for whoever scrolls up or goes there by the keyboard. Later nothing here moves by itself:
  // songs come and go above what somebody looks at, and that stays where it is. Not every browser does that by itself.
  const next = useRef<HTMLDivElement>(null), shown = useRef<Disc | null>(null), seen = useRef<{ el: HTMLElement; at: number }[]>([]);
  const place = (el: HTMLElement) => el.getBoundingClientRect().top - box.current!.getBoundingClientRect().top; // to a part of a pixel, or it would creep from song to song
  const look = () => {
    const start = { el: next.current!, at: place(next.current!) };
    // rows that make way for one in the hand are not where they belong
    seen.current = Math.abs(start.at - OVER) < 2 ? [start] : line.current && 'moving' in line.current.dataset ? []
      : [...box.current!.querySelectorAll<HTMLElement>('summary, :is([open], div) > ol > li')].map((el) => ({ el, at: place(el) })).filter(({ el, at }) => at + el.offsetHeight > OVER).slice(0, 20);
  };
  const own = () => { seen.current = seen.current.filter(({ el }) => el === next.current); }; // what somebody does to the list themselves they want to see
  useLayoutEffect(() => {
    const b = box.current!, was = shown.current === disc ? seen.current.find(({ el }) => el.isConnected) : { el: next.current!, at: OVER }, by = was ? place(was.el) - was.at : 0;
    if (Math.abs(by) > 0.1) b.scrollTop += by;
    shown.current = disc; look();
  });
  // At once and not a frame later, or a second press right after the first would land on whatever has the keyboard until then.
  const focus = (id: string) => { flushSync(() => {}); document.getElementById(id)?.focus(); };
  const away = (w: Pick<Waiting, 'album' | 'song'>) => !up && !(w.song ? songHere(w.album, w.song) : canPlay(w.album));

  // What had the keyboard is gone when its song begins. What comes after it in that list has it then.
  useLayoutEffect(() => {
    const at = held.current;
    if (!at || at.row.isConnected || document.activeElement !== document.body) return;
    held.current = null; ((at.list?.isConnected && at.list.querySelector<HTMLElement>('button:not([aria-disabled=true])')) || box.current!).focus();
  });

  // ---------- in line ----------
  const step = (key: string, by: number) => {
    const w = inLine().find((x) => x.key === key)!;
    own(); move(key, by);
    setTold(`${named(w)} is ${inLine().findIndex((x) => x.key === key) + 1} of ${inLine().length} in line`);
  };
  useLayoutEffect(() => (line.current ? sortable(line.current, box.current!, (from, by) => step(all[from].key, by)) : undefined), [all]);
  // What is taken out can be put back for as long as the message is there, and here with Ctrl or ⌘ and Z until something else is.
  const out = (text: string, to: string, key?: string) => {
    own(); let back = takeOut(key); const job = () => {
      own();
      if (undo.current === job) undo.current = null;
      back(); back = () => {}; toast.set({ on: false }); setTold(key ? 'It is back in line' : 'All of it is back in line'); focus(`off-${key ?? inLine()[0]?.key}`);
    };
    held.current = null; undo.current = job; say(text, { name: 'Undo', job }); focus(to);
  };
  const off = (w: Waiting, n: number) => { const after = all[n + 1] ?? all[n - 1]; out(`${named(w)} is out of the line`, after ? `off-${after.key}` : 'on-disc', w.key); };

  // ---------- on this disc, and heard before ----------
  const coming = tell((e) => e.toCome(most)), had = new Set<number>(), changer = all.find((w) => !w.song);
  const rows = disc && coming ? coming.first.flatMap((n): Row[] => {
    const t = disc.tracks[n], key = had.has(n) ? `${n} again` : `${n}`; had.add(n);
    return t ? [{ key, n: n + 1, title: t.title, by: disc.kind === 'Mix' ? t.by : undefined, away: away({ album: disc, song: t }), of: { disc, song: t, n }, go: () => { own(); tell((e) => (cd.now.track === n && !cd.now.over ? e.seek(0) : e.playTrack(n))); requestAnimationFrame(() => document.getElementById('on-disc')?.scrollIntoView({ block: 'nearest' })); } }] : [];
  }) : [];
  // One of those plays once more, as a song out of the line does, and the disc goes on where it was.
  const replay = (w: Waiting) => {
    if (away(w)) return say(`${named(w)} isn’t on this device, and the server can’t be reached.`);
    const once = waiting(w.album, w.song);
    own(); putBack(once); if (inLine()[0]?.key === once.key) tell((e) => e.press('next')); // with the disc at its end it has begun by itself
  };
  const before = heard.filter((w) => w.song !== song);

  return (
    <div
      className="queued" id="queued" ref={box} tabIndex={-1}
      onScroll={look} onFocus={(e) => { held.current = { row: e.target, list: e.target.closest('ol') }; }} onBlur={() => { held.current = null; }}
      onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && keyOf(e).toLowerCase() === 'z' && undo.current) { e.preventDefault(); undo.current(); } }}
    >
      {before.length > 0 && <details onToggle={look}><summary id="heard"><Down />Heard before</summary><Rows by="heard" all={before.map((w) => ({ key: w.key, title: named(w), by: w.song!.by ?? w.album.artist, away: away(w), of: { disc: w.album, song: w.song }, go: () => replay(w) }))} /></details>}
      <div ref={next}>
      {all.length > 0 && <>
        <header><h3 id="in-line">In line</h3><button type="button" className="text-btn" onClick={() => out('The line is empty', 'on-disc')}>Clear all</button></header>
        <ol className="changing" aria-labelledby="in-line" ref={line}>
          {all.map((w, n) => (
            <li key={w.key} data-away={away(w) || undefined}>
              <i className="grip" aria-hidden="true"><Grip /></i><span>{named(w)}<small>{w.song ? w.song.by ?? w.album.artist : `Whole disc, ${w.album.artist}`}</small></span>
              <button type="button" className="dot" id={`up-${w.key}`} aria-label={`Move ${named(w)} up`} title="Move up" aria-disabled={n === 0} onClick={() => { step(w.key, -1); focus(`up-${w.key}`); }}><Up /></button>
              <button type="button" className="dot" id={`down-${w.key}`} aria-label={`Move ${named(w)} down`} title="Move down" aria-disabled={n === all.length - 1} onClick={() => { step(w.key, 1); focus(`down-${w.key}`); }}><Down /></button>
              <button type="button" className="dot" id={`off-${w.key}`} aria-label={`Take ${named(w)} out of the line`} title="Take out" onClick={() => off(w, n)}><Cross /></button>
            </li>
          ))}
        </ol>
      </>}
      {coming && <>
        <header><h3 id="on-disc" tabIndex={-1}>On this disc</h3></header>
        {coming.again && <p>{coming.again} plays again until you turn repeat off. {rows.length > 0 && 'Or go on with:'}</p>}
        <Rows by="on-disc" all={rows} />
        {coming.all > most ? <button type="button" className="text-btn" onClick={() => { setMost(most + MORE); requestAnimationFrame(() => box.current?.querySelectorAll<HTMLElement>('[aria-labelledby=on-disc] button')[most]?.focus({ preventScroll: true })); }}>Show {Math.min(MORE, coming.all - most)} more of {coming.all}</button>
          : !coming.again && <p>{disc?.radio ? 'More comes as it plays.' : changer ? `Then ${named(changer)} goes in.` : !coming.all ? 'This is the last song.' : null}</p>}
      </>}
      </div>
      <p className="sr" role="status">{told}</p>
    </div>
  );
}
