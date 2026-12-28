import { createFileRoute, redirect } from '@tanstack/react-router';
import { AuthForm, errand } from '~/components/AuthForm';

export const Route = createFileRoute('/sign-up')({
  validateSearch: errand,
  loader: async ({ cause, parentMatchPromise }) => {
    const home = (await parentMatchPromise).loaderData;
    if (cause !== 'stay' && home?.user) throw redirect({ to: '/settings' });
  },
  staleTime: Infinity,
  component: () => <AuthForm fresh />,
});
