import { createFileRoute, useLoaderData, useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';

// The shelf itself is in __root.tsx; at this address there is nothing over it.
export const Route = createFileRoute('/')({ component: Bare });

function Bare() {
  const router = useRouter();
  const { closed } = useLoaderData({ from: '__root__' });
  // ask for the front of the store before anyone does; the first time takes a few seconds
  useEffect(() => { if (closed) return; const t = setTimeout(() => router.preloadRoute({ to: '/store' }).catch(() => {}), 5000); return () => clearTimeout(t); }, [router, closed]);
  return <title>Seedee</title>;
}
