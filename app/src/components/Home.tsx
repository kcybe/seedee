// One's own room as the page Seedee starts with, and where one plays music. What one does here is what the shelf offers, with its own controls (Shelf.tsx), laid over the room as
// quietly as they can be: either the disc in front and what brings another one there, or what plays. The room itself is Lounge.tsx and lounge/visit.js, and the discs
// in it go along with the shelf, so nothing is chosen or played in two ways.
import { Link } from '@tanstack/react-router';
import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { inside } from '~/lib/back';
import { SHELF, home, useMark } from '~/lib/home';
import { useLive } from '~/lib/live';
import { clear, enter, furnished, keep, lounge, renew, save, tell as visit } from '~/lib/lounge';
import { cd, glass, tell } from '~/lib/player';
import { isApp } from '~/lib/server';
import { hang, takeStill } from '~/lib/still';
import type { Profile, Room } from '~/lib/types';
import { preferences } from '~/lib/preferences';
import { say, useShelf } from '~/lib/use';
import type { World } from './Decorate';
import { Left } from './icons';
import { Floor } from './Lounge';
import { Playing } from './Playing';
import { Browse, Sleeve, Transport } from './Shelf';
import { Sign } from './Slider';
import { Slip } from './Update';
import { View } from './View';
import './home.css';

const Decorate = lazy(() => import('./Decorate').then((m) => ({ default: m.Decorate })));
const NAME = 'seedee.panel', GAP = 12; // whether what is on the disc lies beside the player, on this device
const wasOpen = () => { try { return localStorage.getItem(NAME) !== 'shut'; } catch { return true; } };

