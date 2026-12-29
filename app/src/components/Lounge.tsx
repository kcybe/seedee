// Somebody's room, a panel on the page. What can be done lies in its upper corners and what plays in a lower one, so that nothing stands in the middle of the room; only
// the disc one looks at on their shelf has its name below it. The room itself is on the canvas behind the sheet, which is clear for as long as this is here
// (lounge/visit.js, which also says how large the panel is).
import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { inside } from '~/lib/back';
import { idOf } from '~/lib/collection';
import { useLive } from '~/lib/live';
import { enter, keep, lounge, save, tell as visit } from '~/lib/lounge';
import { cd, tell, touch, type Key } from '~/lib/player';
import { REPEATS } from '~/lib/modes';
import type { Album, Disc, Profile, Room } from '~/lib/types';
import { playDisc, say, useCollection, useDiscs, useOwn, useShelf, useSource, wholeDisc } from '~/lib/use';
import { Avatar } from './Avatar';
import type { World } from './Decorate';
import { Job } from './discs';
import { goingOn, useGoOn } from './GoOn';
import { Anew, Check, Left, Right } from './icons';
import { menuOn } from './More';
import './lounge.css';
import { RepeatKey, ShuffleKey, SleepKey } from './Modes';
import { Scrub } from './Scrub';
import { Shut } from './Shut';
import { Offer } from './Start';

const Decorate = lazy(() => import('./Decorate').then((m) => ({ default: m.Decorate })));

