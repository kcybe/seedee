import { redirect } from '@tanstack/react-router';
import type { Home } from './types';

// For the loader of a page that needs an account, on a server that belongs to somebody.
export async function forMembers({ parentMatchPromise, location }: { parentMatchPromise: Promise<{ loaderData?: Home }>; location: { href: string } }) {
  if ((await parentMatchPromise).loaderData?.closed) throw redirect({ to: '/sign-in', search: { next: location.href } });
}
