// Where in the song it is, and the way to somewhere else in it: below the player, and in the room of a profile.
import { useEffect, useRef } from 'react';
import { clock, tell } from '~/lib/player';

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// The clock runs with every frame, so this writes to the page itself instead of rendering.
export function Scrub(ids: { id?: string; now?: string; end?: string }) {
  const bar = useRef<HTMLInputElement>(null), now = useRef<HTMLOutputElement>(null), end = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    const el = bar.current!, say = (o: HTMLOutputElement | null, t: number) => { const s = time(t); if (o && o.textContent !== s) o.textContent = s; };
    const at = () => (+el.value / 1000) * clock.now.end, fill = () => el.style.setProperty('--f', `${+el.value / 10}%`);
    let holding = false;
    const show = () => {
      if (holding) return;
      const t = clock.now, v = String(t.end ? Math.round((t.now / t.end) * 1000) : 0);
      if (el.value !== v) { el.value = v; fill(); }
      say(now.current, t.now); say(end.current, t.end);
    };
    const hold = () => { holding = true; fill(); say(now.current, at()); };
    const release = () => { tell((e) => e.seek(at())); holding = false; };
    el.addEventListener('input', hold); el.addEventListener('change', release);
    show(); const stop = clock.follow(show);
    return () => { stop(); el.removeEventListener('input', hold); el.removeEventListener('change', release); };
  }, []);
  return (
    <div className="scrub">
      <output id={ids.now} ref={now}>0:00</output>
      <input id={ids.id} ref={bar} type="range" min="0" max="1000" defaultValue="0" aria-label="Position in track" />
      <output id={ids.end} ref={end}>0:00</output>
    </div>
  );
}
