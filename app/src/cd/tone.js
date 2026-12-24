// The filters of the tone control (lib/tone.ts), once, behind where the two elements meet and before the volume.
// While every band is at zero there are none: the sound goes past, through a gain of one, and is what it was. What is
// turned up would go past full scale, so the whole is first turned down by as much as the highest point of the curve.

// the ends are shelves, which go on beyond their name; their corners are set so that the named frequency gets most of it
const FILTERS = [['lowshelf', 110], ['peaking', 250], ['peaking', 1000], ['peaking', 4000], ['highshelf', 8000]];
const WIDE = 0.7; // Q of the three in the middle: two octaves, about as far apart as they are
const SOON = 0.015; // s: how fast a band follows its slider, without a crackle
const AHEAD = 0.05; // s: by then a new connection is there for sure

const make = (ctx, [type, hz], gain) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = WIDE; f.gain.value = gain; return f; };

// how high the whole curve goes, in dB: asked of filters that are set to what is wanted, and heard by nobody
function top(ctx, gains) {
  const hz = Float32Array.from({ length: 200 }, (_, i) => 20 * 1000 ** (i / 199)), sum = new Float32Array(hz.length).fill(1), mag = new Float32Array(hz.length), phase = new Float32Array(hz.length);
  FILTERS.forEach((f, i) => { make(ctx, f, gains[i]).getFrequencyResponse(hz, mag, phase); mag.forEach((m, n) => { sum[n] *= m; }); });
  return 20 * Math.log10(Math.max(...sum));
}

// The way past the filters and the way through them change places in one instant of the audio's own clock. Connections
// are made one call after another, and between two of them there could be a block of sound with both ways, or neither.
export function toneBetween(ctx, from, to) {
  const past = ctx.createGain(); from.connect(past).connect(to);
  let chain = null, gone = 0; // a gain in front, the five filters and a gain behind, and the timer that takes them out again
  let through = false, since = 0; // whether theirs is the way that is heard, and from when
  const trade = (on) => {
    const at = ctx.currentTime + AHEAD;
    past.gain.setValueAtTime(on ? 0 : 1, at); chain.at(-1).gain.setValueAtTime(on ? 1 : 0, at);
    through = on; since = at;
  };
  function remove() {
    trade(false);
    gone = setTimeout(() => { from.disconnect(chain[0]); chain.forEach((n) => n.disconnect()); chain = null; }, 200);
  }
  return {
    get on() { return !!chain; },
    set(gains) {
      const flat = gains.every((g) => !g);
      clearTimeout(gone);
      if (flat && !chain) return;
      if (!chain) {
        chain = [ctx.createGain(), ...FILTERS.map((f) => make(ctx, f, 0)), ctx.createGain()];
        chain.at(-1).gain.value = 0;
        chain.reduce((a, b) => a.connect(b)).connect(to); from.connect(chain[0]);
      }
      if (!through) trade(true); // at zero they let everything through as it is, so this can't be heard
      const at = Math.max(ctx.currentTime, since); // the bands move once they are the way through
      chain[0].gain.setTargetAtTime(10 ** (-Math.max(0, top(ctx, gains)) / 20), at, SOON);
      gains.forEach((g, i) => chain[i + 1].gain.setTargetAtTime(g, at, SOON));
      if (flat) gone = setTimeout(remove, 200); // once they are back at nothing
    },
  };
}
