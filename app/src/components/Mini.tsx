// The app’s window made small: the disc in the player, what it plays, and the three keys. It lies over the room, which waits.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { recordOf, seenOn, sung } from '~/lib/collection';
import { dragWindow, setMini } from '~/lib/desktop';
import { useLive } from '~/lib/live';
import { cd, clock, glass, tell, type Key } from '~/lib/player';
import { isApp } from '~/lib/server';
import { toast, useSource, useThere } from '~/lib/use';
import { SongHeart } from './discs';
import './mini.css';
import { RepeatKey, ShuffleKey } from './Modes';

const Icon = ({ d, name }: { d: string; name?: string }) => <svg className={name} viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const press = (key: Key) => tell((e) => e.press(key));
const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** On the transport, beside Eject. */
export function MiniButton() {
  if (!isApp) return null;
  return <button id="shrink" aria-label="Mini player" title="Mini player" onClick={() => void setMini(true)}><Icon d="M4 5h16a1 1 0 011 1v12a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1zM12.5 12.5h6v4h-6z" /></button>;
}

export function Mini() {
  return useLive(glass).mini ? <Small /> : null;
}

function Small() {
  const box = useRef<HTMLDialogElement>(null), play = useRef<HTMLButtonElement>(null);
  const now = useLive(cd), { sleeve, loaded, song, track, elsewhere, playing, note, said: changed } = now, said = useLive(toast); // the store's line at the bottom can't be seen from here
  const a = loaded && sleeve, t = a ? song : null, of = a && (elsewhere ?? a); // the record of what plays, if it isn't the disc's own
  useThere('small');
  // modal, so that neither the keyboard nor a screen reader finds the room behind it; closing gives the focus back
  useLayoutEffect(() => { const el = box.current!; el.showModal(); play.current!.focus(); return () => el.close(); }, []);
  const art = artOf(now);
  return (
    <dialog
      ref={box} className="mini-player" id="mini-player" aria-label="Mini player"
      onCancel={(e) => { e.preventDefault(); void setMini(false); }}
      onClose={() => { if (!box.current?.open && glass.now.mini) void setMini(false); }} // Escape twice closes it whatever the page says
      onMouseDown={(e) => { if (e.button === 0 && !(e.target as Element).closest('button')) { e.preventDefault(); dragWindow(); } }}
      onKeyDown={(e) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key === ' ' && !(e.target as Element).closest('button')) { e.preventDefault(); press('play'); }
        else if (e.key === 'ArrowLeft') press('prev');
        else if (e.key === 'ArrowRight') press('next');
        else if (e.key.toLowerCase() === 'l' && !e.repeat) box.current!.querySelector<HTMLElement>('.love')?.click();
        else if (e.key.toLowerCase() === 's' && !e.repeat) press('shuffle');
        else if (e.key.toLowerCase() === 'r' && !e.repeat) press('repeat');
      }}
    >
      <div className="spins" data-playing={playing || undefined} aria-hidden="true">{art && <Art key={art} src={art} />}</div>
      <p className="what">
        <strong title={t?.title}>{t?.title ?? 'Nothing playing'}</strong>
        <span role="status">{(said.on && said.text) || note || (of && (t?.by ?? of.artist))}</span>
      </p>
      <div className="keys">
        <ShuffleKey disabled={!a} />
        <button aria-label="Previous track" disabled={!a} onClick={() => press('prev')}><svg viewBox="0 0 32 32"><path d="M15.5 8.2v15.6L4.6 16zM27 8.2v15.6L16.1 16z" /></svg></button>
        <button ref={play} aria-label={playing ? 'Pause' : 'Play'} disabled={!a} onClick={() => press('play')}><svg viewBox="0 0 32 32"><path d={playing ? 'M8.5 6h5v20h-5zM18.5 6h5v20h-5z' : 'M9 5.4v21.2L27 16z'} /></svg></button>
        <button aria-label="Next track" disabled={!a} onClick={() => press('next')}><svg viewBox="0 0 32 32"><path d="M5 8.2v15.6L15.9 16zM16.5 8.2v15.6L27.4 16z" /></svg></button>
        <RepeatKey disabled={!a} />
      </div>
      {of && t && <SongHeart song={sung(of, t)} from={seenOn(of, t, !!elsewhere || track >= 0)} />}
      <button className="full" aria-label="Full window" title="Full window (Esc)" onClick={() => void setMini(false)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5M19 5l-6 6M10 19H5v-5M5 19l6-6" /></svg></button>
      {a && <Far />}
      <p className="sr" role="status">{changed}</p>
    </dialog>
  );
}

/** What the disc in the player looks like: its scan where there is one, or else the cover of the record that the song is from. */
export function artOf({ sleeve, loaded, song, elsewhere, scans }: typeof cd.now) {
  const of = loaded && sleeve && (elsewhere ?? sleeve), from = of && song ? recordOf(of, song) : null;
  return (elsewhere ? null : scans.disc) ?? (from && (from.art ?? (of!.slug ? `/art/${of!.slug}.jpg` : null)));
}

/** That, cut round (.spins in mini.css). */
export function Art({ src }: { src: string }) {
  const [gone, setGone] = useState(false), here = useSource(src);
  return gone ? null : <img src={here} alt="" draggable={false} onError={() => setGone(true)} />;
}

// How far the song is. The clock runs with every frame, so this writes to the page itself, as the transport does.
export function Far() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const show = () => {
      const el = bar.current!, { now, end } = clock.now, part = end ? Math.min(100, Math.round((now / end) * 1000) / 10) : 0, said = `${time(now)} of ${time(end || 0)}`;
      el.style.setProperty('--f', `${part}%`);
      if (el.getAttribute('aria-valuetext') !== said) { el.setAttribute('aria-valuetext', said); el.setAttribute('aria-valuenow', String(Math.round(part))); }
    };
    show();
    return clock.follow(show);
  }, []);
  return <div className="far" ref={bar} role="progressbar" aria-label="Position in track" aria-valuemin={0} aria-valuemax={100} />;
}
