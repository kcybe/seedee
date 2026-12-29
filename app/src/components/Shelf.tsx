// The room: the canvas with the shelf and the player on it, and the controls around them.
import { Link, useRouter, useRouterState, type LinkProps } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SHOWS, idOf, leadOf, recordOf, seenOn, starter, sung } from '~/lib/collection';
import { followDownloads, useOffline, type Offline } from '~/lib/downloads';
import { canPlay, followKept, useHere } from '~/lib/keeping';
import { covered, isShelf, useHome } from '~/lib/home';
import { listenFor } from '~/lib/listening';
import { followRadio } from '~/lib/radio';
import { isApp, link } from '~/lib/server';
import { cd, greet, startEngine, tell, type Scan } from '~/lib/player';
import { useLive } from '~/lib/live';
import type { Album, Disc, Home, Track } from '~/lib/types';
import { PANES, usePane } from '~/lib/pane';
import { say, useCollection, useSource, useUser } from '~/lib/use';
import { AddToDisc } from './Burn';
import { Heart, Picture, SongHeart, albumLink, artistLink } from './discs';
import { Keep } from './discovery';
import { Line, QueueButton } from './Line';
import { Cube, Glass, Head, Left, Right, Wordmark } from './icons';
import { Lyrics } from './Lyrics';
import { Me } from './Me';
import { RepeatKey, ShuffleKey } from './Modes';
import { Panes } from './Panes';
import { Pixels, openPixels } from './Pixels';
import { Playing } from './Playing';
import { MiniButton } from './Mini';
import { Scrub } from './Scrub';
import { Shut } from './Shut';
import { Note, openSearch } from './Sheet';
import { Sign, Slider } from './Slider';
import { Slip } from './Update';
import { View } from './View';

// What a page shows until the server has answered. No songs: a song out of the line has a copy of its record with it that holds that song alone, and it would be played from there as if that were all of it.
const face = ({ id, slug, title, artist, art, thumb, year, kind }: Disc): Disc => ({ id, slug, title, artist, art, thumb, year, kind });
// Which pages there are for what plays, as a link that can't open anything is worse than a name. What stands on the shelf has its page here. Another record's is the server's to give, but not a mix's
// or a burned disc's that has gone. The artist is found by their id, or by the name of a record in the store: somebody's own files can name anybody.
function usePages() {
  const collection = useCollection(), { up } = useLive(link), asks = useRouterState({ select: (s) => !(s.matches[0]?.loaderData as Home | undefined)?.closed }) && up;
  const record = (d: Disc) => { const id = d.id ?? d.slug; return id && (collection.shelf.some((a) => idOf(a) === id) || starter.some((a) => a.slug === id) || (asks && d.kind !== 'Mix')) ? albumLink(face(d)) : null; };
  return {
    record,
    /** The record a song is from, wherever it is heard. */
    from(a: Album, t: Track) { const { id, title = '', art } = recordOf(a, t); return id ? record(a.kind === 'Mix' ? { id, title, art, artist: t.by ?? '' } : a) : null; },
    artist(a: Album) { const lead = leadOf(a); return asks && a.kind !== 'Mix' && a.kind !== 'Video' && (lead.id || !a.id?.startsWith('own:')) ? artistLink(lead) : null; },
    by: (t: Track) => (asks && t.byId ? artistLink({ id: t.byId, name: t.by! }) : null),
  };
}
const Way = ({ to, children }: { to: LinkProps | null; children: ReactNode }) => (to ? <Link className="way" {...to}>{children}</Link> : children);

const metaLine = (a: Album) => (a.year ? `${a.artist}, ${a.year}` : a.artist);
const filled = (part: number) => ({ '--f': `${part * 100}%` }) as CSSProperties;

export function Shelf() {
  const canvas = useRef<HTMLCanvasElement>(null), router = useRouter(), collection = useCollection(), user = useUser(), id = user?.id, room = useHome(), path = useRouterState({ select: (s) => s.location.pathname }), bare = isShelf(path, room);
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
      {(bare || !room) && <>{/* whoever starts in their room has these there (Home.tsx) */}
        <Top />
        <Browse />
        {isApp && <Slip />}
        <Sign />
        <Sleeve />
        <Transport />
      </>}
      <Pixels />
      {bare && <Note id="room-note" className="room-note" />}
    </>
  );
}

