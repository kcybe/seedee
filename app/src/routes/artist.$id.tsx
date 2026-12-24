import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { Bones, Faces, Picture, Section, Some, Sorter, count } from '~/components/discs';
import { StartRadio } from '~/components/discovery';
import { getArtist } from '~/lib/api';
import { forMembers } from '~/lib/members';
import type { Artist, Disc } from '~/lib/types';
import { useCollection } from '~/lib/use';

const Waiting = () => <><header className="artist"><span className="portrait" /><h1 /></header><Bones n={6} /></>;

export const Route = createFileRoute('/artist/$id')({
  loader: async ({ params, ...page }) => { await forMembers(page); return getArtist({ id: params.id }); },
  pendingComponent: Waiting,
  component: () => { const a = Route.useLoaderData(); return <ArtistPage key={a.id} artist={a} />; },
});

const SORTS = {
  newest: (a: Disc, b: Disc) => (b.year ?? 0) - (a.year ?? 0),
  oldest: (a: Disc, b: Disc) => (a.year ?? 9999) - (b.year ?? 9999),
  title: (a: Disc, b: Disc) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base', numeric: true }),
};
type Sort = keyof typeof SORTS;
let last: Sort = 'newest'; // the next artist is sorted the same way

function ArtistPage({ artist: a }: { artist: Artist }) {
  const own = useCollection(), [sort, setSort] = useState<Sort>(last);
  const albums = a.discs.filter((d) => d.kind === 'Album').sort(SORTS[sort]), short = a.discs.filter((d) => d.kind !== 'Album').sort(SORTS[sort]);
  const mine = a.discs.filter((d) => own.find(d)).length, sub = (d: Disc) => [d.year, d.kind !== 'Album' && d.kind];
  return (
    <>
      <title>{`${a.name} · Seedee`}</title>
      <header className="artist">
        <Picture className="portrait" name={a.name} src={a.art} now />
        <div><h1>{a.name}</h1><p>{mine ? `${count(mine, 'disc')} in your collection` : count(albums.length || short.length, albums.length ? 'album' : 'single')}</p><StartRadio from={{ artist: a.id, name: a.name }} /></div>
        <Sorter label="Sort the records" options={{ newest: 'Newest', oldest: 'Oldest', title: 'A–Z' }} now={sort} pick={(s) => { last = s; setSort(s); }} />
      </header>
      <div>
        {albums.length > 0 && <Section title="Albums"><Some discs={albums} n={12} sub={sub} /></Section>}
        {short.length > 0 && <Section title="Singles and EPs"><Some discs={short} n={albums.length ? 6 : 12} sub={sub} /></Section>}
      </div>
      {a.related.length > 0 && <Section title="Fans also like"><Faces people={a.related} /></Section>}
    </>
  );
}
