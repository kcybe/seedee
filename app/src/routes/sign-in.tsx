import { createFileRoute, redirect } from '@tanstack/react-router';
import { AuthForm, errand } from '~/components/AuthForm';

export const Route = createFileRoute('/sign-in')({
  validateSearch: errand,
  loader: async ({ cause, parentMatchPromise, location }) => {
    const home = (await parentMatchPromise).loaderData;
    if (cause !== 'stay' && home?.user) throw redirect({ to: '/settings' });
    if (home?.server.fresh) throw redirect({ to: '/sign-up', search: errand(location.search as Record<string, unknown>), replace: true }); // nobody has an account here yet
  },
  staleTime: Infinity,
  component: () => <AuthForm />,
});
