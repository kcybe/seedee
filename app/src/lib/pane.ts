// What is next to the player, remembered on this device. For another pane, name it here and show it in Sleeve.
import { Live, useLive } from './live';

export const PANES = { songs: 'Songs', lyrics: 'Lyrics', line: 'Next' };
export type Pane = keyof typeof PANES;
const NAME = 'seedee.pane', last = localStorage.getItem(NAME);
const pane = new Live({ now: (last && last in PANES ? last : 'songs') as Pane });
export const usePane = () => useLive(pane).now;
/** How one makes way for another, in milliseconds: the old one goes, and only then the new one comes. The pill under the tabs takes as long as both. */
export const OUT = 60, IN = 160, EASE = 'cubic-bezier(.22, .8, .24, 1)'; // --ease
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const showPane = (now: Pane) => { localStorage.setItem(NAME, now); pane.set({ now }); };
