// The shuffle, repeat and sleep keys, beside the other keys of the player and of the mini player.
import { useLive } from '~/lib/live';
import { REPEATS, SLEEPING } from '~/lib/modes';
import { cd, sleep, tell } from '~/lib/player';
import { Moon, Repeat, Shuffle } from './icons';
import './modes.css';

/** `again`: there is one on the page already. */
type Mode = { disabled?: boolean; again?: boolean };
export function ShuffleKey({ disabled, again }: Mode) {
  const { shuffle } = useLive(cd);
  return <button id={again ? undefined : 'shuffle'} className="mode" type="button" aria-label="Shuffle" title="Shuffle (S)" aria-pressed={shuffle} disabled={disabled} onClick={() => tell((e) => e.press('shuffle'))}><Shuffle /></button>;
}
export function RepeatKey({ disabled, again }: Mode) {
  const { repeat } = useLive(cd);
  return <button id={again ? undefined : 'repeat'} className="mode" type="button" aria-label={REPEATS[repeat]} title={`${REPEATS[repeat]} (R)`} data-on={repeat !== 'off' || undefined} disabled={disabled} onClick={() => tell((e) => e.press('repeat'))}><Repeat one={repeat === 'one'} /></button>;
}
export function SleepKey({ disabled, again }: Mode) {
  const { kind, left } = useLive(sleep), is = SLEEPING[kind];
  return <button id={again ? undefined : 'sleep'} className="mode" type="button" aria-label={is} title={kind === 'off' || kind === 'song' || kind === 'disc' ? is : `${is}, ${left}${left.includes(':') ? '' : ' min'} left`} data-on={kind !== 'off' || undefined} disabled={disabled} onClick={() => tell((e) => e.press('sleep'))}><Moon /></button>;
}
