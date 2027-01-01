// What only the desktop app can do: a tray, a small window, keys everywhere on the computer, and going on while the
// window is closed (app/src-tauri/src/desktop.rs). What somebody chooses here is about this computer, so it stays on it.
import { Channel, invoke } from '@tauri-apps/api/core';
import { waited } from '~/cd/audio.js';
import { Live } from './live';
import { cd, glass, tell } from './player';
import { heard, press } from './system';

type Told = { key: 'toggle' | 'next' | 'prev' | 'eject' } | { away: boolean } | { full: boolean };
/** `keys`: the shortcuts are ours. `refused`: why they aren't, although somebody asked. `tray`: there is one to come back from. */
export const desk = new Live({ keep: false, keys: false, refused: '', tray: true });

const NAME = 'seedee.desktop';
// `looks` and `later` are about new versions (update.ts)
interface Chosen { keep?: boolean; keys?: boolean; looks?: boolean; later?: { version: string; until: number } }
export const chosenHere = (): Chosen => { try { return { ...JSON.parse(localStorage.getItem(NAME) ?? '{}') }; } catch { return {}; } };
export const chooseHere = (change: Chosen) => { try { localStorage.setItem(NAME, JSON.stringify({ ...chosenHere(), ...change })); } catch { /* it is chosen until the app closes */ } };

export async function setKeep(on: boolean) {
  const tray = await invoke<boolean>('keep_playing', { on });
  chooseHere({ keep: on });
  desk.set({ keep: on, tray });
}
/** Whether there is a tray is asked again whenever somebody looks, because trays come and go. */
export const lookForTray = () => invoke<boolean>('keep_playing', { on: desk.now.keep }).then((tray) => desk.set({ tray }), () => {});

async function takeKeys(on: boolean) {
  try { await invoke('take_keys', { on }); desk.set({ keys: on, refused: '' }); return true; }
  catch (e) { desk.set({ keys: false, refused: String(e) }); return false; }
}
export async function setKeys(on: boolean) { if (await takeKeys(on)) chooseHere({ keys: on }); }

/** Make the window a small player, or give it its old size and place back. */
export async function setMini(on: boolean) {
  glass.set(on ? { mini: true } : { bare: false }); // the room shouldn't try to fit a window that small; and a large one isn't see-through, not even while it grows
  const [done, bare] = await invoke<boolean>('mini_player', { on }).then((bare) => [true, bare], () => [false, false]); // `bare`: the page has to make its corners round
  glass.set({ mini: on && done, bare: on && bare }); // whatever became of the window, the way back to all of the app is there
}
export const dragWindow = () => { void invoke('drag_window').catch(() => {}); };

function hear(told: Told) {
  if ('away' in told) return glass.set({ away: told.away });
  if ('full' in told) return void (glass.now.mini && setMini(false));
  if (told.key === 'eject') return void tell((e) => e.press('eject'));
  press(told.key === 'next' ? 'nexttrack' : told.key === 'prev' ? 'previoustrack' : heard.now.state === 'playing' ? 'pause' : 'play');
}

// The tray says what is playing and offers what can be done about it.
let said = '';
function say() {
  const { song, state } = heard.now, on = state !== 'none';
  const now = { line: on && song ? [song.title, song.artist].filter(Boolean).join(' · ') : '', on, playing: state === 'playing', eject: !!cd.now.loaded };
  if (said === (said = JSON.stringify(now))) return;
  void invoke('now_playing', { now }).catch(() => {});
}

/** Listen to the app and tell it how things are. Once, when the page has loaded. */
export async function attend() {
  void invoke('waited_late').then((late) => { waited.late &&= late !== false; }, () => {}); // not known is taken for yes
  const { keep, keys } = chosenHere();
  desk.set({ keep: !!keep }); // so that whoever asks meanwhile doesn't take it back
  try {
    const news = new Channel<Told>();
    news.onmessage = hear;
    await invoke('attach', { news });
    heard.follow(say); cd.follow(say); say();
    if (keep) await setKeep(true);
    if (keys) await takeKeys(true); // refused this time is no reason to forget that somebody wants them
  } catch { /* none of this is needed for the music */ }
}
