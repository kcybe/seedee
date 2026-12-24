import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { Bones, Empty, Faces, OwnTile, PlayButton, Section, Some, Songs, artistAndYear, count } from '~/components/discs';
import { Trouble } from '~/components/Trouble';
import { getFound } from '~/lib/api';
import { idOf, type Fit } from '~/lib/collection';
import { useLive } from '~/lib/live';
import { forMembers } from '~/lib/members';
import { link } from '~/lib/server';
import type { Found } from '~/lib/types';
import { useCollection, useDiscs } from '~/lib/use';

// What the store finds is asked for once the page is there, and stays with it for whoever comes back.
interface Asked { found?: Found }
const PAUSE = 200; // somebody who goes on typing within this many ms isn't done yet

export const Route = createFileRoute('/search')({
  validateSearch: (s: Record<string, unknown>) => ({ q: String(s.q ?? '').trim().slice(0, 80) }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps: { q }, ...page }) => {
    await forMembers(page);
    if (!q) throw redirect({ to: '/store', replace: true });
    return { q, store: {} as Asked };
  },
  component: SearchPage,
});

// What there is of the store by now: what was found before stays until there is something newer.
function useStore(q: string, store: Asked, up: boolean) {
  const [last, setLast] = useState<{ of: Asked; is: Found | Error }>();
  useEffect(() => {
    if (!up || store.found) return;
    let on = true;
    const t = setTimeout(async () => {
      const is = await getFound(q).catch((e: Error) => e);
      if (!(is instanceof Error)) store.found = is;
      if (on) setLast({ of: store, is });
    }, PAUSE);
    return () => { on = false; clearTimeout(t); };
  }, [q, store, up]);
  const waiting = up && !store.found && last?.of !== store, is = store.found ?? last?.is;
  return { waiting, found: is instanceof Error ? undefined : is, trouble: waiting || store.found ? undefined : !up ? new Error() : is instanceof Error ? is : undefined };
}

function SearchPage() {
  const { q, store } = Route.useLoaderData(), router = useRouter(), { up } = useLive(link), collection = useCollection(), { waiting, found, trouble } = useStore(q, store, up);
  // Looked up once for what was typed: a disc that is added from this page stays where it was pressed.
  const fits = useMemo(() => collection.search(q), [collection, q]), mine = fits.filter((f) => collection.discs.includes(f.disc));
  const { artists = [], discs = [] } = trouble ? {} : found ?? {}, songs = discs.filter((d) => d.pick);
  const albums = discs.filter((d) => { const own = !d.pick && collection.find(d); return !d.pick && !(own && mine.some((f) => f.disc === own)); });
  const title = <title>{`${q} · Seedee`}</title>, nothing = !albums.length && !songs.length && !artists.length;
  if (!mine.length && !waiting && (trouble || nothing)) return <>{title}{trouble ? <Trouble error={trouble} reset={() => {}} /> : <Empty title={`Nothing for “${q}”`} text="Try the name of a song, an album or an artist." />}</>;
  const parts = [
    artists.length > 0 && <Section key="artists" title="Artists"><Faces people={artists} /></Section>,
    albums.length > 0 && <Section key={`albums ${q}`} title="Albums"><Some discs={albums} n={12} sub={artistAndYear} /></Section>,
    songs.length > 0 && <Section key="songs" title="Songs"><Songs discs={songs} /></Section>,
  ];
  return (
    <>
      {title}<h1 className="sr">{q}</h1>
      <p className="sr" role="status">{mine.length > 0 && `${count(mine.length, 'disc')} on your shelf`}</p>
      {mine.length > 0 && <Mine key={q} fits={mine} />}
      {(!nothing || waiting || trouble) && <div className="finds" aria-busy={(waiting && !nothing) || undefined}>
        {trouble ? <p>{up ? <>{trouble.message} <button className="text-btn" type="button" onClick={() => void router.invalidate()}>Try again</button></> : 'The store can’t be reached right now.'}</p> : nothing ? <Bones n={6} /> : discs[0]?.pick ? parts.reverse() : parts}
      </div>}
    </>
  );
}

// The discs that somebody has already. They are a step away: the page closes and the disc stands in front.
function Mine({ fits }: { fits: Fit[] }) {
  const { show } = useDiscs();
  return (
    <Section title="On your shelf">
      <Some discs={fits.map((f) => f.disc)} n={4} sub={artistAndYear} each={(d, i) => {
        const { disc, song } = fits[i]!, t = song === undefined ? undefined : disc.tracks[song];
        return <><OwnTile disc={d} sub={t ? () => [t.title, t.by ?? d.artist] : artistAndYear} to={{ to: '/', title: 'Show on the shelf', onClick: () => show(disc) }} /><PlayButton disc={disc} song={song} /></>;
      }} />
    </Section>
  );
}
