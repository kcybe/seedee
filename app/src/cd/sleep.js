// The SLEEP key: the music ends by itself, after some time, with this song or with this disc. It is the deck that gets quieter and pauses, as when somebody presses
// pause, only slower: the volume isn't touched, and the song that would have followed is never started.
export const SLEEPS = ['off', 15, 30, 60, 'song', 'disc'];
const FADE = 10, SOON = 2; // seconds; and so long a choice stands before anything comes of it, as somebody may be on their way to the one after it
const GAP = 5000; // when this hears nothing for longer while music plays, the computer was asleep

export class Sleep {
  kind = 'off'; ending = false; // `ending`: it gets quieter now
  #deck; #on; #since = [0, 0]; #seen = 0; #timer = 0; #shown = '';

  // on.last(kind): whether what plays is the last there is to hear. on.coming(): nothing sounds, but something is on its way. on.shows(kind, left): what the display says.
  // on.turned(slowly): it begins to get quieter, over some seconds or at once, or somebody is awake after all. on.done(): it is quiet.
  constructor(deck, on) {
    this.#deck = deck; this.#on = on;
    for (const el of deck.els) el.addEventListener('timeupdate', () => this.#look()); // which come in a hidden window too, where timers are held back
    deck.addEventListener('state', () => this.#look());
  }
  /** On to the next choice. `endless`: the disc has no end. */
  press(endless) {
    let n = (SLEEPS.indexOf(this.kind) + 1) % SLEEPS.length;
    if (endless && SLEEPS[n] === 'disc') n = 0;
    this.#set(SLEEPS[n]);
  }
  off() { this.#set('off'); }
  /** Somebody wants music now. Says whether it was about to be quiet, or should have been. */
  wake() { const late = this.ending || (this.kind > 0 && this.#left <= 0); if (late) this.off(); return late; }

  /** A song is over that didn't get quieter first, as nobody could say how long it is. Says whether it was to be the last. */
  end() { const { kind } = this, last = (kind === 'song' || kind === 'disc') && this.#on.last(kind); if (last) this.stop(); return last; }
  /** Nothing comes after this. */
  stop() { this.#fade(0.12); }

  #set(kind) {
    const was = this.ending;
    this.kind = kind; this.ending = false; this.#since = [Date.now(), performance.now()]; this.#seen = Date.now();
    clearInterval(this.#timer); if (kind !== 'off') this.#timer = setInterval(() => this.#look(), 1000);
    this.#show(); if (was) this.#on.turned();
  }
  // By the clock on the wall, which goes on while the computer is asleep. The other one is for when somebody puts that clock back.
  get #gone() { return Math.max(Date.now() - this.#since[0], performance.now() - this.#since[1]) / 1000; }
  get #left() { return this.kind * 60 - this.#gone; }
  #show() {
    const { kind } = this, left = Math.max(0, Math.ceil(this.#left)), text = kind === 'off' ? '' : kind > 0 ? (left > 60 ? `${Math.ceil(left / 60)}` : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`) : kind.toUpperCase();
    if (text !== this.#shown) this.#on.shows(kind, this.#shown = text);
  }

  #look() {
    const { kind } = this, deck = this.#deck, now = Date.now(), slept = now - this.#seen > GAP;
    if (kind === 'off') return;
    this.#seen = now;
    if (this.ending) {
      if (deck.on) this.off(); // something was played meanwhile
      else if (!deck.fading) this.#done();
      else if (slept) deck.pause(); // who opens the computer again doesn't get the rest of it
      return;
    }
    this.#show();
    if (kind > 0) {
      if (this.#left > 0) return;
      if (deck.on) this.#fade(slept ? 0.12 : FADE); else if (!this.#on.coming()) this.#done();
    } else if (deck.on && this.#on.last(kind)) {
      // It is quiet right before the song is over, and not after that: the one that follows without a gap has been started by then.
      const { duration } = deck.el, rest = duration - deck.place;
      if (rest <= Math.min(FADE, duration / 3) + 0.5 && (this.#gone > SOON || rest < SOON)) this.#fade(Math.max(0.12, rest - 0.5));
    }
  }
  #fade(seconds) { this.ending = true; this.#deck.pause(seconds); this.#on.turned(seconds > 1); }
  #done() { this.kind = 'off'; this.ending = false; clearInterval(this.#timer); this.#show(); this.#on.done(); }
}
