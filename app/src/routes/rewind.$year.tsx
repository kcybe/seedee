import { Link, createFileRoute, notFound, redirect, useCanGoBack, useNavigate, useRouter } from '@tanstack/react-router';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Empty, Jewel, Job, Picture } from '~/components/discs';
import { Story, type Leaf } from '~/components/Story';
import { getRewind } from '~/lib/api';
import { drawCard, saveCard } from '~/lib/card';
import { idOf } from '~/lib/collection';
import { inkFor } from '~/lib/colour';
import { settle } from '~/lib/listening';
import { at, isApp } from '~/lib/server';
import { dayAndMonth, long, say, times } from '~/lib/spans';
import type { Disc, Lead, Rewind } from '~/lib/types';
import { useDiscs } from '~/lib/use';

export const Route = createFileRoute('/rewind/$year')({
  loader: async ({ params: { year }, parentMatchPromise, location }) => {
    if (!(await parentMatchPromise).loaderData?.user) throw redirect({ to: '/sign-in', search: { next: location.href } });
    if (!/^20\d\d$/.test(year)) throw notFound();
    await settle();
    return getRewind(year);
  },
  staleTime: 0, gcTime: 0,
  component: RewindPage,
});

function RewindPage() {
  const r = Route.useLoaderData(), router = useRouter(), navigate = useNavigate(), back = useCanGoBack(), title = <title>{`${r.year} Rewind · Seedee`}</title>;
  if (!r.enough) return <>{title}<Empty title={`There isn’t enough of ${r.year}`} text={`A Rewind takes about five hours of music.${r.ms >= 60_000 ? ` You listened for ${long(r.ms)}.` : ''}`}><Link className="cta" to="/replay" search={{ by: 'year' }}>Open Replay</Link></Empty></>;
  const leave = () => { if (back) router.history.back(); else void navigate({ to: '/replay', search: { by: 'year', on: `${r.year}-01-01` }, replace: true }); };
  return <>{title}<Story label={`Your ${r.year} Rewind`} leaves={leavesOf(r).map((l) => ({ ...l, ink: inkFor(l.room) }))} leave={leave} /></>;
}

// ---------- the pages ----------
// A long name is set smaller, so that it stays a few lines.
const sizeOf = (text: string) => (text.length < 9 ? 1 : text.length < 15 ? 0.84 : text.length < 26 ? 0.66 : text.length < 48 ? 0.5 : 0.36);
const Words = ({ over, big, under, children }: { over?: string; big: string; under?: string; children?: ReactNode }) => <div className="words"><p>{over ?? '\u00a0'}</p><h2 style={{ '--size': sizeOf(big) } as CSSProperties}>{big}</h2>{under && <p>{under}</p>}{children}</div>;
const Sight = ({ is = '', children }: { is?: string; children: ReactNode }) => <div className={`sight ${is}`} aria-hidden="true">{children}</div>;
const Face = ({ who }: { who: Lead }) => <Picture className="portrait" name={who.name} src={at(`/api/face?${new URLSearchParams(who.id ? { id: who.id } : { name: who.name })}`)} now />;
const by = (who: Lead) => (d: Disc) => (who.id ? d.lead?.id === who.id : d.lead?.name === who.name);

// A page has the colour of what it is about. Most can have another one, and do when it is next to them already.
type Draft = Omit<Leaf, 'ink' | 'room'> & { rooms: string[] };
const apart = (a: string, b?: string) => !b || [1, 3, 5].reduce((n, i) => n + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0) > 90;
function painted(drafts: Draft[]): Omit<Leaf, 'ink'>[] {
  let was: string | undefined;
  return drafts.map(({ rooms, ...leaf }, i) => {
    const next = drafts[i + 1]?.rooms, sure = next?.length === 1 ? next[0] : undefined;
    was = rooms.find((c) => apart(c, was) && apart(c, sure)) ?? rooms.find((c) => apart(c, was)) ?? rooms[0]!;
    return { ...leaf, room: was };
  });
}

