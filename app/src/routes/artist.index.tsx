import { createFileRoute, redirect } from '@tanstack/react-router';
import { getArtist } from '~/lib/api';
import { forMembers } from '~/lib/members';

// Somebody we only know by name; their page is at their id.
export const Route = createFileRoute('/artist/')({
  validateSearch: (s: Record<string, unknown>) => ({ name: String(s.name ?? '').trim().slice(0, 160) }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps: { name }, ...page }) => {
    await forMembers(page);
    if (!name) throw redirect({ to: '/store', replace: true });
    throw redirect({ to: '/artist/$id', params: { id: (await getArtist({ name })).id }, replace: true });
  },
});
