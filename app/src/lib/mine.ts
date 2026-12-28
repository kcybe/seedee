// One's own profile as far as a room needs it, made of what is here already: so the room somebody starts with waits for nothing, and is there without the server.
import { idOf, type Collection } from './collection';
import { isWritten } from '../../../server/app/services/cd.js';
import { MIX_ID } from '../../../server/app/services/ids.js';
import type { Profile, Room, User } from './types';

let last: { n: number; user: User; room: Room | null; is: Profile } | null = null;
export function mineAt(user: User, own: Collection, room: Room | null): Profile {
  if (last?.n === own.version && last.user === user && last.room === room) return last.is;
  const shelf = own.discs.filter((a) => !isWritten(a) && !MIX_ID.test(idOf(a))).sort((a, b) => (a.at ?? 0) - (b.at ?? 0)); // as the server has them (profileOf in people.ts), in whichever order the shelf is
  const is: Profile = { handle: user.handle!, name: user.name, picture: user.picture ?? null, line: '', discs: shelf.length, me: true, seen: false, since: user.since, room, shelf, burned: [] };
  last = { n: own.version, user, room, is }; return is;
}