export function Lounge({ of }: { of: Profile }) {
  const { at, shelf, front, undrawn, trouble } = useLive(lounge), router = useRouter(), navigate = useNavigate(), here = at === 'room', [deco, setDeco] = useState<Room | null>(null), [songs, setSongs] = useState(false), whose = of.me ? 'your' : 'their';
  const house = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => enter(of, house.current!), []);
  const collection = useCollection();

  const look = `Look through ${of.me ? 'your' : 'the'} discs`, home = () => { if (router.history.location.state.cube) router.history.back(); else void navigate({ to: '/people/$handle', params: { handle: of.handle }, replace: true }); };
  const stay = () => visit((v) => v.reach(0)), began = useRef(false), done = () => { setDeco(null); if (!of.shelf.length) stay(); }, back = deco && shelf && !began.current ? stay : done, shut = () => setSongs(false);
  // A step back is first out of what one does in here. What was changed is sent once Decorate is gone, which puts down what is still held.
  useLayoutEffect(() => (deco ? inside(back) : songs ? inside(shut) : shelf ? inside(stay) : undefined), [!deco, songs, shelf]);
  useEffect(() => { if (!shelf) began.current = false; }, [shelf]);
  useEffect(() => { if (!deco) { visit((v) => v.settle()); void save(); } }, [!deco]);
  useEffect(() => () => void save(), []);
  // The one that is in the player goes on or is paused, any other goes in. A disc that is still on its way gets there first, and of what is asked for meanwhile only the last one follows.
  const last = useRef({}), play = async (d: Disc, track?: number) => {
    touch(); const mine = last.current = {}, was = isIn(d), whole = () => wholeDisc(collection, d), a = was ? null : await whole();
    void (async () => { await tell((e) => e.settle()); if (mine !== last.current) return; if (!isIn(d)) await playDisc(collection, a ?? await whole(), track); else if (was) tell((e) => e.press('play')); })().catch((e: Error) => say(e.message));
  };
  const tryPlay = (d: Disc) => void play(d).catch((e: Error) => say(e.message));

  const now = useRef({ tryPlay, front, deco }); now.current = { tryPlay, front, deco };
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const { tryPlay, front, deco } = now.current, on = e.target as HTMLElement; if (deco || e.metaKey || e.ctrlKey || e.altKey || on.closest?.('.bar')) return; // what is over the room has keys of its own
      const own = () => { e.preventDefault(); e.stopPropagation(); }, way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (way && (on.closest?.('.on-disc') || (e.shiftKey && way[0]))) return; // the slider's, or the song's
      if (way && lounge.now.at === 'room') { own(); visit((v) => (lounge.now.shelf ? way[0] && v.leaf(way[0]) : v.look(-way[0] * 0.09, way[1] * -0.09))); }
      else if (on.closest?.('button, a')) return;
      else if (e.key === 'Enter' && lounge.now.at === 'room') { own(); if (!lounge.now.shelf) visit((v) => v.reach(1)); else if (front) tryPlay(front); }
    };
    addEventListener('keydown', keys, true); return () => removeEventListener('keydown', keys, true);
  }, []);

  // What was pressed is gone by now, and the keyboard goes on with what came instead.
  const from = useRef('');
  useEffect(() => { if (deco) from.current = 'header .solid'; else if (shelf) from.current = 'header .wide'; if (here && !deco && document.activeElement === document.body) house.current!.querySelector<HTMLElement>(shelf ? '.front .cta' : from.current || 'header .wide')?.focus({ preventScroll: true }); }, [here, shelf, !front, !deco]);

  if (undrawn || trouble) return <div className="lounge" ref={house} data-bare=""><div className="none"><h1>{undrawn ? 'This browser can’t draw rooms' : 'The room can’t be shown just now'}</h1><button type="button" className="cta" onClick={home}>Back to {whose} profile</button></div></div>;
  const world = here ? visit((v) => v.world) as World : null;
  return (
    <div className="lounge" ref={house} data-there={here || undefined}>
      <title>{`${of.me ? 'Your room' : `${of.name}’s room`} · Seedee`}</title>
      {deco && world ? (
        <Suspense>
          <Decorate world={world} tray={(high, wide) => visit((v) => v.tray(high, wide))} doc={deco} mine={visit((v) => v.ids) ?? []} change={(room) => keep(of, room)} done={done} back={back} near={shelf} reach={(to) => visit((v) => v.reach(to))} />
        </Suspense>
      ) : (
        <>
          <Floor shelf={shelf} hint={look} press={(x, y, by) => { const on = visit((v) => v.press(x, y, by)); if (on?.front && front) tryPlay(front); }} />
          <header>
            <h1 className="sr">{of.me ? 'Your room' : `${of.name}’s room`}</h1>
            {shelf ? <button type="button" className="chip leave" onClick={stay}><Left /><span>Back to the room</span></button>
              : of.me ? <Link className="chip" to="/" title="Your discs, without the room">Shelf</Link> : <button type="button" className="chip whose" title={`${of.name}’s profile`} onClick={home}><Avatar name={of.name} picture={of.picture} /><bdi>{of.name}</bdi></button>}
            <div>
              {!shelf && of.shelf.length > 0 && <button type="button" className="chip wide" aria-label={look} title={look} onClick={() => visit((v) => v.reach(1))}>Discs</button>}
              {of.me && <button type="button" className="chip solid" onClick={() => (visit((v) => v.newer) ? say('A newer Seedee furnished this room. Update this one to change it.') : (shut(), began.current = shelf, setDeco(visit((v) => v.doc) ?? null)))} onPointerEnter={() => void import('./Decorate')}>Decorate</button>}
            </div>
          </header>
          <footer>
            {shelf && front && <Front disc={front} mine={of.me} play={(track) => play(front, track)} />}
            <Playing songs={songs} open={setSongs} />
            {of.me && !shelf && <Offer of={of} />}
          </footer>
        </>
      )}
    </div>
  );
}

