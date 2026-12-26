// Somebody's room, a panel on the page: whose it is, the way back, the disc one looks at on their shelf, and what plays lie at its edges. The room itself is on the
// canvas behind the sheet, which is clear for as long as this is here (lounge/visit.js, which also says how large the panel is).
import { useNavigate, useRouter } from '@tanstack/react-router';
import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { putRoom } from '~/lib/api';
import { idOf } from '~/lib/collection';
import { useLive } from '~/lib/live';
import { enter, keep, lounge, tell as visit } from '~/lib/lounge';
import { cd, tell, touch, type Key } from '~/lib/player';
import { link } from '~/lib/server';
import type { Disc, Profile, Room } from '~/lib/types';
import { playDisc, say, useCollection, useDiscs, useOwn, useSource, wholeDisc } from '~/lib/use';
import type { World } from './Decorate';
import { Job } from './discs';
import { Left, Right } from './icons';
import './lounge.css';

const Decorate = lazy(() => import('./Decorate').then((m) => ({ default: m.Decorate })));
const RESTS = 900, AGAIN = 5000; // milliseconds after the last change until it is saved, and until that is tried again

export function Lounge({ of }: { of: Profile }) {
  const { at, shelf, front, undrawn, trouble } = useLive(lounge), router = useRouter(), navigate = useNavigate(), here = at === 'room', [deco, setDeco] = useState<Room | null>(null), whose = of.me ? 'your' : 'their';
  const house = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => enter(of, house.current!), []);
  const collection = useCollection(), save = useSaving(of);

  const home = () => { save.now(); if (router.history.location.state.cube) router.history.back(); else void navigate({ to: '/people/$handle', params: { handle: of.handle }, replace: true }); };
  const back = () => { if (lounge.now.shelf) visit((v) => v.reach(0)); else home(); };
  const play = async (d: Disc) => { touch(); await playDisc(collection, await wholeDisc(collection, d)); };
  const tryPlay = (d: Disc) => void play(d).catch((e: Error) => say(e.message));

  const now = useRef({ back, tryPlay, front, deco }); now.current = { back, tryPlay, front, deco };
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const { back, tryPlay, front, deco } = now.current, on = e.target as HTMLElement; if (deco || e.metaKey || e.ctrlKey || e.altKey) return;
      const own = () => { e.preventDefault(); e.stopPropagation(); }, way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (e.key === 'Escape') { own(); back(); }
      else if (way && lounge.now.at === 'room') { own(); visit((v) => (lounge.now.shelf ? way[0] && v.leaf(way[0]) : v.look(-way[0] * 0.09, way[1] * -0.09))); }
      else if (on.closest?.('button, a')) return;
      else if (e.key === 'Enter' && lounge.now.at === 'room') { own(); if (!lounge.now.shelf) visit((v) => v.reach(1)); else if (front) tryPlay(front); }
      else if (e.key === ' ') { own(); tell((p) => p.press('play')); }
    };
    // Where the key doesn't say so, the sheet does: it isn't shut from in here, but left.
    const sheet = document.getElementById('store')!, stay = (e: Event) => { e.preventDefault(); if (!now.current.deco) now.current.back(); };
    addEventListener('keydown', keys, true); sheet.addEventListener('cancel', stay);
    return () => { removeEventListener('keydown', keys, true); sheet.removeEventListener('cancel', stay); };
  }, []);

  if (undrawn || trouble) return <div className="lounge" ref={house} data-bare=""><div className="none"><h1>{undrawn ? 'This browser can’t draw rooms' : 'The room can’t be shown just now'}</h1><button type="button" className="cta" onClick={home}>Back to {whose} profile</button></div></div>;
  const world = here ? visit((v) => v.world) as World : null;
  return (
    <div className="lounge" ref={house} data-there={here || undefined} data-deco={deco ? '' : undefined}>
      <title>{`${of.me ? 'Your room' : `${of.name}’s room`} · Seedee`}</title>
      {deco && world ? (
        <Suspense>
          <Decorate world={world} tray={(high) => visit((v) => v.tray(high))} doc={deco} mine={visit((v) => v.ids) ?? []} change={(room) => save.soon(keep(of.handle, of.room, room))} done={() => { save.now(); setDeco(null); }} />
        </Suspense>
      ) : (
        <>
          <Floor shelf={shelf} press={(x, y) => { const on = visit((v) => v.press(x, y)); if (on?.front && front) tryPlay(front); }} />
          <header>
            {shelf ? <button type="button" className="chip leave" onClick={back}><Left /><span>Back to the room</span></button> : <i />}{/* out of the room it is the arrow of the sheet */}
            <h1>{of.me ? 'Your room' : <><bdi>{of.name}</bdi>’s room</>}</h1>
            {of.me && !shelf && <button type="button" className="chip solid" onClick={() => setDeco(visit((v) => v.doc) ?? null)} onPointerEnter={() => void import('./Decorate')}>Decorate</button>}
          </header>
          <footer>
            {shelf ? front && <Front disc={front} mine={of.me} play={() => play(front)} />
              : of.shelf.length > 0 && <button type="button" className="chip wide" onClick={() => visit((v) => v.reach(1))}>Look through {of.me ? 'your' : 'the'} discs</button>}
            <Playing />
          </footer>
        </>
      )}
    </div>
  );
}

