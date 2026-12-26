// The room: the canvas with the shelf and the player on it, and the controls around them.
import { Link, useRouter, useRouterState } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { SHOWS, idOf, recordOf, seenOn, sung } from '~/lib/collection';
import { followDownloads, useOffline, type Offline } from '~/lib/downloads';
import { canPlay, followKept, useHere } from '~/lib/keeping';
import { listenFor } from '~/lib/listening';
import { followRadio } from '~/lib/radio';
import { isApp } from '~/lib/server';
import { cd, clock, greet, startEngine, tell, type Scan } from '~/lib/player';
import { useLive } from '~/lib/live';
import type { Album } from '~/lib/types';
import { PANES, usePane } from '~/lib/pane';
import { say, useCollection, useSource, useUser } from '~/lib/use';
import { Avatar } from './Avatar';
import { AddToDisc } from './Burn';
import { Heart, SongHeart } from './discs';
import { Keep } from './discovery';
import { Line, QueueButton } from './Line';
import { Glass, Head, Left, Right, Wordmark } from './icons';
import { Lyrics } from './Lyrics';
import { RepeatKey, ShuffleKey } from './Modes';
import { Panes } from './Panes';
import { Pixels, openPixels } from './Pixels';
import { MiniButton } from './Mini';
import { Note, openSearch } from './Sheet';
import { Sign, Slider } from './Slider';
import { ToneKey } from './Tone';
import { Slip } from './Update';
import { View } from './View';

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const metaLine = (a: Album) => (a.year ? `${a.artist}, ${a.year}` : a.artist);
const filled = (part: number) => ({ '--f': `${part * 100}%` }) as CSSProperties;

export function Shelf() {
  const canvas = useRef<HTMLCanvasElement>(null), router = useRouter(), collection = useCollection(), user = useUser(), id = user?.id, bare = useRouterState({ select: (s) => s.location.pathname === '/' });
  useEffect(() => {
    startEngine(canvas.current!, collection, { search: () => openSearch(router), say, pixels: () => say('Drawn in pixels, as this device is slow at drawing', { name: 'Change', job: openPixels }) });
  }, [collection, router]);
  useEffect(() => { if (id) void greet(user!.name); }, [id]);
  useEffect(() => (id ? followDownloads(collection) : undefined), [collection, id]);
  useEffect(() => (id ? followKept(collection) : undefined), [collection, id]);
  useEffect(followRadio, []);
  useEffect(() => listenFor(user), [user]);
  return (
    <>
      <canvas id="stage" ref={canvas} aria-hidden="true" />
      <Top />
      <Browse />
      {isApp && <Slip />}
      <Sign />
      <Sleeve />
      <Transport />
      <Pixels />
      {bare && <Note id="room-note" className="room-note" />}
    </>
  );
}

function Top() {
  const router = useRouter(), user = useUser(), { show } = useCollection().view, { loaded, playing, song } = useLive(cd);
  return (
    <header className="top">
      <div className="lead"><h1 className="mark"><Wordmark /></h1>{user ? <View /> : <div className="opener"><button type="button" aria-haspopup="dialog" onClick={openPixels}>Pixels</button></div> /* who has an account finds it with the looks */}</div>
      <button className="text-btn back" id="back" onClick={() => tell((e) => e.toShelf())}><Left />{SHOWS[user ? show : 'all']}</button>
      <button className="mini" id="mini" hidden={!loaded} onClick={() => tell((e) => e.toPlayer())}><span>{loaded && `${playing ? 'Playing' : 'Paused'}: ${song?.title ?? ''}`}</span></button>
      <nav className="top-right" aria-label="Main">
        <Link className="text-btn" to="/collection">Collection</Link>
        <Link className="text-btn" to="/store">Store</Link>
        <button className="text-btn search-btn" id="search-open" aria-label="Search" title="Search (/)" onClick={() => openSearch(router)}><Glass /></button>
        {user
          ? <Link className="me" to="/account" aria-label={`Your account, ${user.name}`} title={user.name}><Avatar name={user.name} /></Link>
          : <Link className="text-btn search-btn" to="/sign-in" aria-label="Sign in" title="Sign in"><Head /></Link>}
      </nav>
    </header>
  );
}

