// The room as pixel art: how big the pixels are. It is about how fast this computer draws, so it is kept on the device.
// Until somebody chooses, the room does (cd/pace.js), and only where drawing is slow.
import { Live } from './live.ts';

export const STEPS = [2, 3, 4, 6];
export const NAMES: Record<number, string> = { 1: 'Off', 2: 'Small', 3: 'Medium', 4: 'Large', 6: 'Huge' };
const CHOSEN = 'seedee.pixels', FOUND = 'seedee.slow', WEEK = 7 * 864e5;
function read(name: string) { try { return JSON.parse(localStorage.getItem(name) ?? 'null') as unknown; } catch { return null; } }
function write(name: string, value: unknown) { try { localStorage.setItem(name, JSON.stringify(value)); } catch { /* there is no room, and the music matters more */ } }

// What was found out about this computer: how often it was too slow, each time within a week, when that was last, with which pixels it wasn't, and whether somebody was told.
interface Found { times: number; at: number; step: number; told: boolean }
const some = (v: unknown): Partial<Found> => (v && typeof v === 'object' ? v : {});

const chosen = read(CHOSEN), own = chosen === 1 || STEPS.includes(chosen as number);
/** 1 is off. `own`: somebody chose it. */
export const pixels = new Live({ step: own ? chosen as number : 1, own });
export function pixelate(step: number) { pixels.set({ step, own: true }); write(CHOSEN, step); }

/** For a computer that draws too slowly. What somebody chose stays as it is. */
export function suggest(step: number, found = true) {
  if (pixels.now.own) return;
  pixels.set({ step });
  if (!found) return;
  const was = some(read(FOUND)), now = Date.now(), times = now - (was.at ?? 0) < WEEK ? was.times ?? 0 : 0;
  write(FOUND, { ...was, times: first ? times + 1 : times, at: now, step }); first = false;
}
let first = true; // counted once each time the app is opened
/** The pixels to begin with. Once can be chance, so it has to have been too slow twice, and after a week it is found out again. */
export function known() { const { times = 0, at = 0, step = 0 } = some(read(FOUND)); return times > 1 && Date.now() - at < WEEK && STEPS.includes(step) ? step : 1; }
/** Whether this is the first time to say it. */
export function tell() { const was = some(read(FOUND)); if (was.told) return false; write(FOUND, { ...was, told: true }); return true; }