// The disc in front on their shelf.
function Front({ disc: d, mine, play }: { disc: Disc; mine: boolean; play(): Promise<void> }) {
  const { toggle } = useDiscs(), own = useOwn((own) => !!own.find(d));
  return (
    <div className="card front">
      <button type="button" className="round" aria-label="Previous disc" onClick={() => visit((v) => v.leaf(-1))}><Left /></button>
      <div>
        <p role="status"><strong>{d.title}</strong><span>{[d.artist, d.year].filter(Boolean).join(' · ')}</span></p>
        <Job className="cta" job={play}>Play disc</Job>
        {!mine && (own ? <span className="on">On your shelf</span> : <Job className="cta quiet" job={() => toggle(d)}>Add to your shelf</Job>)}
      </div>
      <button type="button" className="round" aria-label="Next disc" onClick={() => visit((v) => v.leaf(1))}><Right /></button>
    </div>
  );
}

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 32 32" aria-hidden="true"><path d={d} /></svg>, press = (key: Key) => () => tell((e) => e.press(key));
function Playing() {
  const { sleeve, loaded, song, elsewhere, playing, note } = useLive(cd), a = loaded && sleeve && (elsewhere ?? sleeve);
  if (!a || !song) return null;
  return (
    <div className="card playing" role="group" aria-label="Playback">
      <Art key={idOf(a)} src={a.thumb ?? a.art ?? (a.slug ? `/art/${a.slug}.jpg` : '')} />
      <p><strong>{song.title}</strong><span role="status">{note || (song.by ?? a.artist)}</span></p>
      <button type="button" aria-label="Previous track" onClick={press('prev')}><Icon d="M15.5 8.200v15.600L4.6 16zM27 8.200v15.600L16.1 16z" /></button>
      <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={press('play')}><Icon d={playing ? 'M8.5 6h5v20h-5zM18.5 6h5v20h-5z' : 'M9 5.400v21.200L27 16z'} /></button>
      <button type="button" aria-label="Next track" onClick={press('next')}><Icon d="M5 8.200v15.600L15.9 16zM16.5 8.200v15.600L27.4 16z" /></button>
    </div>
  );
}
function Art({ src }: { src: string }) { const here = useSource(src), [gone, setGone] = useState(!src); return gone ? <i /> : <img src={here} alt="" draggable={false} onError={() => setGone(true)} />; }

