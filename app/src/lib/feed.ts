// Songs to try out one by one, half a minute of each. They have a sound of their own, apart from the disc
// in the player: one song plays while the next one is made ready, so that it is there at once.
import { SILENCE } from '~/cd/audio.js';
import { bestOf, getSamples } from './discovery';
import { Live } from './live';
import { cd, hush, sleep } from './player';
import { at as address } from './server';
import { soundOf } from './system';
import type { Sample } from './types';

const CLIP = 30, AHEAD = 4, FADE = 350;
export type Sound = 'loading' | 'playing' | 'paused' | 'blocked' | 'silent'; // `blocked`: the browser wants a tap first
export const feed = new Live({ songs: [] as Sample[], at: 0, back: false, more: 'asked' as 'asked' | 'none' | 'failed', sound: 'loading' as Sound }); // `at` can be one past the last
export const heard = new Live({ part: 0 }); // of the half minute

let whose = '', filling: Promise<void> | null = null, dry = false;
/** More songs when only a few are left. `who` they are for, when the page opens: somebody else gets their own. */
export function fillFeed(who?: string): Promise<void> {
  if (who) dry = false;
  if (who && who !== whose) { whose = who; filling = null; feed.set({ songs: [], at: 0 }); void play(); } // what was offered before is heard no longer
  const { songs, at } = feed.now;
  if (dry || songs.length - at > AHEAD) return Promise.resolve();
  const mine = whose;
  return filling ??= getSamples().then((more) => {
    if (mine !== whose) return;
    const { songs, at } = feed.now; dry = !more.length; feed.set({ songs: [...songs, ...more] });
    if (at >= songs.length) void play(); // the page is open already, and waits for them
  }).finally(() => { if (mine === whose) filling = null; });
}