function Browse() {
  const { front, first, last, loaded, undrawn } = useLive(cd), own = useCollection();
  useHere(front);
  if (undrawn) return <Undrawn />;
  const away = !!front && loaded !== front && !canPlay(front);
  return (
    <section className="browse" id="browse" tabIndex={-1} aria-label="Choose a disc">
      {front ? (
        <>
          <div className="title swap" id="b-disc" key={idOf(front)}>
            <h2 id="b-title">{front.title.replace(/(\w{2}\.)(?=\S)/g, '$1\u200b') /* LONG.LIVE.A$AP may wrap after a dot */}</h2>
            <div className="maker"><p id="b-artist">{metaLine(front)}</p><Heart disc={front} /></div>
            {away && <p className="away-note">Not on this device</p>}
            <Keep disc={front} />
          </div>
          <div className="pick" id="pick">
            <Slider front={front} />
            <button className="round" id="left" aria-label="Previous disc" disabled={first} onClick={() => tell((e) => e.move(-1))}><Left /></button>
            <button className="cta" id="load" data-away={away || undefined} onClick={() => tell((e) => e.load())}>{loaded === front ? 'Back to player' : 'Play disc'}</button>
            <button className="round" id="right" aria-label="Next disc" disabled={last} onClick={() => tell((e) => e.move(1))}><Right /></button>
          </div>
        </>
      ) : own.discs.length === 0 && (
        <div className="empty" id="b-empty">
          <h2>Your shelf is empty</h2>
          <p>Find your first disc in the store.</p>
          <Link className="cta" to="/store">Open the store</Link>
        </div>
      )}
      {!front && own.discs.length > 0 && !own.shown.length && (
        <div className="empty" id="b-none">
          <h2>Press the heart on a disc you love</h2>
          <button className="cta" onClick={() => own.see({ show: 'all' })}>Show all discs</button>
        </div>
      )}
      <div className="sr" aria-live="polite">{front && document.activeElement?.id !== 'slider' /* which says it itself */ && `${front.title}, ${front.artist}`}</div>
    </section>
  );
}

// Where the room would be, when it can't be drawn.
function Undrawn() {
  return (
    <section className="browse undrawn" id="browse" tabIndex={-1} aria-labelledby="undrawn">
      <div>
        <h2 id="undrawn">Seedee can’t draw its player here</h2>
        <p>The player is drawn in 3D, with WebGL, and that isn’t working. Without it discs don’t play. Your collection, the store and your account still work.</p>
        <p>{!isApp && 'Check whether graphics acceleration is switched on in your browser’s settings. '}A remote desktop or a virtual machine often can’t draw in 3D, and an old graphics driver can be the reason too.</p>
        <button className="cta" type="button" onClick={() => location.reload()}>Try again</button>
      </div>
    </section>
  );
}

const SCANS: Record<Scan, string> = { disc: 'Disc', back: 'Back', tray: 'Tray', booklet: 'Booklet' };

function sourceOf(a: Album | null, o: Offline | null, here: boolean) {
  if (here) return 'Songs on this device';
  if (a?.id?.startsWith('own:')) return 'Songs from your music folder';
  if (o?.is === 'waiting') return 'Waiting to be saved on the server';
  if (o?.is === 'saving') return `Being saved on the server ${o.n}/${o.of}`;
  return o?.is === 'saved' ? 'Songs saved on the server' : 'Songs from YouTube';
}

