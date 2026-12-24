// The volume stays as it was left on this device. `muted` is what it was before somebody muted it, to go back to.
const NAME = 'seedee.volume', FIRST = 0.8, STEP = 5; // percent
const fits = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1;
function read() {
  let kept: { at?: unknown; muted?: unknown } = {};
  try { kept = JSON.parse(localStorage.getItem(NAME) ?? '{}') ?? {}; } catch { /* nothing to go by */ }
  return { at: fits(kept.at) ? kept.at : FIRST, muted: fits(kept.muted) && kept.muted > 0 ? kept.muted : FIRST };
}
const now = read(); // also held here, for where nothing can be written

export const firstVolume = now.at;
export function keepVolume(at: number) {
  now.at = at;
  try { localStorage.setItem(NAME, JSON.stringify(now)); } catch { /* there is no room, and the music matters more */ }
}
/** One step louder or quieter. */
export const nudged = (v: number, by: 1 | -1) => Math.min(100, Math.max(0, Math.round(v * 100) + by * STEP)) / 100;
/** Off, or back to what it was. */
export function muted(v: number) { if (!v) return now.muted; now.muted = v; return 0; }