export function Home({ of }: { of: Profile }) {
  const own = useShelf();
  const { at, ready, shelf } = useLive(lounge), { view, front, loaded } = useLive(cd), here = at === 'room' && ready, chooses = view === 'browse', plays = view === 'playing';
  const [deco, setDeco] = useState<Room | null>(null), [panel, setPanel] = useState(wasOpen), house = useRef<HTMLDivElement>(null), idle = useRef({ right: 0, below: 0 });
  useLayoutEffect(() => enter(of, house.current!, true), []);
  useEffect(() => renew(of), [of]);
  useMark();
  useLayoutEffect(() => { document.body.dataset.home = here ? 'there' : ''; if (!here) hang(preferences.now.whose); /* also when the graphics card was lost */ }, [here]);

  // By the discs, or back to where the eye rests. Until the room is there, that is only remembered.
  const wish = useRef(home.now.near), near = (yes: boolean) => { wish.current = yes; visit((v) => lounge.now.at === 'room' && v.reach(yes ? 1 : 0)); };
  useEffect(() => { home.set({ near: false }); if (here && wish.current) near(true); }, [here]);
  useEffect(() => { if (!wish.current && cd.now.loaded && cd.now.view === 'browse') tell((e) => e.toPlayer()); }, []); // who comes back while a disc is in has the keys for it, unless they want to be by the discs
  // Whoever goes through the discs is at the shelf, and once a disc plays the eye is back in the room.
  const was = useRef({ view, front });
  useEffect(() => {
    const b = was.current; was.current = { view, front };
    if (plays && b.view !== 'playing') near(false); else if (view === 'loading' && b.view !== view) near(true); /* a disc is seen going in and coming out */ else if (chooses && (b.view === 'playing' || (b.view === 'browse' && b.front && front && b.front !== front))) { if (!wish.current) own.renew(); /* as with the button */ near(true); }
  }, [view, front]);
  const discs = async () => { await tell((e) => e.settle()); if (!shelf) own.renew(); /* they are put in order as one goes there, and not while one looks at them */ if (cd.now.view === 'playing') tell((e) => e.toShelf()); else near(true); };
  const rest = () => { if (cd.now.loaded && cd.now.view === 'browse') tell((e) => e.toPlayer()); near(false); };

  // One can furnish from close by too. Who began there stays there, and else a step back is first out of that.
  const began = useRef(false), done = () => { visit((v) => v.whole(false)); setDeco(null); if (!of.shelf.length) near(false); }, back = deco && shelf && !began.current ? () => near(false) : done;
  const decorate = () => { if (visit((v) => v.newer)) return say('A newer Seedee furnished this room. Update this one to change it.'); began.current = shelf; if (!shelf) rest(); visit((v) => v.whole(true)); setDeco(visit((v) => v.doc) ?? null); };
  useLayoutEffect(() => (deco ? inside(back) : shelf ? inside(rest) : undefined), [!deco, shelf]);
  useEffect(() => { if (!shelf) began.current = false; }, [shelf]);
  // A button that was pressed can be gone by now, and the keyboard goes on with what came instead.
  const last = useRef<Element | null>(null);
  useEffect(() => { const was = last.current; if (!was || was.isConnected || deco || document.activeElement !== document.body) return; last.current = null; house.current!.querySelector<HTMLElement>(shelf ? '#load' : was.matches('.leave') ? '.discs' : '.solid')?.focus({ preventScroll: true }); }, [shelf, !deco]);
  useEffect(() => { if (!deco) { visit((v) => v.settle()); void save(); } }, [!deco]);
  useEffect(() => () => void save(), []);

  // What lies over the room, so that the player is in the middle of what is left of it.
  const open = panel && plays;
  useLayoutEffect(() => {
    if (deco) return; const el = house.current!, find = (s: string) => el.querySelector<HTMLElement>(s);
    const measure = () => {
      const strip = find(plays ? '.transport' : '.browse'), side = open ? find('.sleeve') : null, tall = strip?.offsetHeight ?? 0, beside = side && side.offsetWidth < el.offsetWidth * 0.6;
      el.style.setProperty('--strip', `${tall}px`); const cover = { right: beside ? side.offsetWidth + GAP : 0, below: side && !beside ? el.offsetHeight - side.offsetTop : tall ? tall + GAP : 0 };
      if (chooses) idle.current = cover; if (chooses || plays) clear(cover.right, cover.below, plays);
    };
    const watch = new ResizeObserver(measure); for (const o of [el, find('.transport'), find('.browse'), find('.sleeve')]) if (o) watch.observe(o); return () => watch.disconnect();
  }, [here, plays, chooses, open, !deco, !front]);
  const show = (yes: boolean) => { setPanel(yes); try { localStorage.setItem(NAME, yes ? 'open' : 'shut'); } catch { /* for now, then */ } };

  // For the next time Seedee opens, once nothing goes on any more.
  useEffect(() => {
    if (!here || deco || loaded || shelf) return; let timer: ReturnType<typeof setTimeout>;
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => glass.now.mini || takeStill(preferences.now.whose, visit((v) => v.picture(idle.current))), 1500); };
    soon(); addEventListener('resize', soon); return () => { clearTimeout(timer); removeEventListener('resize', soon); };
  }, [here, !deco, !loaded, shelf]);

  const world = here ? visit((v) => v.world) as World : null, bare = !furnished(of);
  return (
    <div className="lounge home" ref={house} onFocus={(e) => { last.current = e.target; }} data-there={here || undefined} data-near={shelf || undefined}>
      {deco && world ? (
        <Suspense><Decorate world={world} tray={(high, wide) => visit((v) => v.tray(high, wide))} doc={deco} mine={visit((v) => v.ids) ?? []} change={(room) => keep(of, room)} done={done} back={back} near={shelf} reach={(to) => near(!!to)} /></Suspense>
      ) : (
        <>
          <Floor shelf={shelf} hint="Look through your discs" press={(x, y, by) => { if (cd.now.view === 'loading') return void tell((e) => e.settle()); /* for somebody who has seen it before */ const on = visit((v) => v.press(x, y, by)); if (on?.front) tell((e) => e.load()); else if (on?.shelf) void discs(); }}
            disc={(x, y, by) => { const on = chooses && shelf ? visit((v) => v.at(x, y, by)) : null; return on?.front ? front : on?.case !== undefined ? tell((e) => e.stands(on.case!)) : null; }} />
          <header>
            <h1 className="sr">Your room</h1>
            {shelf ? <button type="button" className="chip leave" onClick={rest}><Left /><span>Back to the room</span></button> : <Link className="chip" to={SHELF} title="Only the shelf, without the room" onClick={() => { if (plays) tell((e) => e.toShelf()); /* and not close to the player, where nothing leads back here */ }}>Shelf</Link>}
            {chooses && <Playing />}
            <div>
              {chooses && <View />}
              {!shelf && <button type="button" className="chip discs" title="Look through your discs" onClick={() => void discs()}>Discs</button>}
              <button type="button" className="chip solid" disabled={!here} onClick={decorate} onPointerEnter={() => void import('./Decorate')}>{bare ? 'Make it yours' : 'Decorate'}</button>
            </div>
          </header>
          <Browse home cover={!shelf} />
          {open && <Sleeve />}
          <Transport><button type="button" id="panel" aria-label="Songs, lyrics and what is next" title="Songs, lyrics and what is next" aria-expanded={open} onClick={() => show(!panel)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h2M9 6h11M4 12h2M9 12h11M4 18h2M9 18h11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button></Transport>
          <Sign />
          {isApp && <Slip />}
        </>
      )}
    </div>
  );
}