function Sleeve() {
  const { sleeve: a, track, song, elsewhere, scans } = useLive(cd), list = useRef<HTMLOListElement>(null), pane = usePane();
  useCollection(); // a burned disc can be changed while it is in the player
  // a song that isn't on the disc, out of the line or taken off while it played, is still heard, and its lyrics with it
  const off = useMemo(() => (track < 0 && a && song ? { ...(elsewhere ?? a), tracks: [song] } : null), [a, track, song, elsewhere]);
  const [scan, setScan] = useState<Scan | null>(null);
  useEffect(() => { list.current?.scrollTo(0, 0); }, [a]);
  useEffect(() => { list.current?.children[track]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [a, track, pane]);
  const kinds = (Object.keys(SCANS) as Scan[]).filter((k) => scans[k]);
  const source = sourceOf(a, useOffline(a), useHere(a)?.is === 'whole');
  return (
    <>
      <aside className="sleeve" aria-label={pane === 'songs' ? 'Track list' : PANES[pane]}>
        <h2 id="s-title">{a?.title}</h2>
        <div className="maker"><p id="s-artist">{a && metaLine(a)}</p>{a && <Heart key={idOf(a)} disc={a} />}</div>
        <Panes />
        {pane === 'lyrics' && (off ? <Lyrics album={off} track={0} /> : a?.tracks[track] && <Lyrics album={a} track={track} />)}
        {pane === 'line' && <Line />}
        {pane === 'songs' && <><ol id="tracks" ref={list}>
          {a?.tracks.map((t, n) => <li key={n}><button title={t.title} aria-current={n === track} onClick={() => tell((e) => e.playTrack(n))}><i>{n + 1}</i><span>{t.title}{a.kind === 'Mix' && <small>{t.by}</small>}</span></button><QueueButton disc={a} song={{ at: n }} name={t.title} /><AddToDisc from={{ disc: idOf(a), song: t.yt[0], title: t.title }} /><SongHeart song={sung(a, t)} from={seenOn(a, t)} /></li>)}
        </ol>
        <div className="credit"><p><span>{source}{kinds.length > 0 && ', scans from Cover Art Archive'}<br /></span>{a?.link && <a id="s-link" target="_blank" rel="noreferrer" href={a.link}>{a.kind === 'Video' ? 'Open on YouTube' : 'Full album on YouTube Music'}</a>}</p><Keep disc={a} /></div>
        <div className="scans" id="scans" hidden={!kinds.length} aria-label="Case artwork">
          {kinds.map((k) => <button key={k} onClick={() => setScan(k)}><ScanImage src={scans[k]!} alt="" />{SCANS[k]}</button>)}
        </div></>}
      </aside>
      <BigScan src={scan && scans[scan]} name={scan && SCANS[scan]} of={a} onClose={() => setScan(null)} />
    </>
  );
}

const ScanImage = ({ src, ...props }: { src: string; alt: string; id?: string }) => <img src={useSource(src)} {...props} />;
function BigScan({ src, name, of, onClose }: { src?: string | null; name: string | null; of: Album | null; onClose(): void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (src) box.current?.showModal(); }, [src]);
  const close = () => box.current?.close();
  return (
    <dialog className="scan" id="scan" aria-label="Case artwork" ref={box} onClose={() => { if (!box.current!.open) onClose(); } /* or another one was opened before the browser told */} onClick={(e) => { if (e.target === box.current) close(); }}>
      <figure>
        {src && <ScanImage id="scan-full" src={src} alt={`${name} of ${of?.title}`} />}
        <figcaption><span id="scan-caption">{name && `${name}, ${of?.title} by ${of?.artist}`}</span><button className="text-btn" id="scan-close" onClick={close}>Close</button></figcaption>
      </figure>
    </dialog>
  );
}

// L hearts what plays, and takes the heart away again. It goes through the button, which says what goes wrong.
function useLoveKey() {
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'l' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.body.dataset.view !== 'playing' || document.querySelector('dialog[open]') || (e.target as Element).closest?.('input:not([type=range]), textarea, select')) return;
      const heart = document.getElementById('t-heart');
      if (!heart) return;
      const was = heart.getAttribute('aria-pressed') === 'true';
      heart.click();
      cd.set({ said: was ? 'Heart taken away' : 'Loved' });
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, []);
}

