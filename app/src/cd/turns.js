// Pictures take turns on their way to the graphics card. Ten covers that are ready at the same moment would otherwise all go there between two pictures of the room, and the
// shelf would stand still for that long while it moves. Handing one over is only a part of it, making its smaller copies is the card's: so the next one goes once the card is
// done with the last, or as many half ones as are as many pixels. Where the processor draws, whole pictures of the room may be in its way there, so the next one goes without that at the first look after
// LONG, about 64 ms after the last. And if the page itself didn't get to it for a while, so much goes for every EACH that has passed: the shelf would fill too slowly otherwise.
// It goes by a clock and not by the pictures of the room, which don't come while nobody sees it.
const STEP = 16, LONG = 50, EACH = 150, WHOLE = 4; // milliseconds, and what a whole cover counts (pictures.js)

// Lets the page have its turn: what was pressed meanwhile, and a picture if one is due.
export const gap = () => new Promise((ok) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); ok(); }; port2.postMessage(0); });

export class Turns {
  #still = true; // until the room is drawn there is nothing to hold up, and it waits for its first covers
  #gl; #far; #line = []; #timer = 0; #sync = null; #since = null; #first = null;
  // `far(of)` is how far from the front it is: what is nearest goes first.
  constructor(gl, far) { this.#gl = gl; this.#far = far; document.addEventListener('visibilitychange', () => { if (document.hidden) this.#all(); }); }
  begin() { this.#still = false; }
  // The card lost everything, and all is black until these are there again.
  async renew(jobs) { this.#still = true; this.#all(); await Promise.all(jobs); this.#still = false; }
  // Gives what `job` does once it is its turn, or nothing if it isn't `wanted` any more by then. In a hidden window a clock hardly goes on, and there is nothing to hold up.
  async take(of, wanted, job, much = WHOLE) {
    if (this.#still || document.hidden || of === this.#first) return job();
    return new Promise((ok, no) => { this.#line.push({ of, wanted, job, much, ok, no }); if (!this.#timer) this.#go(); });
  }
  // Somebody waits for what this one gets, so that goes at once, and the others don't wait for the card either. Until there is another one, or none.
  hurry(of) { this.#first = of; for (const one of this.#line.filter((o) => o.of === of)) this.#next(one); }
  #all() { while (this.#line.length) this.#next(); }
  // Says how much there was to do.
  #next(one = this.#line.reduce((a, b) => (this.#far(b.of) < this.#far(a.of) ? b : a))) {
    const { wanted, job, much, ok, no } = one;
    this.#line.splice(this.#line.indexOf(one), 1);
    if (!wanted()) { ok(null); return 0; }
    try { ok(job()); } catch (e) { no(e); }
    return much;
  }
  #go() {
    const gl = this.#gl, now = performance.now(), passed = now - (this.#since ?? now);
    // a card that was lost doesn't say that it isn't done
    if (this.#sync && !this.#first && passed < LONG && gl.getSyncParameter(this.#sync, gl.SYNC_STATUS) === gl.UNSIGNALED) return this.#wait();
    gl.deleteSync(this.#sync); this.#sync = null;
    if (!this.#line.length) { this.#timer = 0; this.#since = null; return; }
    for (let n = WHOLE * Math.max(1, Math.floor(passed / EACH)); n > 0 && this.#line.length;) n -= this.#next();
    this.#sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); this.#since = now;
    this.#wait();
  }
  #wait() { this.#timer = setTimeout(() => this.#go(), STEP); }
}
