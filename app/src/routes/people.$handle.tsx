import { createFileRoute, lazyRouteComponent, redirect } from '@tanstack/react-router';
import { getProfile } from '~/lib/api';

const page = () => import('~/components/people'); // most who open the app don't come here, so it is fetched when somebody does

export const Route = createFileRoute('/people/$handle')({
  loader: async ({ params: { handle }, parentMatchPromise, location }) => {
    if (!(await parentMatchPromise).loaderData?.user) throw redirect({ to: '/sign-in', search: { next: location.href } });
    return (await Promise.all([getProfile(handle), page()]))[0];
  },
  staleTime: 0, // a shelf changes, and so does who may be seen
  component: lazyRouteComponent(async () => { const { PersonPage } = await page(); return { default: () => { const p = Route.useLoaderData(); return <PersonPage key={p.handle} of={p} />; } }; }),
});
