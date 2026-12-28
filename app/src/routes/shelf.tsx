import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { stepBack } from '~/lib/back';
import { Bare } from './index';

// The shelf, for whoever starts in their room. For everybody else it is at "/".
export const Route = createFileRoute('/shelf')({
  loader: async ({ parentMatchPromise }) => { if (!(await parentMatchPromise).loaderData?.user?.preferences.startInRoom) throw redirect({ to: '/', replace: true }); },
  staleTime: 0,
  component: Page,
});

// Here the shelf is a page one came to, so there is a step back out of it. While a disc plays, Escape brings the shelf first, as everywhere.
function Page() {
  const router = useRouter();
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && document.body.dataset.view === 'browse' && !document.querySelector('dialog[open], :popover-open, [role=menu]')) stepBack(router); };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); // before the player, which is at the shelf by the time it's done with the key
  }, [router]);
  return <Bare />;
}
