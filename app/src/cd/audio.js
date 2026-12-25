import { loaded, measure } from './meter.js';
import { Sounds } from './sounds.js';
import { toneBetween } from './tone.js';
import { ease } from './watch.js';

// Two channels: on Linux, WebKit crashes when one-channel sound is followed by a stereo song.
export const SILENCE = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAIAQB8AAAB9AAAEABAAZGF0YQgAAAAAAAAAAAAAAA==';

// where each bar of the display begins among the frequencies
const EDGES = Array.from({ length: 16 }, (_, i) => Math.floor(1.5 * 1.42 ** i));

// How near the end a song is when the next one is buffered, when the meeting of the two is timed (before the element
// says it is over), and when the next one is started: so early that a page busy drawing is still in time, and a second
// earlier where it has to be loaded again first (see #anew). LATEST is the longest a song can be held back.
const NEAR = 25, PLAN = 4, LATEST = 4; // seconds
const STORE = 0.1; // how long an element that begins anew is left unconnected (see #unplug)
const median = (all) => all.toSorted((a, b) => a - b)[all.length >> 1];
// WebKit on Linux, which the app there runs in, says it is further in a song than what is heard of it, by about a second.
// By how much is measured there, and only there: elsewhere a slow moment would pass for it.
const AHEAD = /X11.*AppleWebKit(?!.*(Chrome|Chromium))/.test(navigator.userAgent);
const lead = (s) => (AHEAD && s > 0.1 ? Math.min(2.5, s) : 0);
// Whether a song that has waited plays late (see #anew). The app finds out (lib/desktop.ts); a page can't tell.
export const waited = { late: AHEAD };
const early = () => (waited.late ? 2.5 : 1.5);
// whether the element has the song from `at` on for more than a moment, so that it isn't the file that it waits for
const has = ({ buffered: b }, at) => Array.from({ length: b.length }, (_, i) => b.start(i) <= at && b.end(i) > at + 2).includes(true);

// Goes on at `at`. An element that doesn't know its song yet is told only once it does: WebKit on Linux, told any
// sooner, mostly never gets going. Until then it says that it is there, so nobody takes it for the beginning.
const goOn = (el, at) => {
  el.unplace?.();
  if (!at || el.readyState) return void (el.currentTime = at);
  el.currentTime = 0; // whatever it was told before
  const known = () => { el.unplace(); el.currentTime = at; };
  Object.defineProperty(el, 'currentTime', { configurable: true, get: () => at, set: (to) => { at = to; } });
  el.addEventListener('loadedmetadata', known);
  el.unplace = () => { el.removeEventListener('loadedmetadata', known); delete el.currentTime; el.unplace = null; };
};

// Two <audio> elements through Web Audio, so the player's display can show the real spectrum, and so that one
// song can follow another without a gap: while one is heard, the other buffers the next, starts it a moment
// before the end and holds it back by just so much that the two meet. `el` is the one that is heard, and all
// that is asked about the song goes by it. The small sounds (sounds.js) go the same way out, past the display.
// A song that is louder or quieter than others is turned down or up in its own element's way to the display,
// by a gain of its own, so that two that meet each keep theirs.
export class Deck extends EventTarget {
  #next = null;      // what the other element has: { name, src, url, failed }
  #hand = null;      // the meeting that is planned: { end, bias, alarm, going }, with `end` on the clock of the audio
  #clocks = [];      // that clock less the place in the song, the last few times
  #began = null;     // when the song was last told to play, and where it was then
  #stuck = null;     // where it waits for more of the song
  #bias = 0;         // by how much it is ahead of itself: it says a song ended while that still sounds
  #primed = new Set();
  #turning = false;  // the end is here, and what follows is asked for
  #cut = false;      // paused just as it ended: play goes on to the next
  #trims = [];       // the gain nodes of the elements that have needed one
  #wait = null;      // until it is known how loud the song is that was cued, and it may be started
  #owed = false;     // play had to wait for that, and the element hasn't started since
  #gains = [0, 0, 0, 0, 0]; // of the tone control
  #taps = null;      // on Linux, what takes each element's sound into the audio graph, and `sources` what goes on from it
  #seen = {};        // where the song was at the last look, since when, and how often it was loaded afresh