// All of the panel: a pointer looks about a little, a finger or a held button turns, and whatever is there can be pressed.
function Floor({ shelf, press }: { shelf: boolean; press(x: number, y: number): void }) {
  const down = useRef(new Map<number, { x: number; y: number; x0: number; y0: number; far?: boolean }>()), looked = useRef(0), pinch = useRef(0), pulled = useRef(0), el = useRef<HTMLDivElement>(null);
  const apart = () => { const [a, b] = [...down.current.values()]; return Math.hypot(a!.x - b!.x, a!.y - b!.y); }, pull = (by: number, step: number) => { pulled.current += by; const n = Math.trunc(pulled.current / step); if (n) { pulled.current -= n * step; visit((v) => v.leaf(n)); } };
  useEffect(() => {
    const roll = (e: WheelEvent) => { e.preventDefault(); const by = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 24 : 1); if (lounge.now.shelf) pull(by, 90); else visit((v) => v.nearer(-by * (e.ctrlKey ? 0.01 : 0.0012))); }, on = el.current!;
    on.addEventListener('wheel', roll, { passive: false }); return () => on.removeEventListener('wheel', roll);
  }, []);
  const at = (e: PointerEvent<HTMLDivElement>) => { const b = e.currentTarget.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const; }; // from the corner of the panel
  const start = (e: PointerEvent<HTMLDivElement>) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const [x, y] = at(e); down.current.set(e.pointerId, { x, y, x0: x, y0: y }); pulled.current = 0; if (down.current.size === 2) pinch.current = apart(); };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const [x, y] = at(e), d = down.current.get(e.pointerId), t = performance.now();
    if (!d) { if (e.pointerType !== 'mouse') return; { const { width, height } = e.currentTarget.getBoundingClientRect(); visit((v) => v.glance((x / width) * 2 - 1, (y / height) * 2 - 1)); } if (t - looked.current > 70) { looked.current = t; e.currentTarget.toggleAttribute('data-over', !!visit((v) => v.at(x, y))); } return; }
    const dx = x - d.x, dy = y - d.y; d.x = x; d.y = y; d.far ||= Math.hypot(x - d.x0, y - d.y0) > (e.pointerType === 'mouse' ? 4 : 9); if (!d.far) return;
    if (down.current.size === 2) { const is = apart(); visit((v) => v.nearer((is - pinch.current) / 260)); pinch.current = is; } else if (shelf) pull(-dx, 70); else { const { width, height } = e.currentTarget.getBoundingClientRect(); visit((v) => v.look(dx / width, dy / height)); }
  };
  const end = (e: PointerEvent<HTMLDivElement>) => { const d = down.current.get(e.pointerId); down.current.delete(e.pointerId); if (d && !d.far && e.type === 'pointerup' && !down.current.size) press(d.x, d.y); };
  return <div className="floor" ref={el} aria-hidden="true" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onContextMenu={(e) => e.preventDefault()} />;
}

// One's own room is saved a moment after the last change, and when somebody is done. What the server didn't get is sent again.
function useSaving(of: Profile) {
  const s = useRef({ room: null as Room | null, timer: 0, on: false, said: false }).current;
  const send = useRef(async () => {
    clearTimeout(s.timer); const room = s.room; if (!room || s.on) return;
    s.on = true; s.room = null;
    try { await putRoom(room); if (s.said) say('Your room is saved'); s.said = false; } catch (e) {
      s.room ??= room; if (!s.said) say(link.now.up ? `Your room isn’t saved yet. ${(e as Error).message}` : 'Your room isn’t saved yet. It will be once the server is back.');
      s.said = true; s.timer = window.setTimeout(() => void send(), AGAIN);
    }
    s.on = false; if (s.room && !s.said) s.timer = window.setTimeout(() => void send(), RESTS);
  }).current;
  useEffect(() => { const now = () => void send(); addEventListener('pagehide', now); return () => { removeEventListener('pagehide', now); now(); }; }, [of.handle, send]);
  return { soon(room: Room) { s.room = room; clearTimeout(s.timer); s.timer = window.setTimeout(() => void send(), RESTS); }, now: () => void send() };
}
