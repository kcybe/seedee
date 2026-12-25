import { ask, isHere, link, look, source, turnedAway, uploadsOf } from '../lib/server.ts';

// Plays one song. It can have several uploads on YouTube: when one refuses the next is tried,
// then the server is asked for others, and only then is the song given up. Whatever happens, it goes on
// from where it was: the <audio> element holds the place, and each new try begins there.
export async function findUploads(album, track, not) {
  const q = new URLSearchParams({ artist: track.by ?? album.artist, title: track.title, s: Math.round(track.ms / 1000), x: track.x ?? 0, not: not.slice(-16) });
  return (await ask(`/api/match?${q}`)).ids;
}

// How long a song waits for a server that doesn’t answer. Music that came on long after it was asked for would be a surprise.
const PATIENCE = 60_000;

export class Song {
  #deck; #on; #find; #level;
  #turn = 0; #ids = []; #at = 0; #asked = false; #album; #track; #src = '';
  #from = 0; // where the upload that plays was taken up
  #broken = false; // it broke while paused, and is taken up again once somebody wants to go on
  #again = new Map(); // how often an upload was asked for again
  over = false; // true once every upload has refused, or there was none to ask
  waiting = false; // it was asked for, and waits for the server to answer

  // on.note(text): what to tell the listener. on.gaveUp(): nothing plays this song.
  // level(album, track, upload): what the deck is to do about how loud it is (lib/loudness.ts).
  constructor(deck, on, find = findUploads, level = () => null) {
    this.#deck = deck; this.#on = on; this.#find = find; this.#level = level;
    deck.addEventListener('fail', (e) => { if (e.detail === this.#src) { if (deck.on) this.#mend(); else this.#broken = true; } });
  }
  start(album, track, from = 0) {
    this.stop();
    this.#ids = uploadsOf(album, track); this.#asked = false; this.#album = album; this.#track = track;
    this.#try(0, from);
  }
  // Have the song that comes next buffered in the deck’s other element. Whatever goes wrong there is nobody’s
  // news: start() then does it all again.
  async prepare(album, track) {
    const [id] = uploadsOf(album, track), name = id && this.#address(id);
    if (!name || !this.#deck.expect(name)) return;
    const [got, level] = await Promise.all([source(name).catch(() => null), this.#level(album, track, id)]);
    if (got) this.#deck.prepare(name, got.src, got.free, level);
  }
  // The disc was written again: what the other element has may not be what comes next any more.
  follow(album, track) { if (!track) this.#deck.forget(); else if (this.#deck.expecting) this.prepare(album, track); }
  stop() { this.#turn++; this.#src = ''; this.#broken = false; this.over = false; this.waiting = false; }
  // Nothing has refused the song: the server just doesn’t answer, as one that has only started may not for a while.
  // What was asked for waits, and starts by itself from where it was. One that turns us down is not waited for.
  async wait(ms = PATIENCE) {
    const turn = this.#turn, lost = () => this.#on.note('The server can’t be reached. Press play once it is back.');
    if (turnedAway) return lost();
    this.waiting = true; this.#on.note('Loading…');
    for (const end = Date.now() + ms; !link.now.up && Date.now() < end && turn === this.#turn; ) { void look(); await new Promise((ok) => setTimeout(ok, 1000)); }
    if (turn !== this.#turn) return;
    this.waiting = false;
    if (link.now.up) this.resume(); else lost();
  }
  // Not wanted after all. Play asks for it again.
  hush() { this.#turn++; this.waiting = false; this.#on.note(''); }
  /** The upload that plays. */
  get upload() { return this.#ids[this.#at]; }
  /** Whether the deck has this song by now, and not still the one before. */
  get cued() { return !!this.#src; }
  // Go on after a pause, also when the song broke meanwhile or nothing would play it.
  resume() {
    if (this.over) this.start(this.#album, this.#track, this.#deck.el.currentTime);
    else if (this.#broken) this.#mend();
    else this.#deck.play();
  }

  // An upload that has been playing doesn't refuse: its connection was lost, or it is in the music folder
  // by now. It is asked for again. One that got nowhere gives way to the next.
  #mend() {
    const place = this.#deck.el.currentTime, moved = Math.abs(place - this.#from) > 0.5;
    this.#broken = false;
    if (moved) { const id = this.#ids[this.#at]; this.#again.set(id, (this.#again.get(id) ?? 0) + 1); }
    this.#try(moved ? this.#at : this.#at + 1, place);
  }
  // A new address each time it is asked for again, or Chromium mixes what it has of the old file with the new one.
  #address(id) { const n = this.#again.get(id), song = `/api/stream/${id}`; return n && !isHere(song) ? `${song}?again=${n}` : song; }

  async #try(i, from) {
    const turn = this.#turn;
    if (i >= this.#ids.length) {
      this.#src = ''; this.#deck.clear(from);
      if (!this.#asked && link.now.up) {
        this.#asked = true;
        this.#on.note('Looking for another upload…');
        const more = await this.#find(this.#album, this.#track, this.#ids).catch(() => []);
        if (turn !== this.#turn) return; // another song was started meanwhile
        this.#ids.push(...more.filter((id) => !this.#ids.includes(id)));
      }
      if (i >= this.#ids.length) { this.over = true; this.#on.gaveUp(); return; }
    }
    this.#at = i; this.#from = from;
    const id = this.#ids[i], name = this.#address(id), ready = from ? null : this.#deck.ready?.(name);
    if (!ready) this.#on.note(i ? 'Trying another upload…' : 'Loading…');
    const { src, free } = ready ?? await source(name); // one that is ready is there at once, without a moment in between
    if (turn !== this.#turn) return free?.();
    // how loud it is, the deck waits for by itself. One that was made ready has been told.
    this.#src = this.#deck.cue(src, from, free, ready ? null : this.#level(this.#album, this.#track, id));
    this.#deck.play(0.15);
  }
}