// ---------- the sound ----------
class Voice {
  el = new Audio(); song: Sample | null = null; from = Infinity; #fade = 0; #found = Promise.resolve(); // `from` is where its half minute begins, once it has that song
  constructor() {
    this.el.preload = 'auto';
    this.el.ontimeupdate = () => { if (this.#counts) progress(this); };
    this.el.onended = () => { if (this.#counts) onward(); };
    // It lets go of the song, also when it isn't its turn yet: then that is asked for anew when it is, or when somebody presses Listen.
    this.el.onerror = () => { if (this.from === Infinity) return; const counts = this.#counts; this.stop(); if (counts) missed(); };
    this.el.onplaying = () => { if (this.#counts && wanted) { misses = 0; feed.set({ sound: 'playing' }); } };
    this.el.onwaiting = () => { if (this.#counts && wanted) feed.set({ sound: 'loading' }); };
    // what is known about a song can be of a longer recording than this one
    this.el.onloadedmetadata = () => { const { duration } = this.el; if (this.from < Infinity && this.from > duration - CLIP / 2) this.el.currentTime = this.from = Math.max(0, duration * 0.3 - 1); };
  }
  get #counts() { return this === now && this.from < Infinity && this.song === feed.now.songs[feed.now.at]; } // what is left of the last song, or of silence, says nothing about the one that is shown
  /** Safari lets an element play later only if it has played inside a tap. */
  touch() { this.stop(); this.el.src = SILENCE; this.el.play().catch(() => {}); }
  ready(d: Sample) { return this.song === d ? this.#found : this.#found = this.#find(d); }
  async #find(d: Sample) {
    this.song = d;
    clearInterval(this.#fade); this.el.pause(); this.from = Infinity;
    const { s } = await bestOf(d).catch(() => ({ s: Math.round((d.ms / 1000) * 0.3) }));
    if (this.song !== d) return;
    this.from = s; this.el.src = address(`/api/stream/${d.pick.id}`); this.el.currentTime = s;
  }
  // Somebody went back to it before it made way for another song, or it was heard to its end. If more than a moment of it was heard, it is
  // loaded anew: sent back in a song, WebKit on Linux now and then never says that it plays. One that is only ready stays as it is.
  again() { if (this.from < Infinity && (this.el.ended || this.el.currentTime > this.from + 0.5)) { this.el.src = this.el.src; this.el.currentTime = this.from; } }
  get over() { return this.from < Infinity && (this.el.ended || this.el.currentTime >= this.from + CLIP); }
  /** Silent, and to be played: if it was still on its way out, the end of that would pause it before it has begun. */
  quiet() { clearInterval(this.#fade); this.el.volume = 0; }
  to(volume: number) {
    clearInterval(this.#fade);
    const { el } = this, was = el.volume, began = performance.now();
    this.#fade = window.setInterval(() => {
      const k = Math.min(1, (performance.now() - began) / FADE);
      el.volume = was + (volume - was) * k;
      if (k === 1) { clearInterval(this.#fade); if (!volume) el.pause(); }
    }, 30);
  }
  stop() { this.song = null; this.from = Infinity; clearInterval(this.#fade); this.el.pause(); this.el.removeAttribute('src'); this.el.load(); }
}
let now = new Voice(), next = new Voice(), misses = 0, wanted = false, away = false, open = false, release = () => {}, stopFollowing = () => {}; // `away`: it waits because nobody can see it

function progress({ el, from }: Voice) {
  const part = (el.currentTime - from) / CLIP;
  heard.set({ part: Math.max(0, Math.min(1, part)) });
  if (part >= 1) onward();
}
// By itself it goes on only while somebody listens: what ends or fails after they have paused leaves it paused.
function onward() { if (wanted) step(1); }
// One that won't play is passed over. Three in a row, and it isn't the songs.
function missed() { if (!wanted) return; if (++misses >= 3) { wanted = false; feed.set({ sound: 'silent' }); } else step(1); }

async function play() {
  const d = feed.now.songs[feed.now.at];
  if (now.song !== d) heard.set({ part: 0 }); // also when it isn't to play: it is shown already
  if (!wanted) return;
  if (!d) return now.to(0);
  if (now.song !== d) { now.to(0); [now, next] = [next, now]; if (now.song === d) now.again(); }
  else if (now.over) { now.again(); heard.set({ part: 0 }); } // paused at its very end, or the last one, and somebody wants it again
  const voice = now, over = () => voice !== now || feed.now.songs[feed.now.at] !== d || !wanted; // it is on its way out: another one has its place, or none has, past the last one
  feed.set({ sound: 'loading' });
  await voice.ready(d);
  if (over() || voice.song !== d) return;
  voice.quiet();
  const trouble = await voice.el.play().then(() => '', (e: Error) => e.name);
  if (over()) return;
  if (trouble === 'NotAllowedError') feed.set({ sound: 'blocked' });
  if (trouble) return; // `onerror` covers the rest
  feed.set({ sound: 'playing' }); voice.to(cd.now.volume ** 2);
  const after = feed.now.songs[feed.now.at + 1];
  if (after) void next.ready(after);
}

/** To the next song, or back. After the last one it waits for more; 0 asks for those again. `sounds`: whether it is to play, too; once they have left, nothing does. */
export function step(by: 1 | -1 | 0, sounds = true) {
  const at = feed.now.at + by;
  if (at < 0 || at > feed.now.songs.length) return;
  if (feed.now.sound === 'blocked') touchFeed();
  wanted = open && sounds; feed.set({ at, back: by < 0, more: 'asked' }); void play();
  fillFeed().then(() => 'none' as const, () => 'failed' as const).then((more) => { feed.set({ more }); });
}
export function pauseFeed() { wanted = away = false; now.to(0); feed.set({ sound: 'paused' }); }
export function resumeFeed() { if (feed.now.sound === 'blocked') touchFeed(); wanted = true; misses = 0; void play(); }
/** Call this inside the tap that opens it, or songs play only as long as somebody keeps tapping. */
export function touchFeed() { now.touch(); next.touch(); }

/** The disc in the player waits while this is open, and goes on when it closes. */
export function openFeed() {
  release = hush(); open = wanted = true; feed.set({ sound: 'loading' });
  // a disc that was still on its way into the player begins meanwhile, and waits as well
  let playing = cd.now.playing;
  const stop = cd.follow(() => { if (cd.now.playing && !playing && wanted) release = hush(); playing = cd.now.playing; });
  const look = () => { if (document.hidden && wanted) { pauseFeed(); away = true; } else if (!document.hidden && away && !wanted) resumeFeed(); };
  document.addEventListener('visibilitychange', look);
  const outside = soundOf({ play: resumeFeed, pause: pauseFeed, nexttrack: () => step(1), previoustrack: () => step(-1) });
  const show = () => {
    const { songs, at, sound } = feed.now, d = songs[at];
    outside.tell({ state: d && (sound === 'playing' || sound === 'loading') ? 'playing' : 'paused', song: d ? { title: d.pick.title, artist: d.artist, album: d.title, artwork: d.art ? [{ src: new URL(d.art, location.href).href }] : [] } : null });
  };
  show();
  let { nights } = sleep.now; const quiet = sleep.follow(() => { if (sleep.now.nights !== nights) { nights = sleep.now.nights; pauseFeed(); } }); // the time is up, whatever it is that plays
  const stops = [stop, quiet, feed.follow(show), outside.end, () => document.removeEventListener('visibilitychange', look)];
  stopFollowing = () => stops.forEach((f) => f());
  void play();
}
export function closeFeed() {
  open = wanted = false; stopFollowing(); now.stop(); next.stop(); heard.set({ part: 0 });
  if (feed.now.sound !== 'paused') release(); // somebody who paused it wants it quiet
  release = () => {};
}
/** The disc stays as it is, because somebody chose another one. */
export const leaveQuietly = () => { release = () => {}; };
