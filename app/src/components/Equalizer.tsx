// The equalizer, a row in the settings: a few curves that have a name, and five bands to draw one of one's own with (lib/tone.ts). Changes are heard at once.
import { useEffect, useRef } from 'react';
import { BANDS, MOST, PRESETS, setTone, tone, useTone } from '~/lib/tone';
import { Row } from './settings';
import './equalizer.css';

const KNOB = 14, NEAR = 24; // px: a knob, as in equalizer.css, and how far above or below its middle a finger still has it
const signed = (g: number) => (g > 0 ? `+${g}` : g < 0 ? `−${-g}` : '0');

// The line through the five, each in the middle of a column that is 1 wide. It never swings past them, so what is highest is a knob.
// At the sides it goes on level, and so does the sound: the filters at both ends are shelves (cd/tone.js).
function through(gains: number[]) {
  const lean = gains.map((g, i) => { const a = g - (gains[i - 1] ?? g), b = (gains[i + 1] ?? g) - g; return a * b > 0 ? (2 * a * b) / (a + b) : 0; });
  return `M0 ${-gains[0]!}H.5${gains.slice(1).map((g, i) => `C${i + 5 / 6} ${-(gains[i]! + lean[i]! / 3)} ${i + 7 / 6} ${-(g - lean[i + 1]! / 3)} ${i + 1.5} ${-g}`).join('')}H${gains.length}`;
}

const change = (i: number, g: number) => { const { gains } = tone.now; if (g !== gains[i]) setTone(gains.map((was, n) => (n === i ? g : was))); };

// A finger has the knob from where it lands on it, or close to it, until it lets go. One that lands anywhere else is on its way past, and scrolls the page.
// To a browser the slider still lies on its side: it would take a finger going up for one that crosses it, and jump to wherever the track is touched.
function Band({ i, gain }: { i: number; gain: number }) {
  const { name, said } = BANDS[i]!, slider = useRef<HTMLInputElement>(null), past = useRef(false);
  useEffect(() => {
    const el = slider.current!, all = new AbortController(), on = { signal: all.signal, passive: false }; // React's own listeners can't keep the page from scrolling
    let held: { finger: number; y: number; gain: number; step: number } | null = null;
    el.addEventListener('touchstart', (e) => {
      if (held) e.preventDefault(); // a second finger on the same band
      if (held || past.current) return;
      const { identifier: finger, clientY: y } = e.changedTouches[0]!, { bottom, height } = el.getBoundingClientRect(), step = (height - KNOB) / (2 * MOST), gain = tone.now.gains[i]!;
      if (Math.abs(y - (bottom - KNOB / 2 - (gain + MOST) * step)) > NEAR) { past.current = true; return; }
      e.preventDefault(); held = { finger, y, gain, step };
    }, on);
    el.addEventListener('touchmove', (e) => {
      const to = held && [...e.changedTouches].find((t) => t.identifier === held!.finger);
      if (to) change(i, Math.max(-MOST, Math.min(MOST, held!.gain + Math.round((held!.y - to.clientY) / held!.step))));
    }, on);
    const gone = (e: TouchEvent) => { if (e.targetTouches.length) return; if (past.current && e.cancelable) e.preventDefault(); /* or a tap becomes a click on the track */ held = null; past.current = false; };
    el.addEventListener('touchend', gone, on); el.addEventListener('touchcancel', gone, on);
    return () => all.abort();
  }, [i]);
  return (
    <div>
      <output aria-hidden="true">{signed(gain)}</output>
      <span><input ref={slider} type="range" min={-MOST} max={MOST} step={1} value={gain} aria-label={said} aria-orientation="vertical" aria-valuetext={`${gain > 0 ? 'plus ' : gain < 0 ? 'minus ' : ''}${Math.abs(gain)} decibels`} onChange={(e) => { if (!past.current) change(i, +e.target.value); }} /></span>
      <small aria-hidden="true">{name}</small>
    </div>
  );
}

export function Equalizer() {
  const gains = useTone(), line = through(gains), [now = 'Custom'] = Object.entries(PRESETS).find(([, curve]) => curve.every((g, i) => g === gains[i])) ?? [];
  return (
    <Row title="Equalizer" now={now === 'Flat' ? 'Off' : now}>{() => (
      <div className="equalizer">
        <div className="presets" role="group" aria-label="Presets">
          {Object.entries(PRESETS).map(([name, curve]) => <button key={name} type="button" aria-pressed={name === now} onClick={() => setTone(curve)}>{name}</button>)}
        </div>
        <div className="bands" role="group" aria-label="Bands">
          <svg viewBox={`0 ${-MOST} ${BANDS.length} ${2 * MOST}`} preserveAspectRatio="none" aria-hidden="true"><path className="much" d={`${line}V0H0Z`} /><path className="flat" d={`M0 0H${BANDS.length}`} /><path d={line} /></svg>
          {BANDS.map(({ name }, i) => <Band key={name} i={i} gain={gains[i]!} />)}
        </div>
      </div>
    )}</Row>
  );
}
