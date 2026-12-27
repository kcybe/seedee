import { createFileRoute, lazyRouteComponent, redirect } from '@tanstack/react-router';
import { former, getHome, getProfile } from '~/lib/api';

const page = () => import('~/components/people'); // most who open the app don't come here, so it is fetched when somebody does

export const Route = createFileRoute('/people/$handle')({
  loader: async ({ params: { handle }, parentMatchPromise, location }) => {
    const user = (await parentMatchPromise).loaderData?.user;
    if (!user) throw redirect({ to: '/sign-in', search: { next: location.href } });
    const [of] = await Promise.all([getProfile(handle).catch((e: Error) => e), page()]);
    // One's own from before it was changed on another device, which nobody has now, or somebody else. Or from before it was changed here, unless somebody else has it now.
    if (handle === user.handle ? !('me' in of && of.me) : of instanceof Error && former.get(handle) === user.id) { const now = (await getHome()).user?.handle; if (now && now !== handle) throw redirect({ to: '/people/$handle', params: { handle: now }, replace: true }); }
    if (of instanceof Error) throw of;
    return of;
  },
  staleTime: 0, // a shelf changes, and so does who may be seen
  component: lazyRouteComponent(async () => { const { PersonPage } = await page(); return { default: () => { const p = Route.useLoaderData(); return <PersonPage key={p.me ? 'me' : `@${p.handle}`} of={p} />; } }; }),
});
