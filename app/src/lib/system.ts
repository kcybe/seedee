// What the system shows of the music and lets somebody do with it: on the lock screen, with the keys on a keyboard
// and on headphones. All of that belongs to the sound that began last; when it ends, the one before has it back.
// The tray and the shortcuts of the desktop app (desktop.ts) go by the same.
import { Live } from './live.ts';

type Keys = Partial<Record<MediaSessionAction, (d: MediaSessionActionDetails) => void>>;
interface Shown { song: MediaMetadataInit | null; state: MediaSessionPlaybackState; place: MediaPositionState | null }
const KEYS: MediaSessionAction[] = ['play', 'pause', 'previoustrack', 'nexttrack', 'seekbackward', 'seekforward', 'seekto'];
const media = navigator.mediaSession as MediaSession | undefined, sounds: (Shown & { keys: Keys })[] = [];

function show({ song, state, place }: Partial<Shown>) {
  if (!media) return;
  if (song !== undefined) media.metadata = song && new MediaMetadata(song);
  if (state) media.playbackState = state;
  if (place !== undefined) media.setPositionState(place ?? undefined);
}
/** What the sound that has the keys is doing. */
export const heard = new Live({ song: null as MediaMetadataInit | null, state: 'none' as MediaSessionPlaybackState });
const passOn = () => { const now = sounds.at(-1); heard.set({ song: now?.song ?? null, state: now?.state ?? 'none' }); };
export const press = (action: MediaSessionAction) => sounds.at(-1)?.keys[action]?.({ action });
function handOver() {
  passOn();
  const now = sounds.at(-1);
  if (now) show(now);
  for (const k of KEYS) try { media?.setActionHandler(k, now?.keys[k] ?? null); } catch { /* not every browser knows every key */ }
}
/** A sound with keys of its own begins. Gives how to say what there is to see of it, and what ends it. */
export function soundOf(keys: Keys) {
  const me: (typeof sounds)[number] = { song: null, state: 'none', place: null, keys };
  sounds.push(me); handOver();
  return {
    tell(now: Partial<Shown>) { Object.assign(me, now); if (me === sounds.at(-1)) { show(now); passOn(); } },
    end() { sounds.splice(sounds.indexOf(me), 1); handOver(); },
  };
}
