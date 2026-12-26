// Somebody's room, all of the window. From the cube on their profile the way in is one flight, and this waits for the end of it: nothing on the page may change
// while it moves. Back is the same the other way round, and begins when the profile is there again.
import { createFileRoute, lazyRouteComponent, redirect } from '@tanstack/react-router';
import { getProfile } from '~/lib/api';
import { fly } from '~/lib/lounge';

const page = () => import('~/components/Lounge');

export const Route = createFileRoute('/people_/$handle/room')({
  loader: async ({ params: { handle }, parentMatchPromise, location, abortController: { signal } }) => {
    if (!(await parentMatchPromise).loaderData?.user) throw redirect({ to: '/sign-in', search: { next: location.href } });
    const there = page(), of = await fly(handle, signal) ?? await getProfile(handle);
    await there; return of;
  },
  pendingMs: Infinity,
  gcTime: 0, // whoever comes a second time flies again
  component: lazyRouteComponent(async () => { const { Lounge } = await page(); return { default: () => { const p = Route.useLoaderData(); return <Lounge key={p.handle} of={p} />; } }; }),
});
