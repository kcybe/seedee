// How big the pixels are that the room is drawn with. It opens over the room because that is where it can be seen: a page would cover it.
import { useNavigate } from '@tanstack/react-router';
import { useRef, type CSSProperties } from 'react';
import { SHELF, home } from '~/lib/home';
import { useLive } from '~/lib/live';
import { NAMES, STEPS, pixelate, pixels } from '~/lib/pixels';
import { Right } from './icons';
import { Shut } from './Shut';
import './pixels.css';

const ALL = [1, ...STEPS], ID = 'pixels';
const box = () => document.getElementById(ID) as HTMLDialogElement | null;
export const openPixels = () => { const b = box(); if (!b || b.open) return; b.showModal(); b.querySelector('input')!.focus(); };

/** Where the looks are chosen: how it is, and the way there. */
export function PixelsRow() {
  const { step } = useLive(pixels), navigate = useNavigate();
  return <button className="row" type="button" aria-haspopup="dialog" onClick={async () => { await navigate({ to: home.now.room ? SHELF : '/' }); openPixels(); }}>Pixels <span>{NAMES[step]}</span><Right /></button>;
}

export function Pixels() {
  const { step, own } = useLive(pixels), dialog = useRef<HTMLDialogElement>(null), close = () => dialog.current?.close(), at = ALL.indexOf(step);
  return (
    <dialog className="pixels-sheet" id={ID} aria-label="Pixels" ref={dialog} onClick={(e) => { if (e.target === dialog.current) close(); }}>
      <div className="pixels-card">
        <header><h3>Pixels</h3><Shut shut={close} /></header>
        <p id="pixels-why">{!own && step > 1 ? 'On because this device draws slowly. ' : 'Draws the room as pixel art. '}The bigger they are, the less work it is.</p>
        <input id="pixels-size" type="range" min={0} max={ALL.length - 1} step={1} value={at} style={{ '--f': `${(at / (ALL.length - 1)) * 100}%` } as CSSProperties} aria-label="Size of the pixels" aria-describedby="pixels-why" aria-valuetext={NAMES[step]} onChange={(e) => pixelate(ALL[+e.target.value]!)} />
        <div className="pixels-names" aria-hidden="true">{ALL.map((s) => <span key={s} data-on={s === step || undefined} onClick={() => pixelate(s)}>{NAMES[s]}</span>)}</div>
      </div>
    </dialog>
  );
}
