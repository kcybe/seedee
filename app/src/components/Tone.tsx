// The Tone key beside the volume, and what it opens: five bands and a few curves that have a name (lib/tone.ts).
import { useRef, type CSSProperties } from 'react';
import { BANDS, MOST, PRESETS, setTone, useTone } from '~/lib/tone';
import './tone.css';

const signed = (g: number) => (g > 0 ? `+${g}` : g < 0 ? `−${-g}` : '0');
// the filled part of a slider runs from the middle to the knob
const filled = (g: number) => { const at = ((g + MOST) / (2 * MOST)) * 100; return { '--a': `${Math.min(50, at)}%`, '--b': `${Math.max(50, at)}%` } as CSSProperties; };

export function ToneKey() {
  const gains = useTone(), box = useRef<HTMLDialogElement>(null), close = () => box.current?.close();
  return (
    <>
      <button id="tone" className="text-btn" type="button" aria-haspopup="dialog" data-on={gains.some((g) => g) || undefined} onClick={() => box.current!.showModal()}>Tone</button>
      <dialog className="tone-sheet" aria-label="Tone" ref={box} onClick={(e) => { if (e.target === box.current) close(); }}>
        <div className="tone-card">
          <header><h3>Tone</h3><button className="text-btn" type="button" onClick={close}>Done</button></header>
          <div className="tone-presets" role="group" aria-label="Presets">
            {Object.entries(PRESETS).map(([name, curve]) => <button key={name} type="button" aria-pressed={curve.every((g, i) => g === gains[i])} onClick={() => setTone(curve)}>{name}</button>)}
          </div>
          <div className="tone-bands">
            {BANDS.map(({ name, said }, i) => (
              <div key={name}>
                <output aria-hidden="true">{signed(gains[i]!)}</output>
                <span><input type="range" min={-MOST} max={MOST} step={1} value={gains[i]} style={filled(gains[i]!)} aria-label={said} aria-orientation="vertical" aria-valuetext={`${gains[i]! > 0 ? 'plus ' : gains[i]! < 0 ? 'minus ' : ''}${Math.abs(gains[i]!)} decibels`} onChange={(e) => setTone(gains.map((g, n) => (n === i ? +e.target.value : g)))} /></span>
                <small aria-hidden="true">{name}</small>
              </div>
            ))}
          </div>
        </div>
      </dialog>
    </>
  );
}
