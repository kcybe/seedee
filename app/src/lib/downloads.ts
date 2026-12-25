// Which discs are saved for offline listening, as the server last said. It is asked when discs come and go
// and when a page shows them, and then again and again for as long as something is being saved.
import { getDownloads } from './api';
import { idOf, type Collection } from './collection';
import { Live, useLive } from './live';
import type { Disc, DownloadJob, DownloadState } from './types';

const NOTHING: DownloadState = { on: false, jobs: {}, local: {} };
const downloads = new Live(NOTHING), underWay = (job?: DownloadJob) => job?.status === 'queued' || job?.status === 'downloading';
let following = false, asked = 0, misses = 0, timer: ReturnType<typeof setTimeout> | undefined;

export async function refreshDownloads() {
  if (!following) return;
  const mine = ++asked;
  clearTimeout(timer);
  const state = await getDownloads().catch(() => null);
  if (mine !== asked) return; // asked again since, and that answer is newer
  if (state) downloads.set(state);
  misses = state ? 0 : misses + 1; // a server that is away is asked less and less often
  if (Object.values(downloads.now.jobs).some(underWay)) timer = setTimeout(refreshDownloads, Math.min(700 * 2 ** misses, 30_000));
}

/** Whether the server is done with a song: it has it in its folder, or has given it up. Until then it is fetching that from YouTube itself. */
export const serverDone = (disc: Disc, song: number) => { const job = downloads.now.jobs[idOf(disc)]; return !underWay(job) || job!.done > song; };
export const followServer = downloads.follow;

// For as long as somebody is signed in. Gives what ends it.
export function followDownloads(collection: Collection) {
  following = true;
  void refreshDownloads();
  collection.addEventListener('change', refreshDownloads);
  return () => {
    collection.removeEventListener('change', refreshDownloads);
    clearTimeout(timer);
    following = false; asked++; misses = 0; // an answer on its way is for whoever was here
    downloads.set(NOTHING);
  };
}

// How a disc on the shelf is: `n` of its songs are saved, or have had their turn while it is still `saving`.
// `again`: it could be tried again, which is up to somebody.
export interface Offline { is: 'waiting' | 'saving' | 'saved' | 'partly' | 'failed' | 'not'; n: number; of: number; tried: boolean; again?: boolean }
export function useOffline(disc?: Disc | null) { useLive(downloads); return offlineOf(disc); }
export function offlineOf(disc?: Disc | null): Offline | null {
  const { on, jobs, local } = downloads.now, id = disc ? idOf(disc) : '', job = jobs[id], { have = 0, total = 0 } = local[id] ?? {};
  if (!total) return null; // the server hasn't said yet
  if (job && underWay(job)) return { is: job.status === 'queued' ? 'waiting' : 'saving', n: job.done, of: job.total, tried: true };
  const is = have >= total ? 'saved' : have ? 'partly' : job?.failed ? 'failed' : 'not';
  if (is !== 'saved' && (id.startsWith('own:') || !on)) return null; // somebody's own files can't be fetched again, and some servers don't save any
  return { is, n: have, of: total, tried: !!job, again: is !== 'saved' };
}
