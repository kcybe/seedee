// The shuffle and repeat keys, beside the other keys of the player and of the mini player.
import { useLive } from '~/lib/live';
import { REPEATS } from '~/lib/modes';
import { cd, tell } from '~/lib/player';
import { Repeat, Shuffle } from './icons';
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
