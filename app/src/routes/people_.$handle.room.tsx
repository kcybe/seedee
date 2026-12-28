// Somebody's room. From the cube on their profile the way in is one flight, and this waits for the end of it: nothing on the page may change
// while it moves. Back is the same the other way round, and begins when the profile is there again.
import { createFileRoute, lazyRouteComponent, redirect } from '@tanstack/react-router';
import { Suspense, lazy } from 'react';
import { getHome, getProfile } from '~/lib/api';
import { useHome } from '~/lib/home';
import { fly } from '~/lib/lounge';

const Home = lazy(() => import('~/components/Home').then((m) => ({ default: m.Home })));
const page = () => import('~/components/Lounge');

export const Route = createFileRoute('/people_/$handle/room')({
  loader: async ({ params: { handle }, parentMatchPromise, location, abortController: { signal } }) => {
    const user = (await parentMatchPromise).loaderData?.user;
    if (!user) throw redirect({ to: '/sign-in', search: { next: location.href } });
    const there = page(), of = await fly(handle, signal) ?? await getProfile(handle).catch((e: Error) => e);
    // One's own from before it was changed, as people.$handle.tsx has it
    if (handle === user.handle && of instanceof Error) { const now = (await getHome()).user?.handle; if (now && now !== handle) throw redirect({ to: '/people/$handle/room', params: { handle: now }, replace: true }); }
    if (of instanceof Error) throw of;
    await there; return of;
  },
  pendingMs: Infinity,
  gcTime: 0, // whoever comes a second time flies again
  component: lazyRouteComponent(async () => { const { Lounge } = await page(); return { default: () => { const p = Route.useLoaderData(), start = useHome() && p.me; /* one's own is the same room, whichever way somebody came */ return start ? <Suspense><Home of={p} /></Suspense> : <Lounge key={p.me ? 'me' : `@${p.handle}`} of={p} />; } }; }),
});
