import { useRouterState } from '@tanstack/react-router';
import { idOf, leadOf, recordOf, starter } from '~/lib/collection';
import { useLive } from '~/lib/live';
import { link } from '~/lib/server';
import type { Album, Disc, Home, Track } from '~/lib/types';
import { useCollection } from '~/lib/use';
import { albumLink, artistLink } from './discs';

// What a page shows until the server has answered. No songs: a song out of the line has a copy of its record with it that holds that song alone, and it would be played from there as if that were all of it.
const face = ({ id, slug, title, artist, art, thumb, year, kind }: Disc): Disc => ({ id, slug, title, artist, art, thumb, year, kind });
// Which pages there are for what plays, as a link that can't open anything is worse than a name. What stands on the shelf has its page here. Another record's is the server's to give, but not a mix's
// or a burned disc's that has gone. The artist is found by their id, or by the name of a record in the store: somebody's own files can name anybody.
export function usePages() {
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