// The disc in front on their shelf.
function Front({ disc: d, mine, play }: { disc: Disc; mine: boolean; play(track?: number): Promise<void> }) {
  const { toggle } = useDiscs(), { loaded, playing } = useLive(cd), here = !!loaded && idOf(loaded) === idOf(d), shelf = useShelf(), own = useOwn((own) => !!own.find(d)), left = useGoOn((own && shelf.find(d)) || null), key = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (own && document.activeElement === document.body) key.current?.focus({ preventScroll: true }); }, [own]);
  return (
    <div className="front">
      <p role="status"><strong>{d.title}</strong><span>{[d.artist, d.year].filter(Boolean).join(' · ')}</span></p>
      <div>
        <button type="button" className="chip" aria-label="Previous disc" onClick={() => visit((v) => v.leaf(-1))}><Left /></button>
        <Job className="cta" ref={key} job={() => play()} {...(left && goingOn(left))}>{here ? playing ? 'Pause' : 'Play' : left ? 'Go on' : 'Play disc'}</Job>
        {mine && left && <Job className="chip" aria-label="Play from the start" title="Play from the start" job={() => play(0)}><Anew /></Job>}
        {!mine && (own ? <span className="on"><Check />On your shelf</span> : <Job className="chip" job={() => toggle(d)}>Add to your shelf</Job>)}
        <button type="button" className="chip" aria-label="Next disc" onClick={() => visit((v) => v.leaf(1))}><Right /></button>
      </div>
    </div>
  );
}

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 32 32" aria-hidden="true"><path d={d} /></svg>, press = (key: Key) => () => tell((e) => e.press(key));
const isIn = (d: Disc) => !!cd.now.loaded && idOf(cd.now.loaded) === idOf(d);
function Playing({ songs, open }: { songs: boolean; open(yes: boolean): void }) {
  const { sleeve, loaded, song, elsewhere, playing, note, said } = useLive(cd), a = loaded && sleeve && (elsewhere ?? sleeve), none = !a || !song, key = useRef<HTMLButtonElement>(null);
  // With the disc the strip and the songs are gone, and the keyboard goes on with what is still there.
  useEffect(() => { if (!none) return; open(false); if (songs && document.activeElement === document.body) document.querySelector<HTMLElement>('.lounge :is(.front .cta, header .wide)')?.focus({ preventScroll: true }); }, [none]);
  if (none) return null;
  return (
    <div className="plays">
      {songs && <Songs of={sleeve!} shut={() => open(false)} back={key} />}
      <div className="playing" role="group" aria-label="Playback">
        <Art key={idOf(a)} src={a.thumb ?? a.art ?? (a.slug ? `/art/${a.slug}.jpg` : '')} />
        <p><strong>{song.title}</strong><span role="status">{note || (song.by ?? a.artist)}</span></p>
        <button type="button" aria-label="Previous track" onClick={press('prev')}><Icon d="M15.5 8.200v15.600L4.6 16zM27 8.200v15.600L16.1 16z" /></button>
        <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={press('play')}><Icon d={playing ? 'M8.5 6h5v20h-5zM18.5 6h5v20h-5z' : 'M9 5.400v21.200L27 16z'} /></button>
        <button type="button" aria-label="Next track" onClick={press('next')}><Icon d="M5 8.200v15.600L15.9 16zM16.5 8.200v15.600L27.4 16z" /></button>
        <button type="button" ref={key} aria-label="Songs on this disc" title="Songs on this disc" aria-expanded={songs} onClick={() => open(!songs)}><Icon d="M5 7h4v3H5zM12.500 7H27v3H12.500zM5 14.500h4v3H5zM12.500 14.500H27v3H12.500zM5 22h4v3H5zM12.500 22H27v3H12.500z" /></button>
        <p className="sr" role="status">{said}</p>
      </div>
    </div>
  );
}
// What is on the disc in the player, and where in the song it is. It lies over the room, so it is only there for who asks for it.
function Songs({ of: a, shut, back }: { of: Album; shut(): void; back: RefObject<HTMLButtonElement | null> }) {
  const { track } = useLive(cd), panel = useRef<HTMLElement>(null), list = useRef<HTMLOListElement>(null), at = () => list.current?.children[Math.max(0, track)]?.firstElementChild as HTMLElement | null | undefined;
  useCollection(); // a burned disc can be changed while it is in the player
  useLayoutEffect(() => { at()?.focus({ preventScroll: true }); at()?.scrollIntoView({ block: 'center' }); const { current: here } = panel; return () => { if (here?.contains(document.activeElement)) back.current?.focus({ preventScroll: true }); }; }, []);
  useLayoutEffect(() => { at()?.scrollIntoView({ block: 'nearest' }); }, [a, track]);
  return (
    <section className="on-disc" ref={panel} aria-label="Songs on this disc">
      <header><p><strong>{a.title}</strong><span>{[a.artist, a.year].filter(Boolean).join(' · ')}</span></p><Shut shut={shut} /></header>
      <ol ref={list}>{a.tracks.map((t, n) => <li key={n}><button type="button" title={t.title} aria-current={n === track || undefined} onClick={() => tell((e) => e.playTrack(n))}><i>{n + 1}</i><span>{t.title}{a.kind === 'Mix' && <small>{t.by}</small>}</span></button></li>)}</ol>
      <Scrub />
      <div className="keys"><ShuffleKey again /><button type="button" className="eject" onClick={press('eject')}>Eject</button><RepeatKey again /><SleepKey again /></div>
    </section>
  );
}
function Art({ src }: { src: string }) { const here = useSource(src), [gone, setGone] = useState(!src); return gone ? <i /> : <img src={here} alt="" draggable={false} onError={() => setGone(true)} />; }

