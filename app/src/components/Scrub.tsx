// Where in the song it is, and the way to somewhere else in it: below the player, in the bar on the pages, and in the room of a profile.
import { useEffect, useRef } from 'react';
import { clock, tell } from '~/lib/player';

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// The clock runs with every frame, so this writes to the page itself instead of rendering.
export function Scrub(ids: { id?: string; now?: string; end?: string }) {
  const bar = useRef<HTMLInputElement>(null), now = useRef<HTMLOutputElement>(null), end = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    const el = bar.current!, say = (o: HTMLOutputElement | null, t: number) => { const s = time(t); if (o && o.textContent !== s) o.textContent = s; };
    const at = () => (+el.value / 1000) * clock.now.end, fill = () => el.style.setProperty('--f', `${+el.value / 10}%`);
    const tells = (t: number) => { const s = `${time(t)} of ${time(clock.now.end)}`; if (el.getAttribute('aria-valuetext') !== s) el.setAttribute('aria-valuetext', s); };
    let holding = false;
    const show = () => {
      if (holding) return;
      const t = clock.now, v = String(t.end ? Math.round((t.now / t.end) * 1000) : 0);
      if (el.value !== v) { el.value = v; fill(); }
      say(now.current, t.now); say(end.current, t.end); tells(t.now);
    };
    const hold = () => { holding = true; fill(); say(now.current, at()); tells(at()); };
    const release = () => { tell((e) => e.seek(at())); holding = false; };
    // Let go where it was taken up there is no ‘change’, and it would never go along with the song again.
    const letGo = () => setTimeout(() => { holding = false; });
    // A step of the bar itself is a thousandth of the song, which is nothing. Shift is ten seconds here too.
    const key = (e: KeyboardEvent) => {
      const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
      if (!by || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault(); tell((p) => p.seek(clock.now.now + by * (e.shiftKey ? 10 : 5)));
    };
    const hears = { input: hold, change: release, pointerup: letGo, pointercancel: letGo, keydown: key as (e: Event) => void }, all = Object.entries(hears);
    for (const [what, job] of all) el.addEventListener(what, job);
    show(); const stop = clock.follow(show);
    return () => { stop(); for (const [what, job] of all) el.removeEventListener(what, job); };
  }, []);
  return (
    <div className="scrub">
      <output id={ids.now} ref={now}>0:00</output>
      <input id={ids.id} ref={bar} type="range" min="0" max="1000" defaultValue="0" aria-label="Position in track" />
      <output id={ids.end} ref={end}>0:00</output>
    </div>
  );
}
