import { Outlet, createRootRouteWithContext, useRouter } from '@tanstack/react-router';
import { useEffect, useLayoutEffect } from 'react';
import { Burner } from '~/components/Burn';
import { Keys } from '~/components/Keys';
import { Queuer } from '~/components/Line';
import { Mini } from '~/components/Mini';
import { Sheet } from '~/components/Sheet';
import { Shelf } from '~/components/Shelf';
import { getHome } from '~/lib/api';
import type { Collection } from '~/lib/collection';
import { preferencesOf } from '~/lib/preferences';
import { link } from '~/lib/server';
import { useThere } from '~/lib/use';

export const Route = createRootRouteWithContext<{ collection: Collection }>()({
  // who is looking and what they own; asked again after signing in or out
  loader: async ({ context: { collection } }) => { const home = await getHome(); if (!collection.version) collection.fill(home); return home; }, // the first time, before any page asks what is on the shelf
  staleTime: Infinity,
  component: Room,
});

// The shelf stays where it is while pages come and go in the sheet over it, so the music plays on.
function Room() {
  const home = Route.useLoaderData(), { collection } = Route.useRouteContext(), router = useRouter();
  useThere('shown'); // and no longer only the picture of a room (lib/still.ts)
  useLayoutEffect(() => collection.fill(home), [collection, home]);
  useLayoutEffect(() => preferencesOf(home.user), [home]);
  useEffect(() => link.follow(() => { if (link.now.up) void router.invalidate(); }), [router]); // the server is back: everything it was needed for goes on
  return <><Shelf /><Sheet><Outlet /></Sheet><Burner /><Queuer /><Keys /><Mini /></>;
}
