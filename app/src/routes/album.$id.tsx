import { Await, Link, createFileRoute, useRouterState } from '@tanstack/react-router';
import { Suspense, useRef, useState } from 'react';
import { AddToDisc, Changing, roomLeft } from '~/components/Burn';
import { Whereabouts } from '~/components/Device';
import { Heart, Jewel, Job, Section, Some, SongHeart, artistLink, count } from '~/components/discs';
import { Origin, SongRadio, StartRadio, songRadio } from '~/components/discovery';
import { goingOn, useGoOn } from '~/components/GoOn';
import { Anew } from '~/components/icons';
import { QueueButton } from '~/components/Line';
import { More, menuOf } from '~/components/More';
import { getAlbum, getArtist } from '~/lib/api';
import { idOf, leadOf, seenOn, starter, sung, trackOf } from '~/lib/collection';
import { forMembers } from '~/lib/members';
import type { Album, Disc } from '~/lib/types';
import { isBurned, isWritten } from '../../../server/app/services/cd.js';
import { useCollection, useDiscs } from '~/lib/use';

export const Route = createFileRoute('/album/$id')({
  validateSearch: (s: Record<string, unknown>): { song?: string } => (typeof s.song === 'string' ? { song: s.song } : {}),
  loader: async ({ params: { id }, context, location, parentMatchPromise }) => {
    const seen = location.state.disc, here = () => context.collection.shelf.find((d) => idOf(d) === id) ?? starter.find((d) => d.slug === id);
    if (!here()) await forMembers({ parentMatchPromise, location }); // then it is also known what is on the shelf
    const album = here() ?? await getAlbum(id, seen), lead = leadOf(album);
    // comes in below the album when it is there
    const more = album.kind === 'Video' || album.kind === 'Mix' || (await parentMatchPromise).loaderData?.closed ? Promise.resolve([]) : getArtist(lead)
      .then(({ discs }) => discs.filter((d) => d.kind === 'Album' && d.id !== id && d.title !== album.title), () => []);
    return { album, more };
  },
  pendingComponent: () => {
    const seen = useRouterState({ select: (s) => s.location.state.disc });
    return <Page album={seen ?? { title: '', artist: '' }} />;
  },
  component: AlbumPage,
});

function AlbumPage() {
  const { album, more } = Route.useLoaderData(), { song } = Route.useSearch(), seen = useRouterState({ select: (s) => s.location.state.disc });
  useCollection(); // a burned disc can be renamed while its page is up
  const title = seen?.pick?.id === song ? seen?.pick?.title : undefined;
  return (
    <>
      <title>{`${album.title} · Seedee`}</title>
      <Page album={album} at={song && album.tracks.length ? trackOf(album, { id: song, title }) : -1} />
      <div>
        <Suspense>
          <Await promise={more}>{(discs) => discs.length > 0 && <Section title={`More by ${leadOf(album).name}`}><Some key={idOf(album)} discs={discs} n={6} sub={(d) => [d.year]} /></Section>}</Await>
        </Suspense>
      </div>
    </>
  );
}

const time = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const long = (ms: number) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr ${m % 60} min`; };

// Also what shows while the tracks are on their way: then there is a cover and a title at most.
function Page({ album: a, at = -1 }: { album: Disc & Partial<Pick<Album, 'tracks'>>; at?: number }) {
  const { play, toggle } = useDiscs(), main = useRef<HTMLButtonElement>(null), own = useCollection().find(a), tracks = a.tracks ?? [], total = tracks.reduce((s, t) => s + t.ms, 0), mix = a.kind === 'Mix';
  const left = useGoOn(at < 0 ? own ?? null : null);
  // one that somebody burned themselves: it is changed here, and it isn't taken off the shelf but thrown away
  const burned = isBurned(a), [changed, setChanged] = useState(''), changing = !!own && changed === a.id;
  const other = useRef<HTMLButtonElement>(null), add = () => toggle(a).finally(() => (other.current ?? main.current)?.focus()); // what was pressed is gone, and the other one of the two may have come
  return (
    <article className="album">
      <Jewel disc={a} big />
      <div>
        <h1>{a.title}</h1>
        <p className="by">{a.of ? <>Burned by <Link to="/people/$handle" params={{ handle: a.of.handle }}><bdi>{a.of.name}</bdi></Link></> : a.kind === 'Video' || a.kind === 'Mix' ? a.artist : <Link {...artistLink(leadOf(a))}>{a.artist}</Link>}</p>
        <p className="facts">{[a.year, tracks.length > 0 && count(tracks.length, 'song'), total > 0 && long(total), burned && !a.of && roomLeft(tracks)].filter(Boolean).join(' · ')}</p>
        <div className="buttons" hidden={!a.tracks}>
          <Job className="cta" ref={main} job={() => play(a, at >= 0 ? { at } : null)} {...(left && goingOn(left))}>{at >= 0 ? 'Play song' : left ? 'Go on' : 'Play disc'}</Job>
          {left && <Job className="dot anew" aria-label="Play from the start" title="Play from the start" job={() => play(a, { at: 0 })}><Anew /></Job>}
          {!own && !isWritten(a) && <Job className="cta quiet" ref={other} job={add}>Add to collection</Job>}
          {burned && own && <button type="button" className="cta quiet" onClick={() => setChanged(changing ? '' : a.id!)}>{changing ? 'Finish changing' : 'Change disc'}</button>}
          {!mix && tracks.length > 0 && <StartRadio from={at >= 0 ? songRadio(tracks[at], a.artist) : { disc: idOf(a) }} />}
          <Heart key={idOf(a)} disc={a} />
          <QueueButton disc={a} name={a.title} />
        </div>
        {own && <Whereabouts disc={own}>{!isWritten(a) && <Job className="text-btn" job={add}>Remove from collection</Job>}</Whereabouts>}
        {changing ? <Changing disc={own} /> : <ol className={mix ? 'list mix' : 'list'}>
          {tracks.map((t, n) => <li key={n} ref={menuOf({ disc: a, song: t, n, paged: true })}>{mix && <Origin mix={a as Album} track={t} />}<Job title="Play from here" aria-current={n === at} job={() => play(a, { at: n })}><i>{n + 1}</i><span>{t.title}{mix && <small>{t.by}</small>}</span></Job><QueueButton disc={a} song={{ at: n }} name={t.title} /><AddToDisc from={{ disc: idOf(a), song: t.yt[0], title: t.title }} /><SongRadio from={{ song: t.yt[0], title: t.title, artist: t.by ?? a.artist }} /><SongHeart song={sung(a, t)} from={seenOn(a as Album, t)} /><More of={{ disc: a, song: t, n, paged: true }} />{t.ms > 0 && <time>{time(t.ms)}</time>}</li>)}
        </ol>}
      </div>
    </article>
  );
}
