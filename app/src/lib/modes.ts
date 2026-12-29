// Shuffle and repeat stay as they were left on this device, like the keys of a machine that are down until
// they are pressed again. Not for an account: they are about how this player is playing right now.
export type Repeat = 'off' | 'disc' | 'one';
export interface Modes { shuffle: boolean; repeat: Repeat }

const NAME = 'seedee.modes';
/** What the repeat key goes to from here. */
export const AFTER: Record<Repeat, Repeat> = { off: 'disc', disc: 'one', one: 'off' };
/** As it is said of the key. */
export const REPEATS: Record<Repeat, string> = { off: 'Repeat: off', disc: 'Repeat: the disc', one: 'Repeat: this song' };

function read(): Modes {
  let kept: Partial<Modes> = {};
  try { kept = JSON.parse(localStorage.getItem(NAME) ?? '{}') ?? {}; } catch { /* nothing to go by */ }
  return { shuffle: kept.shuffle === true, repeat: kept.repeat === 'disc' || kept.repeat === 'one' ? kept.repeat : 'off' };
}
export const firstModes = read();
export function keepModes({ shuffle, repeat }: Modes) {
  try { localStorage.setItem(NAME, JSON.stringify({ shuffle, repeat })); } catch { /* there is no room, and the music matters more */ }
}

// Sleep is for tonight, so it is written down nowhere (cd/sleep.js).
export type Sleep = 'off' | 15 | 30 | 60 | 'song' | 'disc';
export const SLEEPING: Record<Sleep, string> = { off: 'Sleep: off', 15: 'Sleep: in 15 minutes', 30: 'Sleep: in 30 minutes', 60: 'Sleep: in an hour', song: 'Sleep: after this song', disc: 'Sleep: after this disc' };
