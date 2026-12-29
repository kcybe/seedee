import { Link, createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Bones, Empty, Faces, Grid, OwnTile, PlayButton, Section, Some, Songs, Sorter, Tile, artistAndYear, count } from '~/components/discs';
import { firstFound, seeking } from '~/components/Recent';
import { Trouble } from '~/components/Trouble';
import { getFound, getPeople } from '~/lib/api';
import { loose, type Fit } from '~/lib/collection';
import { useLive } from '~/lib/live';
import { forMembers } from '~/lib/members';
import { link } from '~/lib/server';
import type { Around, Disc, Found } from '~/lib/types';
import { useCollection, useDiscs, useOthers } from '~/lib/use';
import { isBurned } from '../../../server/app/services/cd.js';

// What the store finds is asked for once the page is there, and stays with it for whoever comes back. So are the people, whose rows are only fetched with them.
type Others = Around & { Persons: typeof import('~/components/people').Persons };
interface Asked { found?: Found; others?: Others }
const rows = () => (innerWidth <= 760 ? 6 : 2 * Math.floor((Math.min(innerWidth * .932, 1240) + 26) / 204)); // of albums: two full ones, or three on a phone
const PAUSE = 200; // somebody who goes on typing within this many ms isn't done yet

// What can be looked at by itself. Without one of them a few of each are shown.
const KINDS = { songs: 'Songs', albums: 'Albums', artists: 'Artists', burned: 'Burned discs', people: 'People' };
export type Only = keyof typeof KINDS;
const many = (k: Only) => KINDS[k].toLowerCase();

export const Route = createFileRoute('/search')({
  validateSearch: (s: Record<string, unknown>): { q: string; only?: Only } => ({ q: String(s.q ?? '').trim().slice(0, 80), ...(Object.hasOwn(KINDS, String(s.only)) && { only: s.only as Only }) }),
  loaderDeps: ({ search: { q } }) => ({ q }),
  loader: async ({ deps: { q }, ...page }) => {
    await forMembers(page);
    if (!q) throw redirect({ to: '/store', replace: true });
    return { q, asked: {} as Asked };
  },
  component: SearchPage,
});

const askStore = (q: string) => getFound(q), askPeople = async (q: string): Promise<Others> => { const [found, { Persons }] = await Promise.all([getPeople(q), import('~/components/people')]); return { ...found, Persons }; };

// What there is of one of the two by now: what was found before stays until there is something newer.
function useAsked<K extends keyof Asked>(q: string, asked: Asked, what: K, on: boolean, ask: (q: string) => Promise<NonNullable<Asked[K]>>) {
  const [last, setLast] = useState<{ of: Asked; is: NonNullable<Asked[K]> | Error }>();
  useEffect(() => {
    if (!on || asked[what]) return;
    let here = true;
    const t = setTimeout(async () => {
      const is = await ask(q).catch((e: Error) => e);
      if (!(is instanceof Error)) asked[what] = is;
      if (here) setLast({ of: asked, is });
    }, PAUSE);
    return () => { here = false; clearTimeout(t); };
  }, [q, asked, what, on, ask]);
  const waiting = on && !asked[what] && last?.of !== asked, is = asked[what] ?? last?.is;
  return { waiting, found: is instanceof Error ? undefined : is as Asked[K], trouble: waiting || asked[what] ? undefined : !on ? new Error() : is instanceof Error ? is : undefined };
}

