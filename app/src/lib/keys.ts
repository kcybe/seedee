// The player's keys, wherever somebody is: what a press asks for, and whether it is meant for the player at all. What is done about it is up to components/Keys.tsx.
// The keys that move about, along the shelf (cd/engine.js), in a room (Lounge.tsx) or in what one furnishes (Decorate.tsx), are with those.
import { covered, isIn } from './home';
import { Live } from './live';
import { cd } from './player';

export type Wish = 'card' | 'search' | 'play' | 'mute' | 'love' | 'shuffle' | 'repeat' | 'back' | 'ahead' | 'louder' | 'softer';

// Keys of one letter can be switched off, for whoever has them pressed by accident, or by a program that writes down what they say (WCAG 2.1.4).
// That is about this keyboard, so it is kept on the device.
const NAME = 'seedee.letters', kept = () => { try { return localStorage.getItem(NAME) !== 'off'; } catch { return true; } };
export const letters = new Live({ on: kept() });
export function setLetters(on: boolean) { letters.set({ on }); try { localStorage.setItem(NAME, on ? 'on' : 'off'); } catch { /* for now, then */ } }

// What is held down now. A letter with another key held is a chord, or somebody typing fast, or a key that belongs to a screen reader.
// The system can keep to itself that a key was let go of. So each counts for two seconds from when it was last heard of, and one that is really held says so again and again.
const held = new Map<string, number>(), FOR = 2000, AIDS = /^(Shift|Control|Alt|Meta)/; // of those the press itself says whether they are down
const isMac = /Mac/.test(navigator.platform); // where Caps Lock goes down when it is switched on, and up when it is switched off
let used = false;
/** Whether there is a keyboard to speak of: a mouse stands for one, and so does a key that was pressed. */
export const keyboard = () => used || matchMedia('(any-pointer: fine)').matches;
export function watchKeys() {
  const end = new AbortController(), on = { capture: true, signal: end.signal }, none = () => held.clear();
  addEventListener('keydown', (e) => { if (!e.code || AIDS.test(e.code) || (isMac && e.code === 'CapsLock')) return; held.set(e.code, e.timeStamp); used = true; /* one on the glass has no codes */ }, on);
  addEventListener('keyup', (e) => { if (/^Meta/.test(e.code)) none(); /* a Mac says nothing of what was let go of meanwhile */ else held.delete(e.code); }, on);
  addEventListener('blur', none, on); document.addEventListener('visibilitychange', none, on);
  return () => end.abort();
}
/** The key as it is called on the card. Letters of another alphabet have none of those names, so there it goes by the place: צ is where M is. A keyboard with Latin letters says itself where they are. */
export const keyOf = ({ key, code }: { key: string; code: string }) => (key === '؟' ? '?' : !/^(?!\p{Script=Latin})\p{L}$/u.test(key) ? key : code === 'Slash' ? '/' : /^Key[A-Z]$/.test(code) ? code[3]!.toLowerCase() : key);
const chord = (e: KeyboardEvent) => [...held].some(([code, when]) => code !== e.code && e.timeStamp - when < FOR);

const TYPED = 'input:not([type=range], [type=checkbox], [type=radio], [type=file]), textarea, select, [contenteditable]';
const OWN = /^\/(store\/(feed|listen)|rewind\/)/; // pages with a sound of their own, while the player waits
const ROOM = /^\/people\/[^/]+\/room$/;
const scrolls = (el: Element | null): boolean => !!el && ((el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) || scrolls(el.parentElement));

/** What this press is to do for the player, or null if it is meant for something else. */
export function wishOf(e: KeyboardEvent): Wish | null {
  const key = keyOf(e), el = e.target instanceof Element ? e.target : null, low = key.toLowerCase();
  if (e.defaultPrevented || e.isComposing || el?.closest(TYPED)) return null;
  const open = [...document.querySelectorAll('dialog[open]')], mini = open.some((d) => d.id === 'mini-player');
  if ((!mini && open.some((d) => d.id !== 'store')) || document.querySelector('.menu, .deco')) return null; // a window or a menu, or somebody furnishes their room
  const help = !mini; // the small window has no room for a page or a card
  const third = e.getModifierState('AltGraph'); // Windows says of AltGr that Ctrl and Alt are held
  if (third ? key !== '/' && key !== '?' : e.altKey) return null; // some keyboards have these there. The rest may be a sign, or nothing
  if (!third && (e.ctrlKey || e.metaKey)) return !help || e.shiftKey && key !== '/' ? null : low === 'k' ? 'search' : key === '/' ? 'card' : null;

  const letter = [...key].length === 1 && key !== ' ';
  if (letter && (!letters.now.on || chord(e))) return null;
  if (letter && help && (key === '/' || key === '?')) return key === '/' ? 'search' : 'card';

  const { pathname } = location, { view } = document.body.dataset, page = !mini && covered(); // else one looks at the shelf, at the player, or at both in a room
  if (!mini && OWN.test(pathname)) return null;
  if (key === ' ') return el?.closest('button, a, summary, input:not([type=range])') || (page && (!cd.now.loaded || e.shiftKey)) ? null : 'play'; // with nothing to play it scrolls the page, and with Shift it scrolls back
  if (!cd.now.loaded || (!mini && !page && view !== 'playing')) return null; // on the shelf the letters are its own
  if (letter) return e.shiftKey || (low === 'm' && el?.closest('input')) ? null : ({ m: 'mute', l: 'love', s: 'shuffle', r: 'repeat' } as const)[low] ?? null; // a slider that has the keyboard may be the volume's own, and nobody mutes what they are setting
  if (el?.closest('input')) return null; // a slider's own, and what one chooses from
  if (key === 'ArrowLeft' || key === 'ArrowRight') return !e.shiftKey ? null : key === 'ArrowLeft' ? 'back' : 'ahead';
  if (key !== 'ArrowUp' && key !== 'ArrowDown') return null;
  if (e.shiftKey || mini || el?.closest('.lyrics .lines') || (page && (ROOM.test(pathname) || scrolls(el?.closest('#store') ? el : document.getElementById('store'))))) return null; // the arrows are the lyrics', the room's or the page's
  return key === 'ArrowUp' ? 'louder' : 'softer';
}
