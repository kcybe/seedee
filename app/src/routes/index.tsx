import { createFileRoute, useLoaderData, useRouter } from '@tanstack/react-router';
import { Suspense, lazy, useEffect, useState } from 'react';
import { getProfile } from '~/lib/api';
import { useHome, useMark, without } from '~/lib/home';
import { mineAt } from '~/lib/mine';
import type { Room } from '~/lib/types';
import { useCollection } from '~/lib/use';

const Home = lazy(() => import('~/components/Home').then((m) => ({ default: m.Home })));

// The page Seedee starts with: the shelf, or one's own room for whoever chose that (lib/home.ts).
export const Route = createFileRoute('/')({ component: Start });

function Start() { return useHome() ? <Own /> : <Bare />; }

/** The shelf itself is in __root.tsx; where it shows there is nothing over it. */
export function Bare() {
  const router = useRouter();
  const { closed } = useLoaderData({ from: '__root__' });
  // ask for the front of the store before anyone does; the first time takes a few seconds
  useEffect(() => { if (closed) return; const t = setTimeout(() => router.preloadRoute({ to: '/store' }).catch(() => {}), 5000); return () => clearTimeout(t); }, [router, closed]);
  return <title>Seedee</title>;
}

// The server says what the room is like together with what is on the shelf, so nothing more is asked for. Only right after somebody chose this, and of a server that is older than
// this app, it isn't there yet. A room that nobody can say anything about is not shown as if it were empty: whoever furnished that would lose the one they have.
function Own() {
  const { user, room: said } = useLoaderData({ from: '__root__' }), [asked, setAsked] = useState<{ of: string; room: Room | null }>(), handle = user?.handle, room = said !== undefined ? said : asked?.of === handle ? asked?.room : undefined, own = useCollection();
  useMark();
  useEffect(() => { if (said !== undefined) return; let on = true; if (!handle) return void without('trouble'); getProfile(handle).then((p) => on && setAsked({ of: handle, room: p.room }), () => on && without('trouble')); return () => { on = false; }; }, [said === undefined, handle]);
  return <><Bare />{user && room !== undefined && <Suspense><Home key={handle} of={mineAt(user, own, room)} /></Suspense>}</>;
}