function leavesOf(r: Rewind): Omit<Leaf, 'ink'>[] {
  const { discs, first, day, fresh, month } = r, [artist] = r.artists, [song] = r.songs, [record] = discs, best = r.months.indexOf(Math.max(...r.months));
  const any = discs.map((d) => d.room), inMonth = (n: number) => say(`${r.year}-${String(n + 1).padStart(2, '0')}-15`, { month: 'long' });
  const days = r.ms / 864e5, more = r.before === null ? 0 : r.ms - r.before;
  const leaves: (Draft | null | undefined | false)[] = [
    { key: 'year', rooms: [record!.room, ...any], view: <><Shelf discs={discs.slice(0, 7)} /><div className="words"><p>{r.over ? 'Your year in music' : 'Your year so far'}</p><h2>{r.year}</h2></div></> },
    first && { key: 'first', rooms: [first.song.room], view: <><Words over={`On ${dayAndMonth(first.on)} it began with`} big={first.song.pick!.title} under={first.song.artist} /><Sight><Jewel disc={first.song} big /></Sight></> },
    { key: 'hours', rooms: any, view: <><Words over="You listened for" big={r.ms < 36e5 * 100 ? long(r.ms) : `${Math.round(r.ms / 36e5).toLocaleString('en')} hours`} under={more >= 36e5 ? `${long(more, 10)} more than the year before` : days >= 1 ? `That is ${times(Math.floor(days), 'day')} and ${days >= 2 ? 'nights' : 'night'} of music` : times(r.plays, 'play')} /><Sight is="disc"><span className="cd" /></Sight></> },
    month && { key: 'month', rooms: [month.room], view: <><Words over="Your month was" big={inMonth(best)} under={`${long(r.months[best]!, 10)}, a lot of it ${month.title}`} /><Sight is="chart"><Months months={r.months} best={best} /></Sight></> },
    day && day.discs.length > 0 && { key: 'day', rooms: [...day.discs.map((d) => d.room), ...any], view: <><Words over={`You couldn’t stop on ${say(day.on, { weekday: 'long' })}`} big={dayAndMonth(day.on)} under={`${long(day.ms)} in one day`} /><Sight is="fan">{day.discs.map((d) => <Jewel key={idOf(d)} disc={d} big />)}</Sight></> },
    artist && { key: 'artist', rooms: [...discs.filter(by(artist)).map((d) => d.room), ...any], view: <><Words over="You heard nobody more than" big={artist.name} under={`${long(artist.ms, 10)}, ${times(artist.plays, 'play')}`} /><Sight><Face who={artist} /></Sight></> },
    fresh && { key: 'fresh', rooms: [fresh.room, ...any], view: <><Words over={`On ${dayAndMonth(fresh.since)} you first heard`} big={fresh.name} under={`And then ${times(fresh.plays - 1, 'more time')}`} /><Sight><Face who={fresh} /></Sight></> },
    { key: 'song', rooms: [song!.room, ...any], view: <><Words over={`${times(song!.plays, 'time')} you played`} big={song!.pick!.title} under={song!.artist} /><Sight is="label"><span className="cd" /><Picture className="cover" name={song!.title} src={song!.art ?? (song!.slug && `/art/${song!.slug}.jpg`)} now /></Sight></> },
    { key: 'record', rooms: [record!.room], view: <><Words over="The record of your year" big={record!.title} under={`${record!.artist}, ${long(record!.ms, 10)}`}><PlayIt disc={record!} /></Words><Sight><Jewel disc={record!} big /></Sight></> },
    { key: 'card', rooms: any, view: <Card rewind={r} /> },
  ];
  return painted(leaves.filter((l) => !!l));
}

function PlayIt({ disc }: { disc: Disc }) {
  const { play } = useDiscs(), [trouble, setTrouble] = useState('');
  return <><Job className="cta" job={() => play(disc).catch((e: Error) => setTrouble(e.message))}>Play disc</Job>{trouble && <p role="alert">{trouble}</p>}</>;
}

// The record of the year in front, the next ones at its sides.
function Shelf({ discs }: { discs: Disc[] }) {
  return <div className="shelf" aria-hidden="true">{discs.map((d, i) => { const side = !i ? 0 : i % 2 ? 1 : -1; return <span key={idOf(d)} style={{ '--side': side, '--d': side * Math.ceil(i / 2), '--far': Math.min(1, i), zIndex: -i } as CSSProperties}><Jewel disc={d} big /></span>; })}</div>;
}
function Months({ months, best }: { months: number[]; best: number }) {
  return <ol className="months">{months.map((ms, i) => <li key={i} data-best={i === best ? '' : undefined} style={{ '--h': ms / months[best]!, '--i': i } as CSSProperties}><i /><small>{say(`2026-${String(i + 1).padStart(2, '0')}-15`, { month: 'narrow' })}</small></li>)}</ol>;
}

function Card({ rewind: r }: { rewind: Rewind }) {
  const canvas = useRef<HTMLCanvasElement>(null), [drawn, setDrawn] = useState(false), [trouble, setTrouble] = useState('');
  useEffect(() => { void drawCard(canvas.current!, r, inkFor(r.discs[0]!.room)).then(() => setDrawn(true)); }, [r]);
  return (
    <>
      <div className="words">
        <h2>That was {r.year}{r.over ? '' : ' so far'}</h2><p>Keep it, or show somebody.</p>
        <Job className="cta" disabled={!drawn} job={() => saveCard(canvas.current!, r.year, isApp || matchMedia('(pointer: coarse)').matches).then(() => setTrouble(''), (e: Error) => setTrouble(e.message))}>Save picture</Job>
        <p role="alert" hidden={!trouble}>{trouble}</p>
      </div>
      <div className="sight card"><canvas ref={canvas} role="img" aria-label={`${r.year}: ${long(r.ms)}. Artists: ${r.artists.map((a) => a.name).join(', ')}. Songs: ${r.songs.map((s) => s.pick!.title).join(', ')}.`} /></div>
    </>
  );
}
