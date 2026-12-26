// The room of a profile as a small cube, cut open at the front. Pressed, it becomes the room.
import type { Profile } from '~/lib/types';

export function RoomCube({ of }: { of: Profile }) {
  return <div className="room-cube" aria-label={`The room of ${of.name}`} />;
}
