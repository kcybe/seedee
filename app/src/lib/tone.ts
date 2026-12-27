// The equalizer: how much each of five bands is turned up or down, in decibels. It goes with what one listens
// through, so it is kept on the device and not in the account.
import { Live, useLive } from './live';

/** From the bottom up, as they are named under the sliders. */
export const BANDS = [{ name: '60', said: '60 hertz' }, { name: '250', said: '250 hertz' }, { name: '1k', said: '1 kilohertz' }, { name: '4k', said: '4 kilohertz' }, { name: '12k', said: '12 kilohertz' }];
export const MOST = 12; // dB, either way
export const PRESETS = {
  Flat: [0, 0, 0, 0, 0],
  'More bass': [6, 3, 0, 0, 0],
  'Less bass': [-6, -3, 0, 0, 0], // for headphones that boom
  'Small speakers': [-4, 5, 0, 1, 3], // a laptop can’t play the bottom anyway, and lacks the body just above it
  Voice: [-4, -2, 2, 4, 0],
};

const NAME = 'seedee.tone';
function read() {
  let kept: unknown = null;
  try { kept = JSON.parse(localStorage.getItem(NAME) ?? 'null'); } catch { /* nothing to go by */ }
  const fine = Array.isArray(kept) && kept.length === BANDS.length && kept.every((g) => typeof g === 'number' && Math.abs(g) <= MOST);
  return fine ? (kept as number[]) : PRESETS.Flat;
}
export const tone = new Live({ gains: read() });
export const useTone = () => useLive(tone).gains;
export function setTone(gains: number[]) {
  tone.set({ gains });
  try { localStorage.setItem(NAME, JSON.stringify(gains)); } catch { /* there is no room, and the music matters more */ }
}
