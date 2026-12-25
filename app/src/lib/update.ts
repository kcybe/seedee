// New versions of the desktop app (app/src-tauri/src/update.rs does the work): when to look, what was found, and what
// somebody said about it. Looking by itself never says that it failed, and nothing here ever stops the music.
import { Channel, invoke } from '@tauri-apps/api/core';
import { chosenHere, chooseHere } from './desktop';
import { Live } from './live';

/** `itself`: it takes the place of this one. `package`: the system’s packages have it. `stuck`: Seedee may not write where it is. `none`: this copy has no releases to look at. */
interface Standing { version: string; way: 'itself' | 'package' | 'stuck' | 'none'; page: string; ready: string | null; failed: { version: string; why: string } | null }
interface Found { version: string; notes: string }
interface State extends Standing { found: Found | null; looks: boolean; got: { done: number; total: number } | null; trouble: string; aside: string }
/** `ready` goes in when Seedee is next opened. `got`: how much of `found` is here, while it is fetched. `aside`: what isn’t to be shown on the shelf for now. */
export const update = new Live<State>({ version: '', way: 'none', page: '', ready: null, failed: null, found: null, looks: true, got: null, trouble: '', aside: '' });

const MINUTE = 6e4, DAY = 864e5, WEEK = 7 * DAY;
const told = (e: unknown) => (typeof e === 'string' ? e : (e as Error).message) || 'Something went wrong. Try again.';

/** What the shelf has to say, if anything. */
export function slip({ found, ready, failed, got, trouble, aside }: State): 'got' | 'failed' | 'ready' | 'found' | null {
  if (got || trouble) return 'got';
  if (failed) return 'failed';
  if (found && found.version !== ready && found.version !== aside) return 'found';
  return ready && ready !== aside ? 'ready' : null;
}

let looked = 0;
async function look() {
  looked = Date.now();
  const found = await invoke<Found | null>('look_for_update');
  update.set({ found });
  return found;
}
/** By itself: a minute after the start, so that it is in nobody’s way, and then once a day. */
async function lookQuietly() {
  if (!update.now.looks || update.now.got || Date.now() - looked < DAY) return;
  const found = await look().catch(() => null), { later } = chosenHere(), { aside } = update.now;
  if (found) update.set({ aside: later?.version === found.version && Date.now() < later.until ? found.version : aside === found.version ? '' : aside });
}
/** Because somebody asked. Throws what to tell them. */
export async function lookNow() { try { return await look(); } catch (e) { throw new Error(told(e)); } }

export async function setLooks(looks: boolean) { chooseHere({ looks }); update.set({ looks }); if (looks) void lookQuietly(); }

export async function fetchIt() {
  const { found } = update.now;
  if (!found || update.now.got) return;
  update.set({ got: { done: 0, total: 0 }, trouble: '', failed: null });
  const progress = new Channel<{ done: number; total: number }>();
  progress.onmessage = (got) => { if (update.now.got) update.set({ got }); };
  try { await invoke('fetch_update', { progress }); update.set({ got: null, ready: found.version, aside: '' }); }
  catch (e) { update.set({ got: null, trouble: told(e) }); }
}
export const restartNow = () => invoke<void>('restart_into_update');

/** Not now. What was found comes back in a week, or when there is something newer; what is ready goes in all the same. */
export function putAside() {
  const what = slip(update.now), { found, ready } = update.now;
  if (what === 'failed') return update.set({ failed: null });
  if (what === 'ready') return update.set({ aside: ready! });
  if (found) { chooseHere({ later: { version: found.version, until: Date.now() + WEEK } }); update.set({ aside: found.version, trouble: '' }); }
}

export async function watchForUpdates() {
  update.set({ looks: chosenHere().looks !== false });
  const standing = await invoke<Standing | null>('update_standing').catch(() => null);
  if (!standing) return;
  update.set(standing);
  if (standing.failed) {
    // told this once. The same version isn’t offered again before somebody asks, or a newer one is out.
    chooseHere({ later: { version: standing.failed.version, until: Number.MAX_SAFE_INTEGER } });
    void invoke('update_told').catch(() => {});
  }
  if (standing.way === 'none') return;
  setTimeout(lookQuietly, MINUTE); setInterval(lookQuietly, 60 * MINUTE); // every hour whether it is a day ago, as a computer that sleeps doesn’t count
}
