// The room of a profile as a small cube, cut open towards us. It is a picture that was drawn once, and only moves under a pointer. Pressed, it becomes the room
// (lib/lounge.ts, routes/people_.$handle.room.tsx).
import { Link } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, type PointerEvent } from 'react';
import { useLive } from '~/lib/live';
import { lounge, renew, stand, standing, tell } from '~/lib/lounge';
import type { Profile } from '~/lib/types';
import './lounge.css';

export function RoomCube({ of }: { of: Profile }) {
  const { at, ready, undrawn, trouble } = useLive(lounge), el = useRef<HTMLAnchorElement>(null), latest = useRef(of), was = useRef(at); latest.current = of;
  const none = undrawn || (trouble && !ready);
  useLayoutEffect(() => (el.current ? stand(latest.current, el.current) : undefined), [of.handle, none]);
  useEffect(() => { standing(of); renew(of); return () => standing(null); }, [of]);
  // Whoever comes back out of the room stands before its door.
  useEffect(() => { if (was.current === 'going' && at === 'page' && [document.body, document.getElementById('page')].includes(document.activeElement as HTMLElement)) el.current?.focus({ preventScroll: true }); was.current = at; }, [at]);
  if (none) return <p className="no-room">{undrawn ? 'This browser can’t draw rooms.' : 'The room can’t be shown just now.'}</p>;
  const lean = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; const b = el.current!.getBoundingClientRect(); tell((v) => v.touch(((e.clientX - b.left) / b.width) * 2 - 1, ((e.clientY - b.top) / b.height) * 2 - 1)); };
  const away = () => tell((v) => v.let());
  return (
    <Link
      className="room-cube" ref={el} to="/people/$handle/room" params={{ handle: of.handle }} state={{ cube: true }} draggable={false}
      aria-label={`${of.me ? 'Your room' : `${of.name}’s room`}${of.room ? '' : of.me ? '. It is empty.' : '. Nobody has furnished it yet.'}`} aria-busy={!ready || undefined}
      onPointerMove={lean} onPointerLeave={away} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) tell((v) => v.touch(0, 0)); }} onBlur={away}
    >
      <canvas aria-hidden="true" />
      {of.me && !of.room && <span aria-hidden="true">Decorate your room</span>}{/* a room says by itself that one can go in; only an empty one of one's own needs a word */}
    </Link>
  );
}
