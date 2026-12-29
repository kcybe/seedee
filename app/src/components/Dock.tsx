// What plays, along the bottom of the collection, the store and every other page over the shelf, so that nobody has to leave a page to pause, to love the song or
// to hear a part of it again. The song leads back to the player. A room shows what plays in itself, and pages with a sound of their own have no use for it.
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { seenOn, sung } from '~/lib/collection';
import { useLive } from '~/lib/live';
import { cd, tell, type Key } from '~/lib/player';
import { useThere } from '~/lib/use';
import { SongHeart } from './discs';
import { Art, artOf } from './Mini';
import { Scrub } from './Scrub';
import './dock.css';

const press = (key: Key) => () => tell((e) => e.press(key));
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 32 32" aria-hidden="true"><path d={d} /></svg>;
const NOT_ON = /^\/($|store\/(feed|listen)|rewind\/|look\/|sign-|people\/[^/]+\/room$)/;

// What a key changed stands here for a moment, as it does on the display of the player.
function useFlash(said: string) {
  const was = useRef(said), [flash, setFlash] = useState('');
  useEffect(() => { if (said !== was.current) { was.current = said; if (said) setFlash(said); } }, [said]);
  useEffect(() => { if (!flash) return; const timer = setTimeout(() => setFlash(''), 1500); return () => clearTimeout(timer); }, [flash]);
  return flash;
}

export function Dock() {
  const now = useLive(cd), { sleeve, loaded, song, track, elsewhere, playing, note, volume, said } = now, navigate = useNavigate(), off = useRouterState({ select: (s) => NOT_ON.test(s.location.pathname) }), flash = useFlash(said);
  const of = loaded && sleeve && (elsewhere ?? sleeve), there = !off && !!of && !!song;
  useThere('dock', there); if (!there) return null;
  const art = artOf(now), back = async () => { await navigate({ to: '/' }); if (document.body.dataset.view === 'browse') tell((e) => e.toPlayer()); };
  return (
    <section className="dock" aria-label="Playing now">
      <Scrub />
      <div className="dock-song">
        <button type="button" className="dock-now" title="Back to the player" onClick={() => void back()}>
          <span className="dock-art">{art && <Art key={art} src={art} />}</span>
          <span><strong>{song.title}</strong><small role="status" className={flash ? 'sr' : undefined}>{note || (song.by ?? of.artist)}</small>{flash && <small aria-hidden="true">{flash}</small>}</span>
        </button>
        <SongHeart song={sung(of, song)} from={seenOn(of, song, !!elsewhere || track >= 0)} />
      </div>
      <div className="dock-keys">
        <button type="button" className="dock-prev" aria-label="Previous track" onClick={press('prev')}><Icon d="M15.5 8.2v15.6L4.6 16zM27 8.2v15.6L16.1 16z" /></button>
        <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={press('play')}><Icon d={playing ? 'M8.5 6h5v20h-5zM18.5 6h5v20h-5z' : 'M9 5.4v21.2L27 16z'} /></button>
        <button type="button" aria-label="Next track" onClick={press('next')}><Icon d="M5 8.2v15.6L15.9 16zM16.5 8.2v15.6L27.4 16z" /></button>
      </div>
      <label className="dock-loud">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.6V5.4L7.5 9.5z" /><path d="M15.5 9a4.3 4.3 0 010 6M18 6.5a8 8 0 010 11" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
        <input type="range" min="0" max="1" step="0.01" value={volume} style={{ '--f': `${volume * 100}%` } as React.CSSProperties} aria-label="Volume" aria-valuetext={`${Math.round(volume * 100)}%`} onChange={(e) => tell((p) => p.volume(+e.target.value))} />
      </label>
      <p className="sr" role="status">{said}</p>
    </section>
  );
}
