// What plays, over the shelf, and the way back to the player. It looks like a button, because a line of text doesn’t say that it can be pressed.
import { useLive } from '~/lib/live';
import { cd, tell } from '~/lib/player';
import { Art, artOf } from './Mini';
import './playing.css';

const ONE = 'M11 2v12.6a4.6 3.9 0 102 3.2V8.4c2.9.9 4.3 2.8 3.9 6 3-4 1.8-7.3-1-9.6C14.5 3.7 13.3 3 13 2z', TWO = 'M9 4.5L20 2v13.2a3.8 3.2 0 11-2-2.8V7.3L11 8.9v9.3a3.8 3.2 0 11-2-2.8z';
const Sign = ({ d }: { d: string }) => <svg viewBox="0 0 24 24"><path d={d} /></svg>;

export function Playing() {
  const now = useLive(cd), { loaded, playing, song } = now, art = artOf(now);
  const name = song?.title ?? loaded?.title, label = `${name}, ${playing ? 'playing' : 'paused'}. Back to player`;
  return (
    <button className="mini" id="mini" hidden={!loaded} data-playing={playing || undefined} aria-label={label} title={label} onClick={() => tell((e) => e.toPlayer())}>
      <span className="spins" aria-hidden="true">{art && <Art key={art} src={art} />}</span>
      <span className="called">{name}</span>
      <span className="notes" aria-hidden="true"><Sign d={TWO} /><span><Sign d={ONE} /><Sign d={TWO} /><Sign d={ONE} /></span></span>
    </button>
  );
}
