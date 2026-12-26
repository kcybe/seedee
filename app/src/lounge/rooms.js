// The furnished rooms to begin with. They are written as any lounge is (doc.js), but for the records: `ledge` says how many stand on it, and frames
// have none. `begin` puts somebody's own there.
import { ROOMS as first } from './rooms/first.js';
import { ROOMS as classic } from './rooms/classic.js';
import { ROOMS as modern } from './rooms/modern.js';
import { ROOMS as loud } from './rooms/loud.js';

const { empty, ...furnished } = first;
export const ROOMS = { ...furnished, ...classic, ...modern, ...loud, empty };
// `ids`: the records of whoever moves in, those they'd rather show first.
export function begin(name, ids) {
  const { room } = ROOMS[name], doc = structuredClone(room); let n = 0;
  doc.ledge = ids.slice(0, room.ledge);
  for (const t of doc.wall) if (t.is === 'frame') t.disc = ids[(room.ledge + n++) % (ids.length || 1)] ?? null;
  return doc;
}
