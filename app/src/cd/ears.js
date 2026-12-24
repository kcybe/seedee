// Notices what is really heard, from the place in the song and not from the clock on the wall: a pause, a
// jump and a song that is still loading don't count, and going back to hear something again does.
//
// What a play is, for the whole app: one time that somebody listens to a song. It counts from thirty
// seconds of sound, or half of a song that is shorter than a minute. It ends when another song begins, when
// this one ends or starts from the beginning again, or once as much was heard of it as there is.
export const counts = (heard, ms) => heard >= Math.min(30_000, ms ? ms / 2 : Infinity);
const EVERY = 5000; // so much more is heard before it is told again, in case the window is gone before it is over

export class Ears {
  #deck; #who; #tell; #clock;
  #song = null; #disc = null;      // what is on: a play, but for when it began and what was heard; and the disc in the player
  #for = null;                     // who is listening
  #at = 0; #heard = 0; #told = 0;
  #el = null;                      // the element that was listened to
  #length = 0;                     // of what plays, which can differ from what the record says
  #place = 0; #then = 0;           // where the song was when we last listened, and when that was

  // `who()` gives the listener, or null when nobody wants this kept. `tell(who, play, rest)` is called as a
  // play that counts goes on; `rest` when it is over, or may be. It also gets the disc that begin() was given.
  constructor(deck, who, tell, clock = Date) {
    this.#deck = deck; this.#who = who; this.#tell = tell; this.#clock = clock;
    // the player has two elements, and one of them at a time is heard
    for (const el of deck.els ?? [deck.el]) {
      const on = (e, f) => el.addEventListener(e, () => { if (el === deck.el) f(); });
      for (const e of ['timeupdate', 'playing', 'seeking', 'seeked']) on(e, () => this.#listen());
      on('pause', () => this.rest());
      on('ended', () => { this.#listen(); this.#over(); });
    }
  }
  // Another song begins. The player still has the one before it.
  begin(song, disc) { this.#listen(); this.#over(); this.#song = song; this.#disc = disc; }
  rest() { this.#listen(); this.#say(true); }

  get #ms() { return this.#length || this.#song?.ms || 0; }
  #listen() {
    const el = this.#deck.el, { currentTime: place, seeking, duration } = el, now = this.#clock.now(), who = this.#who();
    // One that met the song before it has played a moment unheard, and holds that back: all of it is still to be heard.
    const met = el !== this.#el && el.lag > 0;
    const went = (place - (met ? 0 : this.#place)) * 1000, jumped = seeking || (!met && went > now - this.#then + 500); // sound takes its time
    this.#el = el; this.#place = place; this.#then = now;
    if (who !== this.#for) { this.#over(); this.#for = who; }
    if (!this.#song || !who) return;
    if (went < 0 && place < 1 && el.readyState !== 0 && counts(this.#heard, this.#ms)) this.#over(); // from the beginning again, and not just loading
    if (Number.isFinite(duration)) this.#length = Math.round(duration * 1000);
    if (jumped || went <= 0 || !this.#deck.volume) return;
    this.#at ||= Math.round(now - went);
    this.#heard += went;
    if (this.#ms && this.#heard >= this.#ms) this.#over();
    else if (this.#heard - this.#told >= EVERY) this.#say();
  }
  #say(rest = false) {
    const ms = this.#ms, heard = Math.round(Math.min(this.#heard, ms || Infinity));
    if (!this.#for || !counts(heard, ms)) return;
    this.#told = this.#heard;
    this.#tell(this.#for, { ...this.#song, at: this.#at, ms: ms || heard, heard }, rest, this.#disc);
  }
  #over() { this.#say(true); this.#at = this.#heard = this.#told = this.#length = 0; }
}