// All of the panel: a pointer looks about a little, a finger or a held button turns, and whatever is there can be pressed.
const NAMES = { prev: () => 'Previous track', play: () => (cd.now.playing ? 'Pause' : 'Play'), next: () => 'Next track', eject: () => 'Eject', shuffle: () => 'Shuffle', repeat: () => REPEATS[cd.now.repeat] };
/** `disc`: the one at that place, if they have a menu here. */
export function Floor({ shelf, hint, press, disc }: { shelf: boolean; hint: string; press(x: number, y: number, by: number): void; disc?(x: number, y: number, by: number): Album | null | undefined }) {
  const down = useRef(new Map<number, { x: number; y: number; x0: number; y0: number; far?: boolean }>()), looked = useRef(0), pinch = useRef(0), pulled = useRef(0), el = useRef<HTMLDivElement>(null);
  const apart = () => { const [a, b] = [...down.current.values()]; return Math.hypot(a!.x - b!.x, a!.y - b!.y); }, pull = (by: number, step: number) => { pulled.current += by; const n = Math.trunc(pulled.current / step); if (n) { pulled.current -= n * step; visit((v) => v.leaf(n)); } };
  useEffect(() => {
    const roll = (e: WheelEvent) => { e.preventDefault(); const by = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 24 : 1); if (lounge.now.shelf) pull(by, 90); else visit((v) => v.nearer(-by * (e.ctrlKey ? 0.01 : 0.0012))); }, on = el.current!;
    on.addEventListener('wheel', roll, { passive: false }); return () => on.removeEventListener('wheel', roll);
  }, []);
  useEffect(() => (disc ? menuOn(el.current!, (x, y, by) => { const b = el.current!.getBoundingClientRect(), a = disc(x - b.left, y - b.top, by); return a && { disc: a, shelf: true }; }) : undefined));
  const at = (e: PointerEvent<HTMLDivElement>) => { const b = e.currentTarget.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const; }; // from the corner of the panel
  const start = (e: PointerEvent<HTMLDivElement>) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const [x, y] = at(e); down.current.set(e.pointerId, { x, y, x0: x, y0: y }); pulled.current = 0; if (down.current.size === 2) pinch.current = apart(); };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const [x, y] = at(e), d = down.current.get(e.pointerId), t = performance.now();
    if (!d) { if (e.pointerType !== 'mouse') return; { const { width, height } = e.currentTarget.getBoundingClientRect(); visit((v) => v.glance((x / width) * 2 - 1, (y / height) * 2 - 1)); } if (t - looked.current > 70) { looked.current = t; const on = visit((v) => v.at(x, y)); e.currentTarget.toggleAttribute('data-over', !!on); e.currentTarget.title = on?.key ? NAMES[on.key as keyof typeof NAMES]() : on?.shelf ? hint : ''; } return; }
    const dx = x - d.x, dy = y - d.y; d.x = x; d.y = y; d.far ||= Math.hypot(x - d.x0, y - d.y0) > (e.pointerType === 'mouse' ? 4 : 9); if (!d.far) return;
    if (down.current.size === 2) { const is = apart(); visit((v) => v.nearer((is - pinch.current) / 260)); pinch.current = is; } else if (shelf) pull(-dx, 70); else { const { width, height } = e.currentTarget.getBoundingClientRect(); visit((v) => v.look(dx / width, dy / height)); }
  };
  const end = (e: PointerEvent<HTMLDivElement>) => { const d = down.current.get(e.pointerId); down.current.delete(e.pointerId); if (d && !d.far && e.type === 'pointerup' && !down.current.size) press(d.x, d.y, e.pointerType === 'mouse' ? 0 : 22); };
  return <div className="floor" ref={el} aria-hidden="true" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onContextMenu={(e) => e.preventDefault()} />;
}
