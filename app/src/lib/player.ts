// Between the 3D player (cd/engine.js) and the page around it: what it is doing, and what it can be told.
import type { Collection } from './collection';
import { Live } from './live';
import { firstModes, type Sleep } from './modes';
import type { Look } from './looks';
import type { Album, Track } from './types';
import { firstVolume } from './volume';

export type Key = 'prev' | 'play' | 'next' | 'eject' | 'shuffle' | 'repeat' | 'sleep';
export type Scan = 'disc' | 'back' | 'tray' | 'booklet';

export const cd = new Live({
  view: 'boot',                  // what the page shows of it: 'browse' the shelf, 'playing' the player, 'loading' a disc on its way (setView in cd/engine.js)
  undrawn: false,                // the room can't be drawn here, so there is no player
  front: null as Album | null,   // the disc in front on the shelf
  first: true, last: true,       // whether that is where the shelf begins or ends
  sweeps: false,                 // others are shown now, or in another order, but what stands there is still what was
  loaded: null as Album | null,  // the disc in the player
  sleeve: null as Album | null,  // the disc whose tracks are shown; stays while it is being ejected
  track: 0,                      // -1 once the song that plays was taken off a burned disc
  song: null as Track | null,    // what plays
  elsewhere: null as Album | null, // its record, when it came out of the line and not off the disc (lib/line.ts)
  songs: 0,                      // how many the disc in the player has; a radio gets more
  volume: firstVolume,           // the one that counts: the slider, the keys, the deck and Discover all go by it
  shuffle: firstModes.shuffle,
  repeat: firstModes.repeat,
  left: 0,                       // songs still to come in the order they are played in, with the one that plays
  playing: false,
  over: false,                   // nothing would play this track
  note: '',                      // what the player has to say
  said: '',                      // what a key changed, for a screen reader
  scans: {} as Partial<Record<Scan, string>>,
});
export const clock = new Live({ now: 0, end: 0 }); // seconds; changes with every frame
export const sleep = new Live({ kind: 'off' as Sleep, left: '', nights: 0 }); // how the music is to end by itself (cd/sleep.js), what is left until then, and how often it has
export const glass = new Live({ mini: false, bare: false, away: false }); // what has become of the app’s window: made small, and then perhaps without corners of its own, or closed away into the tray

export interface Engine {
  greet(name: string): void;
  move(by: number): void;
  leaf(to: number): void;                // to that disc on the shelf, however far it is
  pull(place: number): boolean;          // the shelf goes along with a hand, also between two discs, until `release`; false if it can't now
  release(): void;
  load(): void;                          // the disc in front goes into the player
  toShelf(): void;
  toPlayer(): void;
  press(key: Key): void;
  space(): void;                         // play or pause, or, while a disc is on its way, hurry it up
  mute(): void;                          // and back; this and the next two are told as well, as what a key does
  nudge(by: 1 | -1): void;               // the volume, by a step
  jump(seconds: number): void;           // within the song
  says(what: string): void;              // tells what another key did, in the place of what was still to be told
  playTrack(n: number): void;
  seek(seconds: number): void;
  seekBy(seconds: number): void;         // from where it is by now, which the clock only tells with the next frame
  toCome(most: number): { all: number; first: number[]; again: string } | null; // what is still to come on the disc in the player, by the numbers of the songs
  volume(v: number): void;
  play(album: Album, track?: number): void; // that song, or without one the disc as a whole, which goes on where it was
  show(album: Album): void;              // to the front of the shelf
  at(x: number, y: number): Album | null; // the disc that is seen on the shelf at that place in the window
  stands(n: number): Album | undefined;  // which one stands there
  picture(look: Look, canvas: HTMLCanvasElement): void; // draws the player as it is in that look
  hush(): () => void;                    // makes room for another sound; gives what ends that
  lend(frame: ((now: number, dt: number) => boolean) | null, dpr?: number): unknown; // the canvas, while a page covers the room: that draws on it instead, with the renderer of the stage it gets (cd/stage.js), and says whether it has anything to do
  seen(): unknown;                       // the player as it is by now, for the one in a room, which has to look like it (lounge/twin.js)
  settle(): Promise<void>;               // hurries what is under way with a disc; done when it is over
  touch(): void;                         // call inside the tap that will start music, or phones stay silent
}

let engine: Engine | null = null, starting: Promise<Engine | null> | null = null, begun: (e: Promise<Engine | null>) => void; // none, where the room can't be drawn
export const started = new Promise<Engine | null>((ok) => { begun = ok; }); // also for a page that is there before the shelf
const code = import('~/cd/engine.js'); // it is big, so it starts at once and doesn't wait for the page
// What the player can't do itself.
export interface Ask { say(text: string): void; pixels(): void }
export const startEngine = (canvas: HTMLCanvasElement, collection: Collection, ask: Ask) => {
  if (!starting) begun(starting = code.then(({ start }) => start(canvas, collection, ask)).then((e) => (engine = e)));
  return starting;
};
export const touch = () => engine?.touch();
export const greet = async (name: string) => (await starting)?.greet(name);
export const play = async (album: Album, track?: number) => (await starting)?.play(album, track);
export const show = async (album: Album) => (await starting)?.show(album);
export const picture = async (look: Look, canvas: HTMLCanvasElement) => (await starting)?.picture(look, canvas);
export const hush = () => engine?.hush() ?? (() => {});
export const tell = <T>(f: (e: Engine) => T): T | undefined => (engine ? f(engine) : undefined);
