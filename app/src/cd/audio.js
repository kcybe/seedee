import { Sounds } from './sounds.js';
import { ease } from './watch.js';

// Two channels: on Linux, WebKit crashes when one-channel sound is followed by a stereo song.
export const SILENCE = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAIAQB8AAAB9AAAEABAAZGF0YQgAAAAAAAAAAAAAAA==';

// where each bar of the display begins among the frequencies
const EDGES = Array.from({ length: 16 }, (_, i) => Math.floor(1.5 * 1.42 ** i));

// One <audio> element through Web Audio, so the player's display can show the
// real spectrum. The small sounds (sounds.js) go the same way out, past the display.
export class Deck extends EventTarget {
  constructor() {
    super();
    const el = this.el = new Audio();
    el.crossOrigin = 'anonymous'; el.preload = 'auto';
    this.volume = 0.8; this.playing = false; this.fading = false; this.level = 0; this.current = '';
    this.meant = false; // whether we want it to play, whatever the browser makes of it
    let told = false; // of a pause since it last began
    this.bands = new Float32Array(15); this.sounds = new Sounds();
    el.addEventListener('ended', () => this.dispatchEvent(new Event('ended')));
    // el.error is already gone when this is a late report about the song before
    el.addEventListener('error', () => { if (el.error && this.current) this.dispatchEvent(new CustomEvent('fail', { detail: this.current })); });
    let stuck = null; // where it waits for more of the song
    const say = (e) => { stuck = e === 'waiting' ? el.currentTime : null; if (this.current) this.dispatchEvent(new Event(e)); };
    for (const e of ['waiting', 'playing']) el.addEventListener(e, () => say(e));
    // WebKit on Linux can say it waits and never that it plays again, while the music goes on
    el.addEventListener('timeupdate', () => { if (stuck !== null && !el.paused && !el.seeking && el.currentTime > stuck + 0.25) say('playing'); });
    // WebKit pauses music that can't be heard yet, like a song that still loads, when its window is hidden. That is the pause
    // the element hasn't told of at this moment. One it has told of, like for a phone call, is left alone.
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.meant && el.paused && !told && !el.ended) this.play(); });
    // Once the window is back it plays whatever played last, also what we paused or took out meanwhile.
    el.addEventListener('play', () => { told = false; if (!this.meant && el.src !== SILENCE) el.pause(); });
    el.addEventListener('pause', () => { told = el.paused; });
    for (const e of ['play', 'pause', 'playing']) el.addEventListener(e, () => { this.playing = !el.paused && el.src !== SILENCE; this.dispatchEvent(new Event('state')); });
    // The small sounds may be heard from the first press on. Unlike music they leave what else plays on a phone alone.
    const pressed = () => {
      const { audioSession: session, userActivation: allowed } = navigator;
      if (allowed?.isActive === false || this.ctx?.state === 'running') return;
      if (this.ctx && !this.on && session?.type === 'playback') session.type = 'auto'; // our music stopped, and another app's may play by now
      this.wake();
    };
    for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, pressed, { capture: true, passive: true });
  }
  // Whether the listener wants music. That is over once pause is pressed, though the sound still fades.
  get on() { return !this.el.paused && !this.fading; }
  wake() {
    if (!this.ctx) {
      const c = this.ctx = new AudioContext();
      this.an = c.createAnalyser(); this.an.fftSize = 1024; this.an.smoothingTimeConstant = 0.78;
      this.gain = c.createGain(); this.gain.gain.value = 0;
      this.master = c.createGain(); this.master.gain.value = this.volume ** 2; // as setVolume has it
      c.createMediaElementSource(this.el).connect(this.an);
      this.an.connect(this.gain).connect(this.master).connect(c.destination);
      this.bins = new Uint8Array(this.an.frequencyBinCount);
      this.sounds.out = this.master;
    }
    if (this.ctx.state !== 'running') { this.sounds.woken = performance.now(); this.ctx.resume().catch(() => {}); }
  }
  // Must run inside the click that starts a disc: the music begins seconds later.
  unlock() {
    this.wake();
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // sound even with the ring switch on silent
    // Safari only lets an element play later if it has already played inside a tap
    if (!this.primed && !this.current) {
      this.primed = true;
      this.el.src = SILENCE; this.el.play().then(() => { if (this.el.src === SILENCE) this.el.pause(); }).catch(() => { this.primed = false; });
    }
  }
  // Start buffering, to play from `from`. A song that is already buffering carries on; one that failed is tried again.
  // `free` is called once `src` is no longer needed.
  cue(src, from = 0, free = null) {
    this.current = new URL(src, location.href).href;
    if (this.el.src !== this.current || this.el.error) { this.el.src = src; this.el.currentTime = from; }
    this.free?.(); this.free = free;
    return this.current;
  }
  // `place`: where the song that goes was, if it is to come back there.
  clear(place = 0) {
    this.#still();
    this.current = ''; this.meant = false;
    this.el.pause();
    this.el.removeAttribute('src');
    this.el.load();
    this.free?.(); this.free = null;
    this.el.currentTime = place;
    this.playing = false;
    this.dispatchEvent(new Event('state'));
  }
  async play(fade = 0.08) {
    this.meant = true;
    this.unlock();
    this.#ramp(1, fade);
    try { await this.el.play(); } catch (e) { if (e.name === 'NotAllowedError') this.dispatchEvent(new Event('blocked')); } // 'fail' covers the rest
  }
  pause(fade = 0.12) {
    this.meant = false;
    if (!this.ctx) return;
    this.#ramp(0, fade);
    this.fading = true; this.t = setTimeout(() => { this.fading = false; this.el.pause(); }, fade * 1000);
  }
  #still() { clearTimeout(this.t); this.fading = false; }
  #ramp(v, s) {
    this.#still();
    const g = this.gain.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + s);
  }
  setVolume(v) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.02); }

  analyse(dt) {
    if (!this.ctx || !this.playing) { for (let i = 0; i < 15; i++) this.bands[i] = ease(this.bands[i], 0, 0.15, dt, 0.001); this.level = ease(this.level, 0, 0.1, dt, 0.001); return; }
    this.an.getByteFrequencyData(this.bins);
    for (let i = 0; i < 15; i++) {
      const a = EDGES[i], b = Math.max(a + 1, EDGES[i + 1]);
      let s = 0; for (let k = a; k < b && k < this.bins.length; k++) s = Math.max(s, this.bins[k]);
      this.bands[i] = Math.min(1, Math.max(0, (s / 255 - 0.28) * (1.05 + i * 0.05)));
    }
    this.level = ease(this.level, Math.max(this.bands[0], this.bands[1], this.bands[2]), 0.35, dt, 0.001);
  }

  browse(haste = 0) { this.sounds.pass(haste); }
}
