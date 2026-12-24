// What the system shows of the music and lets somebody do with it: on the lock screen, with the keys on a keyboard
// and on headphones. All of that belongs to the sound that began last; when it ends, the one before has it back.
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
function handOver() {
  const now = sounds.at(-1);
  if (now) show(now);
  for (const k of KEYS) try { media?.setActionHandler(k, now?.keys[k] ?? null); } catch { /* not every browser knows every key */ }
}
/** A sound with keys of its own begins. Gives how to say what there is to see of it, and what ends it. */
export function soundOf(keys: Keys) {
  const me: (typeof sounds)[number] = { song: null, state: 'none', place: null, keys };
  sounds.push(me); handOver();
  return {
    tell(now: Partial<Shown>) { Object.assign(me, now); if (me === sounds.at(-1)) show(now); },
    end() { sounds.splice(sounds.indexOf(me), 1); handOver(); },
  };
}