function SearchPage() {
  const { q, asked } = Route.useLoaderData(), { only } = Route.useSearch(), router = useRouter(), navigate = useNavigate(), others = useOthers(), { up } = useLive(link), collection = useCollection();
  const { waiting, found, trouble } = useAsked(q, asked, 'found', up, askStore), around = useAsked(q, asked, 'others', up && others, askPeople);
  // Looked up once for what was typed: a disc that is added from this page stays where it was pressed.
  const fits = useMemo(() => collection.search(q), [collection, q]), mine = fits.filter((f) => collection.discs.includes(f.disc)), burned = mine.filter((f) => isBurned(f.disc));
  const { artists = [], discs = [] } = trouble ? {} : found ?? {}, songs = discs.filter((d) => d.pick);
  const albums = discs.filter((d) => { const own = !d.pick && collection.find(d); return !d.pick && !(own && mine.some((f) => f.disc === own)); });
  // The store and the people come in together, or what is above would push the rest down. If the people can't be asked, or this server knows none, everything else is as it was.
  const { people = [], burned: theirs = [], Persons } = (!waiting || found || only === 'people') && around.found || {} as Partial<Others>;
  const n: Record<Only, number> = { songs: songs.length, albums: albums.length, artists: artists.length, burned: burned.length + theirs.length, people: people.length };
  const kinds = (Object.keys(KINDS) as Only[]).filter((k) => n[k] || k === only), nothing = !songs.length && !albums.length && !artists.length && !theirs.length && !people.length, busy = waiting || around.waiting;
  // The mine that belong to what is looked at. The burned ones are with the others' then.
  const shelf = !only ? mine : only === 'songs' ? mine.filter((f) => f.song !== undefined) : only === 'albums' ? mine.filter((f) => f.song === undefined && f.disc.kind !== 'Mix') : [];

  // Enter opens the first one, as soon as that is what was typed for: what is on the shelf is, and what the store said to the letters before isn't. With nothing there it changes nothing.
  const { enter } = useLive(seeking);
  useEffect(() => {
    if (!enter || enter.slice(0, 80) !== q || (busy && !shelf.length)) return;
    const first = firstFound(), field = document.getElementById('find'); seeking.set({ enter: '' });
    if (first && document.activeElement === field) { field!.blur(); first.click(); }
  });

  const title = <title>{`${q} · Seedee`}</title>, choose = (k: Only | 'all') => void navigate({ to: '/search', search: { q, ...(k !== 'all' && { only: k }) }, state: true, replace: true });
  if (!mine.length && !busy && !only && nothing) return <>{title}{trouble ? <Trouble error={trouble} reset={() => {}} /> : <Empty title={`Nothing for “${q}”`} text={others ? 'Try the name of a song, an album, an artist or a person.' : 'Try the name of a song, an album or an artist.'} />}</>;

  // A few of a kind, and a way to all of them.
  const few = <T,>(k: Only, all: T[], most: number, show: (some: T[]) => ReactNode) => {
    const cut = !only && all.length > most;
    return all.length > 0 && (!only || only === k) && <Section key={k} title={KINDS[k]}>{show(cut ? all.slice(0, most) : all)}{cut && <Link className="more" to="/search" search={{ q, only: k }} state replace>All {n[k]} {many(k)}</Link>}</Section>;
  };
  const whose = (d: Disc) => [d.of ? `by \u2068${d.of.name}\u2069` : 'Yours', d.artist]; // a <bdi> in letters: a name in the other direction leaves the rest where it is
  const music = [
    few('artists', artists, only ? 99 : 20, (some) => <div className={only ? 'crowd' : undefined}><Faces people={some} /></div>),
    few('albums', albums, rows(), (some) => <Grid key={q} discs={some} sub={artistAndYear} />),
    few('songs', songs, 6, (some) => <Songs discs={some} />),
  ];
  if (discs[0]?.pick) music.reverse();
  const persons = Persons && few('people', people, 6, (some) => <Persons people={some} />), typed = loose(q.replace(/^@/, '')), first = people.some((p) => p.handle === q.toLowerCase().replace(/^@/, '') || `${loose(p.name)} `.includes(`${typed} `)); // they come first for all of a name of theirs, such as the first one
  const parts = [first && persons, ...music, few('burned', only ? [...burned.map((f): Disc => f.disc), ...theirs] : theirs, 6, (some) => <Grid discs={some} sub={whose} each={(d) => <><Tile disc={d} sub={whose} /><PlayButton disc={d} /></>} />), !first && persons];
  const some = parts.some(Boolean);
  return (
    <>
      {title}<h1 className="sr">{q}</h1>
      <p className="sr" role="status">{mine.length > 0 && `${count(mine.length, 'disc')} on your shelf`}</p>
      <Kinds kinds={kinds} only={only} busy={busy} choose={choose} />
      {shelf.length > 0 && <Mine key={`${q} ${only}`} fits={shelf} n={only ? 12 : 4} />}
      {(some || busy || trouble || only) && <div className="finds" aria-busy={(busy && some) || undefined}>
        {trouble && only !== 'people' && <p>{up ? <>{trouble.message} <button className="text-btn" type="button" onClick={() => void router.invalidate()}>Try again</button></> : 'The store can’t be reached right now.'}</p>}
        {some ? parts : busy ? <Bones n={6} /> : !trouble && only && !shelf.length && <p>No {many(only)} for “{q}”</p>}
      </div>}
    </>
  );
}

// One kind by itself. The row keeps its place while the answer is on its way, so that nothing under it moves once there is something to choose from.
function Kinds({ kinds, only, busy, choose }: { kinds: Only[]; only?: Only; busy: boolean; choose(k: Only | 'all'): void }) {
  const row = useRef<HTMLDivElement>(null), was = useRef(only), some = kinds.length > 1 || !!only;
  useEffect(() => {
    const now = row.current?.querySelector<HTMLElement>('[aria-pressed=true]');
    now?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (was.current !== only && document.activeElement === document.body) now?.focus({ preventScroll: true }); // what was pressed for it is gone
    was.current = only;
  }, [only, kinds.length]);
  if (!some && !busy) return null;
  return <div className="kinds" ref={row}>{some && <Sorter label="What to show" options={{ all: 'All', ...Object.fromEntries(kinds.map((k) => [k, KINDS[k]])) } as Record<Only | 'all', string>} now={only ?? 'all'} pick={choose} />}</div>;
}

// The discs that somebody has already. They are a step away: the page closes and the disc stands in front.
function Mine({ fits, n }: { fits: Fit[]; n: number }) {
  const { show } = useDiscs();
  return (
    <Section title="On your shelf">
      <Some discs={fits.map((f) => f.disc)} n={n} sub={artistAndYear} of={(disc, i) => { const { song } = fits[i]!; return { disc, paged: true, ...(song !== undefined && { song: fits[i]!.disc.tracks[song], n: song }) }; }} each={(d, i) => {
        const { disc, song } = fits[i]!, t = song === undefined ? undefined : disc.tracks[song];
        return <><OwnTile disc={d} sub={t ? () => [t.title, t.by ?? d.artist] : artistAndYear} to={{ to: '/', title: 'Show on the shelf', onClick: () => show(disc) }} /><PlayButton disc={disc} song={song} /></>;
      }} />
    </Section>
  );
}
