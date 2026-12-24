// Pages that fill the screen and go on by themselves. A tap at the right or the left turns them, holding
// one keeps it, and so do the keys. Each has the colour of a room, which spreads from the middle as it does
// around the player.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './story.css';

export interface Leaf { key: string; room: string; ink: string; view: ReactNode }
const LONG = 350; // milliseconds a finger is down for it to be holding and not tapping

export function Story({ label, leaves, leave }: { label: string; leaves: Leaf[]; leave(): void }) {
  const box = useRef<HTMLDialogElement>(null), down = useRef(0);
  const [{ n, was }, setPlace] = useState({ n: 0, was: leaves[0]!.room }), [still, setStill] = useState(false), [held, setHeld] = useState(false);
  const leaf = leaves[n]!, last = n === leaves.length - 1;
  useEffect(() => { const el = box.current!; if (!el.open) el.showModal(); el.focus(); }, []);
  const go = (d: number) => setPlace(({ n, was }) => { const to = Math.max(0, Math.min(leaves.length - 1, n + d)); return to === n ? { n, was } : { n: to, was: leaves[n]!.room }; });
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === ' ' && e.target === box.current) { e.preventDefault(); setStill(!still); }
  };
  const side = (d: number, name: string) => (
    <button type="button" className={d < 0 ? 'turn before' : 'turn'} aria-label={name} disabled={d < 0 ? !n : last} onMouseDown={(e) => e.preventDefault() /* the keys stay with the story */}
      onPointerDown={(e) => { down.current = e.timeStamp; setHeld(true); }} onPointerUp={() => setHeld(false)} onPointerLeave={() => setHeld(false)} onPointerCancel={() => setHeld(false)} onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (!e.detail || e.timeStamp - down.current < LONG) go(d); }} />
  );
  return createPortal(
    <dialog className="story" ref={box} tabIndex={-1} aria-label={label} onClose={(e) => { e.stopPropagation(); leave(); } /* React would close the sheet too */} onKeyDown={keys} data-still={still || held || undefined} style={{ '--room': leaf.room, '--ink': leaf.ink, '--was': was } as CSSProperties}>
      <span className="wash" key={leaf.key} aria-hidden="true" />
      {side(-1, 'Previous page')}{side(1, 'Next page')}
      <section key={n} data-leaf={leaf.key} aria-live="polite">{leaf.view}</section>
      <header>
        <ol aria-hidden="true">{leaves.map((l, i) => <li key={l.key} data-is={i < n ? 'past' : i === n ? 'now' : undefined}><i onAnimationEnd={() => go(1)} /></li>)}</ol>
        <button type="button" className="round pause" aria-label={still ? 'Go on' : 'Pause'} hidden={last} onClick={() => setStill(!still)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={still ? 'M8.5 5.8v12.4L18.6 12z' : 'M8 6.2v11.6M16 6.2v11.6'} /></svg></button>
        <button type="button" className="round" aria-label="Close" onClick={() => box.current!.close()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg></button>
      </header>
    </dialog>, document.body);
}
