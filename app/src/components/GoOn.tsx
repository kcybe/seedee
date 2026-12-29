// Where a disc goes on if it is played as a whole (lib/place.ts), for the buttons that do that.
import { whose } from '~/lib/kept.ts';
import { useLive } from '~/lib/live';
import { seePlace } from '~/lib/place';
import { cd } from '~/lib/player';
import { server } from '~/lib/server';
import type { Album } from '~/lib/types';
import { useUser } from '~/lib/use';

export interface Left { n: number; at: number; title: string }
/** None for the disc in the player, which is somewhere already. A place comes and goes only with that, so there is nothing else to follow. */
export function useGoOn(a: Album | null): Left | null {
  const { loaded } = useLive(cd), user = useUser(), left = a && user && a !== loaded && !a.radio ? seePlace(whose(server.place, user), a) : null;
  return left && { n: left.n, at: left.at, title: a!.tracks[left.n]!.title };
}
/** What such a button says beside its *Go on*. */
export function goingOn({ n, at, title }: Left) {
  const time = `${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')}`;
  return { title: `Song ${n + 1}, ${time}`, 'aria-label': `Go on with song ${n + 1}, ${title}, at ${time}` };
}
