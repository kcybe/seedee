// Finds out whether this computer draws the room too slowly, as one without a graphics card does. Slow pictures alone don't say so: a computer that is
// busy with something else has them too, and so has every one while the app starts. So once they have been slow for a while, a few are drawn only
// to see how long that takes by itself, and the quickest counts.
export const byProcessor = (gl) => {
  try { const info = gl.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/i.test(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { return false; } // where it says something else, or nothing, it is found out in time
};
// WebKit says no names. But the one of Mesa that draws with the processor has lines and points up to 255 wide, which hardly a graphics card has. It is only a hint, so it still has to be
// slower than one would be. With many processors it wouldn't be thought slow otherwise, and yet it keeps all of them busy.
export const maybeProcessor = (gl) => { try { return [gl.ALIASED_LINE_WIDTH_RANGE, gl.ALIASED_POINT_SIZE_RANGE].every((what) => gl.getParameter(what)[1] === 255); } catch { return false; } };

export const LONG = 40, HINTED = 24;
const MUCH = 3000, START = 3500, PAUSE = 1000; // milliseconds
export class Pace {
  constructor(probe, long = LONG) { this.probe = probe; this.long = long; this.from = null; this.last = 0; this.strain = 0; this.fine = 0; }
  // Something is going on that takes its time and then is over.
  wait(now, ms = PAUSE) { this.from = Math.max(this.from ?? 0, now + ms); this.strain = 0; }
  // Once for every picture. `rest`: for how long none was asked for. `seen`: the room is there to be looked at, `draws`: and something in it changes. Says when it is too slow.
  tooSlow(now, seen, draws, rest = 0) {
    const took = Math.min(1000, now - this.last - rest); this.last = now;
    if (!seen) { if (this.from !== null) this.wait(now); return false; }
    this.from ??= now + START;
    if (!draws || now < this.from) return false; // what was slow before the shelf stood still counts on
    this.strain = took > this.long ? this.strain + took : Math.max(0, this.strain - 2 * took);
    if (this.strain < MUCH) return false;
    this.strain = 0;
    for (let n = 0; n < 3; n++) if (this.probe() < this.long) { this.from = now + 10_000 * 2 ** this.fine++; return false; } // it is something else, and looking again costs a little each time
    return true;
  }
}
