// The parts the store's pages are made of.
import { Link, type LinkProps } from '@tanstack/react-router';
import { memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from 'react';
import type { From } from '~/lib/api';
import { faceOf, idOf, type Sung } from '~/lib/collection';
import { followServer, offlineOf, refreshDownloads, type Offline } from '~/lib/downloads';
import { at, isHere, link } from '~/lib/server';
import { useNear } from '~/lib/near';
import type { Album, Disc, Lead, Person } from '~/lib/types';
import { say, useDiscs, useOwn, useSource, useUser } from '~/lib/use';
import { isLovedDisc } from '../../../server/app/services/cd.js';
import { AddToDisc } from './Burn';
import { Mark, useAway } from './Device';
import { QueueButton } from './Line';
import { More, found, menuOf, type Thing } from './More';
import { Burned, SongRadio } from './discovery';
import { Check, Heart as Shape, Minus, Play, Plus } from './icons';

declare module '@tanstack/react-router' { interface HistoryState { disc?: Disc; cube?: true; find?: true } }

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const artistLink = (a: Lead): LinkProps => (a.id ? { to: '/artist/$id', params: { id: a.id } } : { to: '/artist', search: { name: a.name } });
// The page opens with the cover and title of the tile that was pressed.
export const albumLink = (d: Disc): LinkProps => ({ to: '/album/$id', params: { id: idOf(d) }, search: d.pick ? { song: d.pick.id } : {}, state: { disc: d } });
// Without the server the small cover will do on the page of a disc that isn't here: those are kept for the whole shelf.
const coverOf = (d: Disc, big: boolean) => (big && !(d.art && d.thumb && !isHere(d.art) && !link.now.up) ? d.art : d.thumb ?? d.art) ?? (d.slug ? `/art/${d.slug}.jpg` : null);

// A picture over the first letter of its name, which shows until the picture is there or if it never is.
export function Picture({ className, name, src, now = false }: { className: string; name: string; src?: string | null; now?: boolean }) {
  return <span className={className} aria-hidden="true">{[...name.replace(/^the /i, '')][0]?.toUpperCase()}{src && <Arriving key={src} src={src} now={now} />}</span>;
}
const seen = new Set<string>(); // the pictures that came once: when a tile comes back near the window, its cover is there with it and doesn't fade in anew
export function Arriving({ src: address, now }: { src: string; now: boolean }) {
  const src = useSource(address), again = useRef(seen.has(address)).current, [state, setState] = useState<'coming' | 'here' | 'gone'>(again ? 'here' : 'coming');
  const look = useCallback((img: HTMLImageElement) => {
    if (src && !img.hasAttribute('src')) img.src = src; // React does all this twice while developing
    if (img.complete && img.naturalWidth) setState('here'); // it may have come before the scripts
    // One that was never scrolled to goes on waiting for that, and in Chromium the whole page it was on stays in memory with it.
    return () => { if (!img.complete) img.removeAttribute('src'); };
  }, [src]);
  return state === 'gone' || !src ? null : <img ref={look} src={src} alt="" decoding="async" loading={now || again ? 'eager' : 'lazy'} className={state === 'here' ? 'here' : undefined} onLoad={() => { seen.add(address); setState('here'); }} onError={() => setState('gone')} />;
}
export const Jewel = ({ disc, big = false }: { disc: Disc; big?: boolean }) => <span className="case"><span className="cd" /><span className="shell">{disc.kind === 'Mix' ? <Burned disc={disc} big={big} /> : <Picture className="cover" name={disc.title} src={coverOf(disc, big)} now={big} />}</span></span>;

export const Section = ({ title, children }: { title: string; children: ReactNode }) => <section><h2>{title}</h2>{children}</section>;
export const Empty = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => <div className="empty"><h1>{title}</h1><p>{text}</p>{children}</div>;
export const Bones = ({ n }: { n: number }) => <ul className="grid waiting" aria-hidden="true">{Array.from({ length: n }, (_, i) => <li key={i}><span className="case"><span className="shell" /></span><i /><i /></li>)}</ul>;

/** `id`: the name under which how far it was scrolled is remembered, for a page that asks for that. There can be hundreds in such a row, and of those far from the window only the name is there (lib/near.ts). */
export function Faces<P extends Lead | Person>({ people, sub, id }: { people: P[]; sub?(a: P): string; id?: string }) {
  const keys = useMemo(() => (id ? people.map((a) => a.id ?? a.name) : []), [people, id]), { list, near } = useNear(keys, true);
  return (
    <ul className="faces" data-scroll-restoration-id={id} {...list}>
      {people.map((a, i) => near(i) ? <Face key={a.id ?? a.name} of={a} sub={sub?.(a)} /> : <li key={a.id ?? a.name} className="face afar">{a.name}</li>)}
    </ul>
  );
}
const Face = memo(function Face({ of: a, sub }: { of: Lead | Person; sub?: string }) { return <li data-key={a.id ?? a.name}><Link className="face" {...artistLink(a)}><Picture className="portrait" name={a.name} src={('art' in a && a.art) || at(faceOf(a))} /><span>{a.name}</span>{sub && <small>{sub}</small>}</Link></li>; });

type Sub = (d: Disc) => (string | number | null | undefined | false)[];
export const artistAndYear: Sub = (d) => [d.artist, d.year];
const line = (parts: ReturnType<Sub>) => parts.filter(Boolean).join(' · ');

/** `own`: a small tick after its line says that one has it. */
export const Tile = ({ disc, sub, own = false }: { disc: Disc; sub: Sub; own?: boolean }) => <Link className="tile" {...albumLink(disc)}><Jewel disc={disc} /><strong>{disc.title}</strong><span className={own ? 'with' : undefined}>{own ? <><span>{line(sub(disc))}</span><i role="img" aria-label="In your collection" title="In your collection"><Check /></i></> : line(sub(disc))}</span></Link>;

// `each`: a tile and its button that are something else than the way to its page and into the collection. `of`: what its menu is about, if not the disc.
interface Tiles { discs: Disc[]; sub: Sub; each?(d: Disc, i: number): ReactNode; of?(d: Disc, i: number): Thing }
/** `aside`: the button of each stands beside its name, and not over its cover. `go`: gets what leads to the one with that id. */
export function Grid({ discs, sub, owned = false, aside = false, each, of = (disc) => ({ disc, paged: true }), go: way }: Tiles & { owned?: boolean; aside?: boolean; go?: Ref<(id: string) => void> }) {
  const { go, list, many, beside, tall, near } = useNear(useMemo(() => discs.map(idOf), [discs]));
  useImperativeHandle(way, () => go, [go]); useEffect(() => { if (owned) void refreshDownloads(); }, [owned]);
  const tile = (d: Disc, i: number) => { const Its = owned ? Own : Found, at = { 'data-key': idOf(d), ...(many && { 'aria-posinset': i + 1, 'aria-setsize': discs.length }) }; return each ? <li key={idOf(d)} ref={menuOf(of(d, i))} {...at}>{each(d, i)}{!aside && <More of={of(d, i)} mouse />}</li> : <Its key={idOf(d)} disc={d} sub={sub} {...at} />; };
  // Of hundreds only those near the window are there (lib/near.ts), and each row of the others is one line with their names. Until it is known how many stand in a row, a few will do.
  const names = useMemo(() => Array.from({ length: many && beside ? Math.ceil(discs.length / beside) : 0 }, (_, r) => <li key={r} className="afar" role="presentation">{discs.slice(r * beside, (r + 1) * beside).map((d) => `${d.title}, ${line(sub(d))}`).join('. ')}</li>), [discs, sub, many, beside]);
  const rows = names.map((name, r) => near(r) ? discs.slice(r * beside, (r + 1) * beside).map((d, i) => tile(d, r * beside + i)) : name).flat();
  return <ul className={aside ? 'grid aside' : 'grid'} style={{ '--n': beside, '--tall': `${tall}px` } as React.CSSProperties} {...list}>{rows.length ? rows : (many ? discs.slice(0, 14) : discs).map(tile)}</ul>;
}
// One that may not be in the collection. `fresh`: it was put there just now, and until the pointer or the focus comes to it anew its button says that this worked, and not yet that it can go again.
const Found = memo(function Found({ disc, sub, ...at }: { disc: Disc; sub: Sub }) {
  const own = useOwn((all) => !!all.find(disc)), [fresh, setFresh] = useState(false), anew = () => { if (own) setFresh(false); };
  return <li className="adds" ref={menuOf({ disc, paged: true })} {...at} onPointerEnter={anew} onFocus={anew}><Tile disc={disc} sub={sub} own={own} /><AddButton disc={disc} own={own} fresh={fresh} pressed={() => setFresh(!own)} /><More of={{ disc, paged: true }} mouse /></li>;
});
// There can be hundreds, so each is drawn again only when something about it is another. What it says itself can be written over (`edits`).
const Own = memo(function Own({ disc, sub, ...at }: { disc: Disc; sub: Sub }) { useOwn((own) => own.edits); return <li ref={menuOf({ disc, paged: true })} {...at}><OwnTile disc={disc} sub={sub} /><PlayButton disc={disc} /><More of={{ disc, paged: true }} mouse /></li>; });
export function OwnTile({ disc, sub, to = albumLink(disc) }: { disc: Disc; sub: Sub; to?: LinkProps & Pick<React.ComponentProps<'a'>, 'onClick' | 'title'> }) {
  const note = useNote(disc), loved = useOwn((own) => own.isFavourite(disc));
  return <Link className="tile" data-away={useAway(disc) || undefined} {...to}><Jewel disc={disc} /><strong className={loved ? 'with' : undefined}>{loved ? <><span>{disc.title}</span><i role="img" aria-label="Favourite"><Shape /></i></> : disc.title}</strong><span><Mark disc={disc} />{note || line(sub(disc))}</span></Link>;
}
// How it is on the server takes the place of the artist while there is something to say about that.
const NOTES: Record<Offline['is'], (o: Offline) => string> = {
  waiting: () => 'Waiting to be saved', saving: (o) => `Saving ${o.n} of ${o.of}`, saved: () => '',
  partly: (o) => `${o.n} of ${o.of} saved`, failed: () => 'Couldn’t be saved', not: () => '',
};
function useNote(disc: Disc) { const read = () => { const o = offlineOf(disc); return o ? NOTES[o.is](o) : ''; }; return useSyncExternalStore(followServer, read, read); }
// The first few, and a button for the rest.
export function Some({ discs, n, ...how }: Tiles & { n: number }) {
  const [all, setAll] = useState(discs.length <= n + 2);
  return <><Grid discs={all ? discs : discs.slice(0, n)} {...how} />{!all && <button className="more" type="button" onClick={(e) => { const box = e.currentTarget.parentElement!; setAll(true); requestAnimationFrame(() => box.querySelector<HTMLElement>(`[data-key="${CSS.escape(idOf(discs[n]!))}"] .tile`)?.focus({ preventScroll: true })); }}>Show all {discs.length}</button>}</>;
}
export function Songs({ discs, sub = (d) => [d.artist, d.title] }: { discs: Disc[]; sub?: Sub }) {
  const { play } = useDiscs();
  return (
    <ul className="songs">
      {discs.map((d) => (
        <li key={`${idOf(d)} ${d.pick!.id}`} ref={menuOf(found(d))}>
          <Link {...albumLink(d)}><Picture className="cover" name={d.title} src={d.art} /><span><strong>{d.pick!.title}</strong><span>{line(sub(d))}</span></span></Link>
          <SongHeart song={{ by: d.artist, title: d.pick!.title, yt: [d.pick!.id] }} from={{ disc: idOf(d), song: d.pick!.id, title: d.pick!.title }} />
          <QueueButton disc={d} song={d.pick} name={d.pick!.title} />
          <AddToDisc from={{ disc: idOf(d), song: d.pick!.id, title: d.pick!.title }} />
          <SongRadio from={{ song: d.pick!.id, title: d.pick!.title, artist: d.artist }} />
          <Job className="dot" aria-label={`Play ${d.pick!.title} by ${d.artist}`} title="Play" job={() => play(d, d.pick)}><Play /></Job>
          <More of={found(d)} />
        </li>
      ))}
    </ul>
  );
}
export function Sorter<K extends string>({ label, options, now, pick }: { label: string; options: Record<K, string>; now: K; pick(k: K): void }) {
  return <div className="sorter" role="group" aria-label={label}>{(Object.entries(options) as [K, string][]).map(([k, text]) => <button key={k} type="button" aria-pressed={k === now} onClick={() => pick(k)}>{text}</button>)}</div>;
}

// A button whose work takes a moment. What goes wrong is said at the bottom of the page.
export function Job({ job, children, ...props }: Omit<React.ComponentProps<'button'>, 'onClick'> & { job(): Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  return <button type="button" {...props} aria-busy={busy || undefined} onClick={async () => { setBusy(true); try { await job(); } catch (e) { say((e as Error).message); } finally { setBusy(false); } }}>{children}</button>;
}
// `song`: the number of the one to begin with, if it isn't the first that somebody is after.
export function PlayButton({ disc, song }: { disc: Disc | Album; song?: number }) {
  const { play } = useDiscs(), name = song !== undefined && 'tracks' in disc && disc.tracks[song]?.title;
  return <Job className="dot play" aria-label={name ? `Play ${name} from ${disc.title}` : `Play ${disc.title}`} title="Play" job={() => play(disc, song === undefined ? null : { at: song })}><Play /></Job>;
}
/** Whether somebody loves a disc. It shows at once, and goes back if the server doesn't take it. */
export function Heart({ disc }: { disc: Disc }) {
  const { love } = useDiscs(), on = useOwn((own) => own.isFavourite(disc)), [pressed, setPressed] = useState(false);
  if (isLovedDisc(disc)) return null; // it is there for the hearts of its songs, and has none of its own
  return <button className="heart" type="button" aria-label="Favourite" aria-pressed={on} data-beat={(on && pressed) || undefined} onClick={() => { setPressed(true); love(disc, !on).catch((e: Error) => say(e.message)); }}><Shape /></button>;
}
/** The heart of a song, in its row or beside what plays. `from` is where it is seen, which is all the server is told. Only for those with an account. */
export function SongHeart({ song, from, id }: { song: Sung; from: From; id?: string }) {
  const { loveSong } = useDiscs(), user = useUser(), on = useOwn((own) => own.isLoved(song)), [pressed, setPressed] = useState('');
  if (!user) return null;
  return <button className="love" id={id} type="button" aria-label={`Love ${song.title}`} title={on ? 'Take the heart away' : 'Love this song'} aria-pressed={on} data-beat={(on && pressed === from.song) || undefined} onClick={() => { setPressed(from.song); loveSong(song, from, !on).catch((e: Error) => say(e.message)); }}><Shape /></button>;
}
function AddButton({ disc, own, fresh, pressed }: { disc: Disc; own: boolean; fresh: boolean; pressed(): void }) {
  const { toggle } = useDiscs();
  return <Job className="dot keep" aria-pressed={own} data-fresh={fresh || undefined} aria-label={own ? `Remove ${disc.title} from your collection` : `Add ${disc.title} to your collection`} title={!own ? 'Add to collection' : fresh ? 'In your collection' : 'Remove from collection'} job={() => { pressed(); return toggle(disc); }}><Plus /><Check /><Minus /></Job>;
}
