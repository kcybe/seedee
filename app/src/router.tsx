import { createRouter } from '@tanstack/react-router';
import { Empty } from './components/discs';
import { Trouble } from './components/Trouble';
import { Collection } from './lib/collection';
import { routeTree } from './routeTree.gen';

export function makeRouter() {
  return createRouter({
    routeTree,
    context: { collection: new Collection() },
    defaultPendingMs: 60,
    defaultPendingMinMs: 0,
    defaultStaleTime: 10 * 60_000,
    defaultErrorComponent: Trouble,
    defaultNotFoundComponent: () => <Empty title="Nothing here" text="There is no page at this address." />,
    scrollRestoration: true,
    scrollToTopSelectors: ['#store'],
  });
}

declare module '@tanstack/react-router' { interface Register { router: ReturnType<typeof makeRouter> } }