function Top() {
  const router = useRouter(), user = useUser(), room = useHome(), { show } = useCollection().view;
  return (
    <header className="top">
      <div className="lead"><h1 className="mark"><Wordmark /></h1>{user ? <View /> : <div className="opener"><button type="button" aria-haspopup="dialog" onClick={openPixels}>Pixels</button></div> /* who has an account finds it with the looks */}</div>
      <button className="text-btn back" id="back" onClick={() => tell((e) => e.toShelf())}><Left />{SHOWS[user ? show : 'all']}</button>
      <Playing />
      <nav className="top-right" aria-label="Main">
        {user?.handle && (room ? <Link className="text-btn room-btn" to="/" aria-label="Your room" title="Your room"><Cube /><span>Room</span></Link> : <Link className="text-btn room-btn" to="/people/$handle/room" params={{ handle: user.handle }} aria-label="Your room" title="Your room"><Cube /><span>Room</span></Link>)}
        <Link className="text-btn" to="/collection">Collection</Link>
        <Link className="text-btn" to="/store">Store</Link>
        <button className="text-btn search-btn" id="search-open" aria-label="Search" title="Search (/)" onClick={() => openSearch(router)}><Glass /></button>
        {user
          ? <Me />
          : <Link className="text-btn search-btn" to="/sign-in" aria-label="Sign in" title="Sign in"><Head /></Link>}
      </nav>
    </header>
  );
}

/** `home`: in the room somebody starts with, where another button leads back to the player. `cover`: with a small one beside the title, where the disc itself is too far away to be seen. */
export function Browse({ home = false, cover = false }) {
  const { front, first, last, loaded, playing, undrawn } = useLive(cd), own = useCollection();
  useHere(front);
  if (undrawn) return <Undrawn />;
  const away = !!front && loaded !== front && !canPlay(front);
  return (
    <section className="browse" id="browse" tabIndex={-1} aria-label="Choose a disc">
      {front ? (
        <>
          {cover && <Picture key={`cover ${idOf(front)}`} className="cover" name={front.title} src={front.art} />}
          <div className="title swap" id="b-disc" key={idOf(front)}>
            <h2 id="b-title">{front.title.replace(/(\w{2}\.)(?=\S)/g, '$1\u200b') /* LONG.LIVE.A$AP may wrap after a dot */}</h2>
            <div className="maker"><p id="b-artist">{metaLine(front)}</p><Heart disc={front} /></div>
            {away && <p className="away-note">Not on this device</p>}
            <Keep disc={front} />
          </div>
          <div className="pick" id="pick">
            <Slider front={front} />
            <button className="round" id="left" aria-label="Previous disc" disabled={first} onClick={() => tell((e) => e.move(-1))}><Left /></button>
            <button className="cta" id="load" data-away={away || undefined} onClick={() => tell((e) => (home && loaded === front ? e.press('play') : e.load()))}>{loaded !== front ? 'Play disc' : !home ? 'Back to player' : playing ? 'Pause' : 'Play'}</button>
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

export function Sleeve() {
  const { sleeve: a, track, song, elsewhere, scans } = useLive(cd), list = useRef<HTMLOListElement>(null), pane = usePane();
  const pages = usePages(); // which follows the collection: a burned disc can be changed while it is in the player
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
        <h2 id="s-title">{a && <Way to={pages.record(a)}>{a.title}</Way>}</h2>
        <div className="maker"><p id="s-artist">{a && <><Way to={pages.artist(a)}>{a.artist}</Way>{a.year ? `, ${a.year}` : ''}</>}</p>{a && <Heart key={idOf(a)} disc={a} />}</div>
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
        <div>{src && <ScanImage id="scan-full" src={src} alt={`${name} of ${of?.title}`} />}<Shut id="scan-close" shut={close} /></div>
        <figcaption id="scan-caption">{name && `${name}, ${of?.title} by ${of?.artist}`}</figcaption>
      </figure>
    </dialog>
  );
}

// L hearts what plays, and takes the heart away again. It goes through the button, which says what goes wrong.
function useLoveKey() {
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'l' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.body.dataset.view !== 'playing' || covered() || (e.target as Element).closest?.('input:not([type=range]), textarea, select')) return;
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

export function Transport({ children }: { children?: ReactNode }) {
  const { sleeve, song, track, elsewhere, playing, note, volume, said } = useLive(cd), from = elsewhere ?? sleeve, pages = usePages(); // the record of what plays
  useLoveKey();
  return (
    <section className="transport" aria-label="Playback">
      <div className="now">
        <p><strong id="t-title">{from && song && <Way to={pages.from(from, song)}>{song.title}</Way>}</strong><span id="t-note" role="status">{note || (elsewhere && song ? <>From <Way to={pages.from(elsewhere, song) ?? pages.record(elsewhere)}>{recordOf(elsewhere, song).title ?? elsewhere.title}</Way></> : sleeve?.kind === 'Mix' && song?.by && <Way to={pages.by(song)}>{song.by}</Way>)}</span></p>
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
        {children}
        <MiniButton />
        <button id="eject" className="text-btn" onClick={() => tell((e) => e.press('eject'))}>Eject</button>
      </div>
      <Scrub id="seek" now="t-now" end="t-end" />
      <div className="sr" role="status">{said}</div>
    </section>
  );
}
