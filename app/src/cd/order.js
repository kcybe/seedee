// The order a disc is played in with shuffle on. It is drawn once and kept: what comes next is asked many times
// during a song, and has to be the same song every time. Songs are known by a key and not by their number, as a
// disc can be written again, or write itself on, while it plays.
const named = new WeakMap();
/** What each song of a disc is known by: its upload, and where two share one, which of them it is. */
export function keysOf(tracks) {
  let keys = named.get(tracks);
  if (keys?.length === tracks.length) return keys;
  const seen = new Map();
  keys = tracks.map((t) => { const key = t.yt[0] ?? `${t.title} ${t.ms}`, n = seen.get(key) ?? 0; seen.set(key, n + 1); return n ? `${key}#${n}` : key; });
  named.set(tracks, keys);
  return keys;
}

export class Order {
  #random; #keys; #on; #met; // the disc as it was last seen, and whatever of it this round knows of
  #round = null; // the round after this one, once somebody has asked for its first song

  // `keys`: of the disc. `now`: of the song that plays, which is the first. `done`: those that were played before it in this round.
  constructor(keys, now, done = [], random = Math.random) {
    this.#random = random; this.#keys = keys; this.#on = new Set(keys); this.#met = new Set(keys);
    this.now = now;
    this.past = done.filter((k) => k !== now && this.#on.has(k)); // what was heard, oldest first
    const had = new Set(this.past);
    this.ahead = this.#shuffled(keys.filter((k) => k !== now && !had.has(k)));
  }
  #below(n) { return Math.floor(this.#random() * n); }
  #shuffled(all) {
    const a = [...all];
    for (let i = a.length - 1; i > 0; i--) { const j = this.#below(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // every song again, and not the one that has just been heard to begin with
  #draw() {
    const a = this.#shuffled(this.#keys);
    if (a.length > 1 && a[0] === this.now) { const j = 1 + this.#below(a.length - 1); [a[0], a[j]] = [a[j], a[0]]; }
    return a;
  }
  #after() { if (!this.#round?.length) this.#round = this.#draw(); return this.#round; }

  /** Takes the disc as it is by now. What is new is mixed into what is still to come, but not in front of the song
   * that comes next, which may be on its way already. What is gone leaves the rest as it was. */
  sync(keys) {
    if (keys === this.#keys) return;
    this.#keys = keys; this.#on = new Set(keys);
    this.ahead = this.ahead.filter((k) => this.#on.has(k) || !this.#met.delete(k)); // one that was still to come is new if it comes back
    this.#round &&= this.#round.filter((k) => this.#on.has(k));
    for (const k of keys) {
      if (this.#met.has(k)) continue;
      this.#met.add(k);
      if (k === this.now) continue;
      this.ahead.splice(this.ahead.length && 1 + this.#below(this.ahead.length), 0, k);
      this.#round = null;
    }
  }
  /** The song after this one, or null once all have been played. `round`: then a new round begins. */
  next(round) { return this.ahead[0] ?? (round && this.#keys.length ? this.#after()[0] : null); }
  /** All that is to come, in its order. */
  upcoming(round) { return round && this.#keys.length ? [...this.ahead, ...this.#after()] : this.ahead; }
  /** This song plays now. `forget`: the one before it never played, so there is no going back to that. */
  go(key, forget = false) {
    if (key === this.now) return;
    // once all have been played, whatever comes begins the next round
    const spent = !this.ahead.length, drawn = this.#round?.[0] === key;
    if (!forget && this.now !== null) this.past.push(this.now);
    if (spent) this.ahead = drawn ? this.#round.slice(1) : this.#shuffled(this.#keys.filter((k) => k !== key));
    else if (this.ahead.includes(key)) this.ahead.splice(this.ahead.indexOf(key), 1);
    this.now = key; this.#round = null;
    if (this.past.length > 2 * this.#keys.length + 100) this.past.splice(0, this.past.length - this.#keys.length - 100); // somebody who leaves it on for days
  }
  /** This one was heard out of turn, and has had its turn. */
  took(key) { if (this.ahead.includes(key)) this.ahead.splice(this.ahead.indexOf(key), 1); this.#round = null; }
  /** The song that was heard before this one plays again, and this one is next again. Null where there is none. */
  back() {
    let key;
    do key = this.past.pop(); while (key !== undefined && !this.#on.has(key));
    if (key === undefined) return null;
    if (this.#on.has(this.now)) this.ahead.unshift(this.now);
    if (this.ahead.includes(key)) this.ahead.splice(this.ahead.indexOf(key), 1);
    this.now = key; this.#round = null;
    return key;
  }
  /** What has been played of this round before the song that plays, oldest first. */
  done() {
    const left = new Set(this.ahead).add(this.now);
    return [...new Set(this.past.filter((k) => this.#on.has(k) && !left.has(k)))];
  }
}
