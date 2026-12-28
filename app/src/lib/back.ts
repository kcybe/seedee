// One step back. The arrow in the bar, Escape and a phone's own Back all do this, so that they can't differ.
import type { AnyRouter } from '@tanstack/react-router';
import { userIn } from './use';

const within: (() => void)[] = []; let left: unknown;
/** Something is open inside the page, and a step back only shuts that, or first what was opened in it. Gives what ends it. */
export function inside(out: () => void) { within.push(out); return () => { const at = within.lastIndexOf(out); if (at >= 0) within.splice(at, 1); }; }

/** Out of what is open inside the page, or else to the page somebody came from. Who came from none, as the address was opened by itself, gets to where Seedee starts, and out of a room to whose it is. */
export function stepBack(router: AnyRouter): void {
  if (within.length) return within.at(-1)!();
  const { history } = router, now = history.location, at = location.href;
  if (left === now || now.pathname === '/') return; // that step is on its way, and a second one could lead out of Seedee
  left = now;
  if (now.state.__TSR_index) { // kept with the history, so also after a reload
    // After signing in, or throwing a disc away, the same page is there more than once in a row, and that would look as if nothing had happened. Nor is there anything to do at the form
    // for who is signed in. The next step waits until everybody has heard of this one.
    const done = history.subscribe(() => { done(); if (location.href === at || (/^\/sign-(in|up)$/.test(location.pathname) && userIn(router.state))) queueMicrotask(() => stepBack(router)); });
    return history.back();
  }
  const [, handle] = /^\/people\/([^/]+)\/room$/.exec(now.pathname) ?? [];
  void router.navigate(handle ? { to: '/people/$handle', params: { handle: decodeURIComponent(handle) }, replace: true } : { to: '/', replace: true }); // in its place, or Back would lead here again
}