  constructor() {
    super();
    this.els = [new Audio(), new Audio()]; this.el = this.els[0];
    this.volume = 0.8; this.playing = false; this.fading = false; this.level = 0; this.current = '';
    this.meant = false; // whether we want it to play, whatever the browser makes of it
    this.bands = new Float32Array(15); this.sounds = new Sounds();
    for (const el of this.els) this.#follow(el);
    // WebKit pauses music that can't be heard yet, like a song that still loads, when its window is hidden. That is the pause
    // the element hasn't told of at this moment. One it has told of, like for a phone call, is left alone.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden || !this.meant) return;
      const { el } = this, spare = this.#spare;
      if (el.paused && !el.told && !el.ended) this.play();
      else if (this.#hand?.going && spare.paused && !spare.told) this.#drop(); // the meeting is timed anew
    });
    // The small sounds may be heard from the first press on. Unlike music they leave what else plays on a phone alone.
    const pressed = () => {
      const { audioSession: session, userActivation: allowed } = navigator;
      if (allowed?.isActive === false || this.ctx?.state === 'running') return;
      if (this.ctx && !this.on && session?.type === 'playback') session.type = 'auto'; // our music stopped, and another app's may play by now
      this.wake();
    };
    for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, pressed, { capture: true, passive: true });
  }
  #follow(el) {
    el.crossOrigin = 'anonymous'; el.preload = 'auto'; el.lag = 0; el.trim = 1; el.meter = null; el.cold = 0; // how long it is held back, and what its sound is multiplied by
    el.addEventListener('pause', () => el.meter?.tell()); // also when it has ended, or is left for the next one
    const heard = (e, f) => el.addEventListener(e, () => { if (el === this.el) f(); });
    const say = (e) => { this.#stuck = e === 'waiting' ? el.currentTime : null; if (this.current) this.dispatchEvent(new Event(e)); };
    heard('ended', () => this.#ended());
    heard('waiting', () => { this.#afresh(); say('waiting'); });
    heard('playing', () => say('playing'));
    heard('seeking', () => {
      const over = el.paused && !!this.#hand; // it had ended, and is wanted again after all
      this.#afresh(); this.#hold(el, 0);
      if (over) this.play();
    });
    heard('timeupdate', () => {
      if (!el.seeking && this.#ranOff()) return; // one that was on its way when it was told to jump comes before 'seeking'
      // WebKit on Linux can say it waits and never that it plays again, while the music goes on
      if (this.#stuck !== null && !el.paused && !el.seeking && el.currentTime > this.#stuck + 0.25) say('playing');
      this.#watch();
    });
    // an element that ends says it is paused, which is nothing to tell while the end of the song is still to be heard
    for (const e of ['play', 'pause', 'playing']) heard(e, () => { if (!(el.ended && (this.#hand || el.lag + this.#bias))) this.#state(!el.paused && el.src !== SILENCE); });
    // Once the window is back it plays whatever played last, also what we paused or took out meanwhile, or the one that waits.
    el.addEventListener('play', () => { el.told = false; if (el.src !== SILENCE && !(el === this.el ? this.meant : this.#hand?.going)) el.pause(); });
    el.addEventListener('pause', () => { el.told = el.paused; });
    if (AHEAD) {
      el.addEventListener('loadstart', () => { el.sought = null; el.cold = 0; });
      el.addEventListener('loadeddata', () => { el.cold = performance.now(); }); // loaded, and not played yet: see #anew
      el.addEventListener('playing', () => { el.cold = 0; });
      el.addEventListener('seeking', () => { el.sought = { src: el.src, to: el.currentTime, when: this.ctx?.currentTime }; }); // see #ranOff
      for (const e of ['loadstart', 'seeking']) el.addEventListener(e, () => this.#unplug(el));
      for (const e of ['playing', 'seeked', 'timeupdate']) el.addEventListener(e, () => this.#plug(el));
    }
    // el.error is already gone when this is a late report about the song before. What the other element can't load is nobody's news.
    el.addEventListener('error', () => {
      if (!el.error) return;
      if (el === this.el) { if (this.current && !this.#reread(el)) this.dispatchEvent(new CustomEvent('fail', { detail: this.current })); }
      else if (this.#next && el.src === this.#next.url) { this.#drop(); this.#next.failed = true; }
    });
  }
  #state(playing) { this.playing = playing; this.dispatchEvent(new Event('state')); }
  get #spare() { return this.els[this.el === this.els[0] ? 1 : 0]; }
  /** Where the song is that is heard. One that met the song before it is held back a little, until it is sought in. */
  get place() {
    const { el, ctx } = this, at = Math.max(0, el.currentTime - el.lag);
    if (el.seeking) return el.currentTime;
    // over for the element, but what is held back of it is still to be heard
    return el.ended ? Math.max(at, el.duration - Math.max(0, (this.#hand?.end ?? 0) - ctx.currentTime)) : at;
  }
  // Whether the listener wants music. That is over once pause is pressed, though the sound still fades.
  get on() { return (!this.el.paused || (this.el.ended && !!this.#hand) || (this.#owed && this.meant)) && !this.fading; }
  wake() {
    if (!this.ctx) {
      const c = this.ctx = new AudioContext();
      loaded(c).catch(() => {}); // at once, while nothing plays yet (meter.js). Without it songs are only not measured.
      this.an = c.createAnalyser(); this.an.fftSize = 1024; this.an.smoothingTimeConstant = 0.78;
      this.gain = c.createGain(); this.gain.gain.value = 0;
      this.master = c.createGain(); this.master.gain.value = this.volume ** 2; // as setVolume has it
      this.sources = this.els.map((el) => c.createMediaElementSource(el));
      if (AHEAD) {
        this.#taps = this.sources;
        this.sources = this.#taps.map((tap) => { const to = c.createGain(); tap.connect(to); return to; });
      }
      this.delays = this.els.map((_, i) => this.#delay(i));
      this.tone = toneBetween(c, this.an, this.gain); this.tone.set(this.#gains);
      this.gain.connect(this.master).connect(c.destination);
      this.bins = new Uint8Array(this.an.frequencyBinCount);
      this.sounds.out = this.master;
      if (AHEAD) this.#look();
    }
    if (this.ctx.state !== 'running') { this.sounds.woken = performance.now(); this.ctx.resume().catch(() => {}); }
  }
  setTone(gains) { this.#gains = gains; this.tone?.set(gains); }
  // Must run inside the click that starts a disc: the music begins seconds later.
  unlock() {
    this.wake();
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // sound even with the ring switch on silent
    // Safari only lets an element play later if it has already played inside a tap
    for (const el of this.els) if (!this.#primed.has(el) && !(el === this.el ? this.current : this.#next)) {
      this.#primed.add(el);
      el.src = SILENCE; el.play().then(() => { if (el.src === SILENCE) el.pause(); }).catch(() => this.#primed.delete(el));
    }
  }
  // Start buffering, to play from `from`. A song that is already buffering carries on; one that failed is tried again.
  // `free` is called once `src` is no longer needed. What the other element has ready is taken from there.
  // `level`: how loud it is, as #trim takes it, or a promise of that. It counts for a song that is new to the element.
  cue(src, from = 0, free = null, level = null) {
    const url = new URL(src, location.href).href, took = !from && this.#next?.url === url && !!this.ready(this.#next.name);
    this.current = url; this.#cut = false; this.#owed = false;
    if (took) { this.#take(); this.#wait = null; }
    else {
      this.#drop();
      // one that isn't buffering yet is given up, or it could come to hold what plays here by then
      if (this.#next && (this.#next.failed || !this.#next.url)) this.#next = null;
      if (this.el.src !== url || this.el.error) { this.el.src = src; goOn(this.el, from); this.#hold(this.el, 0); this.#await(this.el, level); }
      this.el.free?.(); this.el.free = free;
    }
    this.#clocks = []; this.#began = null; this.#stuck = null; this.#seen = {};
    // It has been playing for a moment, unheard, so it says nothing of that by itself. Said once who asked for it has its address.
    if (took && !this.el.paused) queueMicrotask(() => this.el.dispatchEvent(new Event('playing')));
    return url;
  }
  #take() {
    const was = this.el, now = this.#spare;
    if (this.#turning) {
      this.#silence(this.#hand.alarm); this.#hand = null;
      setTimeout(() => { if (this.el !== was) was.pause(); }, (now.lag + 0.3) * 1000); // its length may have been told short
    } else { this.#drop(); was.pause(); }
    this.el = now; this.#next = null;
  }
  // The other element is to get the song called `name`, unless it has it, had it and that failed, or still sounds.
  expect(name) {
    if (this.#next?.name === name) return false;
    this.forget();
    if (!this.#spare.paused) return false;
    this.#next = { name };
    return true;
  }
  get expecting() { return !!this.#next; }
  // What is made ready for next is made ready anew, unless it is being started already.
  renew() { if (!this.#hand?.going) this.forget(); }
  // What was to come next isn't any more. The end of a song that is still being heard out stays as it is.
  forget() { if (!this.#hand?.tail) this.#drop(); this.#next = null; }
  prepare(name, src, free, level = null) {
    const el = this.#spare;
    if (this.#next?.name !== name || this.#next.url) return free();
    el.unplace?.(); el.src = src; this.#hold(el, 0); this.#trim(el, level);
    el.free?.(); el.free = free;
    Object.assign(this.#next, { src, url: el.src });
  }
  /** What the other element has of the song called `name`, if it can be played from there. */
  ready(name) { const n = this.#next, el = this.#spare; return n?.url && n.name === name && !n.failed && !el.error && this.#primed.has(el) ? { src: n.src } : null; }

  // ---------- the two sides of a song ----------
  // WebKit on Linux keeps what each side of a song has for Web Audio in a store of its own, and takes from one and then
  // the other. While the stores are all but empty, one can still have something and the other nothing, and from then on
  // the sides are a few milliseconds apart. So an element that begins anew, or somewhere else in its song, is left
  // unconnected for a moment: by the time the first is taken there is something in both.
  #unplug(el) {
    el.due = null;
    if (el.out || !this.#taps) return;
    el.out = true; this.#taps[this.els.indexOf(el)].disconnect();
  }
  #plug(el) {
    if (!el.out || el.due || el.paused || el.seeking) return;
    const due = el.due = {}, i = this.els.indexOf(el);
    this.#alarm(this.ctx.currentTime + STORE, () => {
      if (el.due !== due) return; // it began anew again meanwhile
      el.due = null; el.out = false; this.#taps[i].connect(this.sources[i]);
    });
  }

  // ---------- an element that has waited ----------
  // Sound on Linux goes out through PulseAudio's library, with PipeWire too. In version 16 of it (Ubuntu 22.04 and 24.04,
  // and the AppImage, which has its own) a stream that was made and not started yet counts the time all the same, so an
  // element that hasn't played since it was loaded stands for as long as it had waited, once it is told to play.
  // Mended in 17: https://gitlab.freedesktop.org/pulseaudio/pulseaudio/-/issues/1383 and .../-/merge_requests/745
  // Neither a seek nor having played a moment unheard can be relied on to stop that. One that is loaded again as it is
  // told to play goes at once, so that is what is done with one that has waited.
  #anew(el) {
    if (!waited.late || !el.paused || !el.cold || el.readyState < 3 || performance.now() - el.cold < 500) return false;
    const at = el.currentTime;
    el.load();
    if (at) goOn(el, at);
    return true;
  }

  // ---------- from one song to the next ----------
  #delay(i) { const d = this.ctx.createDelay(LATEST); d.delayTime.value = this.els[i].lag; (this.#trims[i] ?? this.sources[i]).connect(d).connect(this.an); return d; }
  // An element gets a song, and with it `level`: `gain`, by which its sound is multiplied, and `heard`, if how loud it is
  // should be measured. All of it is set while the element is silent, and then stays. A song that is left as it is gets no node.
  #trim(el, level) {
    el.meter?.close(); el.meter = null; el.trim = level?.gain ?? 1;
    if (!this.ctx) return;
    const i = this.els.indexOf(el), source = this.sources[i];
    if (!this.#trims[i] && el.trim !== 1) {
      const trim = this.#trims[i] = this.ctx.createGain();
      source.disconnect(this.delays[i]); source.connect(trim).connect(this.delays[i]);
    }
    if (this.#trims[i]) this.#trims[i].gain.value = el.trim; // before the delay, so what it still holds stays as loud as it was
    if (level?.heard) el.meter = measure(this.ctx, source, el, level.heard);
  }
  // The same for the element that is about to be heard, which may not be told yet. play() waits for it.
  #await(el, level) {
    this.#wait = null;
    if (!level?.then) return this.#trim(el, level);
    this.#trim(el, null);
    const wait = this.#wait = level.then((l) => { if (this.#wait === wait) { this.#wait = null; this.#trim(el, l); } });
  }
  #hold(el, s) { el.lag = Math.min(LATEST, Math.max(0, s)); if (this.delays) this.delays[this.els.indexOf(el)].delayTime.value = el.lag; }
  // As the song goes on: where its end will be on the clock of the audio, and what is to be done by then.
  #watch() {
    const { el, ctx } = this, { currentTime: at, duration } = el;
    if (!ctx || !this.on || el.seeking || this.#stuck !== null || !Number.isFinite(duration)) return;
    // how far ahead it says it is shows a moment after it was told to play. A wait for the file only hides it.
    if (this.#began && ctx.currentTime - this.#began[0] > 0.3) { const [t, from] = this.#began; this.#bias = lead(at - from - (ctx.currentTime - t)) || this.#bias; this.#began = null; }
    if (at < duration - 0.05) { this.#clocks.push(ctx.currentTime - at); if (this.#clocks.length > 8) this.#clocks.shift(); }
    if (duration - at < Math.min(NEAR, Math.max(8, duration / 2))) this.dispatchEvent(new Event('near'));
    if (this.#hand?.going || !this.#clocks.length || !this.ready(this.#next?.name) || this.#spare.readyState < 4) return;
    const end = median(this.#clocks) + duration + this.#bias + el.lag;
    if (end - this.#bias - el.lag - ctx.currentTime > PLAN) return;
    this.#drop();
    const hand = this.#hand = { end, bias: this.#bias };
    // A busy page hears from its alarm late, so what is due is done now and not left to a new one each time.
    if (end - early() <= ctx.currentTime) this.#go(hand); else hand.alarm = this.#alarm(end - early(), () => this.#go(hand));
  }
  // A call at a moment on the clock of the audio, which the timers of a hidden page are not held to.
  #alarm(at, then) {
    const n = this.ctx.createConstantSource();
    n.offset.value = 0; n.connect(this.ctx.destination);
    n.onended = () => { n.disconnect(); then(); };
    n.start(); n.stop(Math.max(this.ctx.currentTime, at));
    return n;
  }
  #silence(alarm) { alarm.onended = null; alarm.stop(); alarm.disconnect(); }
  // The next song starts now, held back until the end of this one.
  #go(hand) {
    if (this.#hand !== hand || hand.going) return;
    const el = this.#spare, called = this.ctx.currentTime;
    hand.going = true;
    this.#hold(el, hand.end - called);
    // how far one says it is ahead of itself shows from when it goes, which for one that loads first is later
    let went = called;
    if (this.#anew(el)) el.addEventListener('playing', () => { went = this.ctx.currentTime; }, { once: true });
    el.play().catch(() => { if (this.#hand === hand) { this.#drop(); this.#next.failed = true; } });
    hand.alarm = this.#alarm(hand.end, () => this.#turn(hand));
    // How long to hold it is known better once it moves. What both elements are ahead of themselves by falls out.
    const seen = [], measure = () => {
      if (this.#hand !== hand) return;
      if (!el.paused && el.currentTime > 0) seen.push(this.ctx.currentTime - el.currentTime);
      if (seen.length < 6 && this.ctx.currentTime < hand.end - 0.02) return setTimeout(measure, 10);
      if (!seen.length) return;
      const zero = median(seen), read = went - zero; // where it says it was when it began
      this.#hold(el, hand.end - hand.bias - zero);
      this.#bias = lead(read) || this.#bias; // one that hasn't jumped ahead yet tells nothing
      if (Math.abs(this.#bias - hand.bias) > 0.1) { this.#silence(hand.alarm); hand.end += this.#bias - hand.bias; hand.bias = this.#bias; hand.alarm = this.#alarm(hand.end, () => this.#turn(hand)); }
    };
    setTimeout(measure, 10);
  }
  // The end is here. Whoever listens says what follows; if that is what the other element plays, it is taken over as it is.
  #turn(hand) {
    if (this.#hand !== hand) return;
    const was = this.el;
    this.#turning = true; this.dispatchEvent(new Event('ended')); this.#turning = false;
    if (this.el !== was) return;
    this.#drop();
    if (was.ended) this.#state(false); // nothing has followed, not yet at least
  }
  #ended() {
    if (this.#ranOff()) return;
    const { el, ctx } = this, hand = this.#hand;
    // The meeting is under way and says so itself. Unless the song ended long before it was due: then its length was wrong.
    if (hand && ctx.currentTime > hand.end - hand.bias - el.lag - 0.5) {
      if (!hand.tail && ctx.currentTime >= hand.end - early()) this.#go(hand); // it is due, and the alarm for it still on its way
      return void setTimeout(() => this.#turn(hand), (hand.end - ctx.currentTime) * 1000 + 250); // should that one not come
    }
    this.#drop();
    if (this.fading && this.#next) return void (this.#cut = true);
    // What is still to be heard of it: what is held back, or hasn't come out yet. Until then it can be paused like any other.
    const rest = el.lag + this.#bias + (this.#taps ? STORE : 0);
    if (this.fading || !rest) return void this.dispatchEvent(new Event('ended'));
    const tail = this.#hand = { end: ctx.currentTime + rest, bias: this.#bias, tail: true };
    tail.alarm = this.#alarm(tail.end, () => this.#turn(tail));
  }
  // No meeting after all. One that had started goes back to its beginning, and stays buffered.
  #drop() {
    const hand = this.#hand;
    if (!hand) return;
    this.#hand = null; this.#silence(hand.alarm);
    if (!hand.going) return;
    const el = this.#spare;
    el.pause(); el.currentTime = 0; el.lag = 0;
    // and with a new delay, so that nothing of it is left to come out later
    const i = this.els.indexOf(el);
    (this.#trims[i] ?? this.sources[i]).disconnect(this.delays[i]); this.delays[i].disconnect(); this.delays[i] = this.#delay(i);
  }
  #afresh() { this.#drop(); this.#clocks = []; this.#began = null; }

  // ---------- a song that won't get going ----------
  // WebKit on Linux now and then stands still a moment into a song, or after a jump: not paused, all of it there, and
  // silent. Only loading it afresh gets it going. A look every second, by the clock of the audio, which a hidden window
  // doesn't slow. Three tries, so that nothing goes round for ever.
  #look() {
    const { el, ctx } = this, { currentTime: at, src } = el, seen = this.#seen, other = src !== seen.src;
    if (other || at > seen.stood + 3) seen.tries = 0; // 3 s: more than it can claim without having got going (see lead)
    if (other || at !== seen.at || !this.meant || el.paused || el.seeking || !has(el, at)) Object.assign(seen, { src, at, since: ctx.currentTime });
    // it says it is about a second further than what was heard of it
    else if (ctx.currentTime - seen.since > 2.5 && seen.tries < 3) { seen.tries++; seen.stood = at; seen.since = ctx.currentTime; this.#reload(at > 2.5 ? at - 1 : 0); }
    this.#alarm(ctx.currentTime + 1, () => this.#look());
  }
  #reload(at) {
    const { el } = this;
    el.load();
    this.#afresh(); this.#hold(el, 0);
    if (at) goOn(el, at);
    if (this.meant) el.play().catch(() => {}); // 'fail' covers the rest
  }

  // It also now and then counts through the rest of a song in half a second after a jump, and says that it has ended,
  // while what is heard goes on from where the jump went. No song gets further than the time that has passed: one that
  // says so is loaded afresh, where it would be by now. Three times for each address, since a song whose length was told
  // wrong can look the same, and has to end some time.
  #ranOff() {
    const { el, ctx } = this, { sought } = el;
    if (sought?.src !== el.src) return false; // no jump, or one in the song before
    const passed = ctx.currentTime - sought.when;
    if (!(passed < 10 && el.currentTime - sought.to > passed + 5)) return false;
    if (el.ran !== el.src) { el.ran = el.src; el.runs = 0; }
    if (el.runs++ >= 3) return false;
    el.sought = null;
    this.#reload(sought.to + passed);
    return true;
  }

  // It also says now and then that it can't play a song that is kept here, before it has read any of it, and often says
  // it again at once. Loaded again it mostly plays, the second or third time if not the first. Three times for each
  // address, so that a file which really is broken is still told of.
  #reread(el) {
    if (!AHEAD || el.error.code !== 4 || el.readyState || !el.src.startsWith('blob:')) return false;
    if (el.reread !== el.src) { el.reread = el.src; el.rereads = 0; }
    if (el.rereads++ >= 3) return false;
    el.load();
    if (this.meant && !this.#wait) el.play().catch(() => {}); // else play() does it
    return true;
  }

  // `place`: where the song that goes was, if it is to come back there.
  clear(place = 0) {
    this.#still(); this.#afresh();
    this.current = ''; this.meant = false; this.#next = null; this.#cut = false;
    this.#wait = null;
    for (const el of this.els) { el.unplace?.(); this.#trim(el, null); el.pause(); el.removeAttribute('src'); el.load(); el.free?.(); el.free = null; this.#hold(el, 0); }
    this.el.currentTime = place;
    this.#state(false);
  }
  async play(fade = 0.08) {
    this.meant = true;
    if (this.#cut) { this.#cut = false; if (this.el.ended) return void this.dispatchEvent(new Event('ended')); }
    this.unlock();
    this.#ramp(1, fade);
    // A song that refuses can do so before the wait is over. Then it never starts, and is on all the same: what
    // hears of the refusal (song.js) goes on to the next upload only if the music is meant to be playing.
    if (this.#wait) { this.#owed = true; const cued = this.current; await this.#wait; if (!this.meant || this.current !== cued) return; }
    const { el } = this, from = el.currentTime;
    if (this.#anew(el)) el.addEventListener('playing', () => { this.#began = [this.ctx.currentTime, from]; }, { once: true });
    else if (el.paused) this.#began = [this.ctx.currentTime, from];
    try { await this.el.play(); this.#owed = false; } catch (e) { if (e.name === 'NotAllowedError') { this.#owed = false; this.dispatchEvent(new Event('blocked')); } } // 'fail' covers the rest
  }
  pause(fade = 0.12) {
    this.meant = false;
    if (!this.ctx) return;
    this.#afresh();
    this.#ramp(0, fade);
    this.fading = true; this.t = setTimeout(() => {
      const { el } = this;
      this.fading = false; el.pause();
      if (el.lag && !el.ended) el.currentTime = this.place; // what was still on its way out is heard again
      this.#hold(el, 0);
      if (el.ended) { this.#cut = !!this.#next; this.#state(false); } // it was over already, or got there while it faded
    }, fade * 1000);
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