function Transport() {
  const { sleeve, song, track, elsewhere, playing, note, volume, said } = useLive(cd), from = elsewhere ?? sleeve; // the record of what plays
  useLoveKey();
  return (
    <section className="transport" aria-label="Playback">
      <div className="now">
        <p><strong id="t-title">{song?.title}</strong><span id="t-note" role="status">{note || (elsewhere && song ? `From ${recordOf(elsewhere, song).title ?? elsewhere.title}` : sleeve?.kind === 'Mix' && song?.by)}</span></p>
        {from && song && <SongHeart id="t-heart" song={sung(from, song)} from={seenOn(from, song, !!elsewhere || track >= 0)} />}
      </div>
      <div className="keys">
        <ShuffleKey />
        <button id="prev" aria-label="Previous track" onClick={() => tell((e) => e.press('prev'))}><svg viewBox="0 0 32 32"><path d="M15.5 8.2v15.6L4.6 16zM27 8.2v15.6L16.1 16z" /></svg></button>
        <button id="play" aria-label={playing ? 'Pause' : 'Play'} onClick={() => tell((e) => e.press('play'))}><svg className="i-play" viewBox="0 0 32 32"><path d="M9 5.4v21.2L27 16z" /></svg><svg className="i-pause" viewBox="0 0 32 32"><path d="M8.5 6h5v20h-5zM18.5 6h5v20h-5z" /></svg></button>
        <button id="next" aria-label="Next track" onClick={() => tell((e) => e.press('next'))}><svg viewBox="0 0 32 32"><path d="M5 8.2v15.6L15.9 16zM16.5 8.2v15.6L27.4 16z" /></svg></button>
        <RepeatKey />
      </div>
      <div className="side">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.6V5.4L7.5 9.5z" /><path d="M15.5 9a4.3 4.3 0 010 6M18 6.5a8 8 0 010 11" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
        <input id="vol" type="range" min="0" max="1" step="0.01" value={volume} style={filled(volume)} aria-label="Volume" aria-valuetext={`${Math.round(volume * 100)}%`} onChange={(e) => tell((p) => p.volume(+e.target.value))} />
        <ToneKey />
        <MiniButton />
        <button id="eject" className="text-btn" onClick={() => tell((e) => e.press('eject'))}>Eject</button>
      </div>
      <Scrub />
      <div className="sr" role="status">{said}</div>
    </section>
  );
}

// The clock runs with every frame, so this writes to the page itself instead of rendering.
function Scrub() {
  const bar = useRef<HTMLInputElement>(null), now = useRef<HTMLOutputElement>(null), end = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    const el = bar.current!, say = (o: HTMLOutputElement | null, t: number) => { const s = time(t); if (o && o.textContent !== s) o.textContent = s; };
    const at = () => (+el.value / 1000) * clock.now.end, fill = () => el.style.setProperty('--f', `${+el.value / 10}%`);
    let holding = false;
    const show = () => {
      if (holding) return;
      const t = clock.now, v = String(t.end ? Math.round((t.now / t.end) * 1000) : 0);
      if (el.value !== v) { el.value = v; fill(); }
      say(now.current, t.now); say(end.current, t.end);
    };
    const hold = () => { holding = true; fill(); say(now.current, at()); };
    const release = () => { tell((e) => e.seek(at())); holding = false; };
    el.addEventListener('input', hold); el.addEventListener('change', release);
    const stop = clock.follow(show);
    return () => { stop(); el.removeEventListener('input', hold); el.removeEventListener('change', release); };
  }, []);
  return (
    <div className="scrub">
      <output id="t-now" ref={now}>0:00</output>
      <input id="seek" ref={bar} type="range" min="0" max="1000" defaultValue="0" aria-label="Position in track" />
      <output id="t-end" ref={end}>0:00</output>
    </div>
  );
}
