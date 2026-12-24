// The small sounds of the shelf, the cases and the player: one short click for each thing that happens, and none for anything else. sounds/make.py makes them again.
const FILES = import.meta.glob('./sounds/*.mp3', { eager: true, import: 'default', query: '?url&no-inline' }); // the desktop app may not fetch what is inlined as a data: address
// How loud each is played, how many seconds after its start its middle is, and after how many things touch in it.
const SOUNDS = {
  tick1: [0.293, 0.00478, 0.003], tick2: [0.286, 0.00476, 0.003], tick3: [0.284, 0.00476, 0.003],
  open: [0.313, 0.02889, 0.009], lift: [0.393, 0.01301, 0.009], close: [0.482, 0.01429, 0.009], lid: [0.487, 0.01507, 0.009], seat: [0.75, 0.01548, 0.009], shut: [0.806, 0.02287, 0.009],
};
const TICKS = ['tick1', 'tick2', 'tick3'];
const AT_ONCE = 3, APART = 0.04, LATE = 0.03; // seconds between two discs that pass, and how much later than its disc one may be heard
const AHEAD = 0.05; // a sound is put in line that long before it begins, which is more than a picture takes

// Before the first press a page may have no real AudioContext, but this one can decode.
async function load(name) {
  const file = await fetch(FILES[`./sounds/${name}.mp3`], { priority: 'low' });
  const buffer = await new OfflineAudioContext(2, 1, 48_000).decodeAudioData(await file.arrayBuffer());
  return { buffer, from: Math.max(0, middle(buffer) - SOUNDS[name][1] - 0.0005) }; // rather a little early than without the edge of a click
}
// Mp3 puts silence in front of a sound, up to a twentieth of a second, and not every browser takes it away again. Where the sound begins can't
// be seen from what is loud enough, as mp3 also spreads a click out to before it. But the middle of its energy is always equally far from its start.
function middle(b) {
  let all = 0, at = 0;
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) { const e = d[i] * d[i]; all += e; at += e * i; } }
  return at / all / b.sampleRate;
}

export class Sounds {
  ready = {};
  on = true; // whether somebody wants them
  out = null; // where they are played, once there may be sound
  woken = -Infinity; // when that was last asked to start
  #mechanism = new Set(); #passing = new Set(); #next = 0; #passed = 0;
  constructor() { for (const name in SOUNDS) load(name).then((s) => { this.ready[name] = s; }, () => {}); } // one that isn't there is silent

  // What is asked for while the sound is held up, by a call for instance, would all be heard at once after it.
  get #awake() { return this.on && !!this.out && (this.out.context.state === 'running' || performance.now() - this.woken < 500); }
  // Things will touch or part in `left` seconds, and that is when it is to be heard. Says whether it is settled; if not, ask again with the next picture.
  // When a picture takes long, what touches is seen late as well: then it begins further on, with the touch itself at the latest.
  due(name, left) {
    const touch = SOUNDS[name][2];
    if (left > touch + AHEAD) return false;
    if (this.#awake) this.#start(name, this.#mechanism, { at: this.out.context.currentTime + Math.max(0, left - touch), skip: Math.min(touch, Math.max(0, touch - left)) });
    return true;
  }
  // A disc comes to the front of the shelf. `haste`: from 0, one by itself, to 1. Every disc has its tick, so that the hand that moves them is what sets the rhythm.
  // The faster they come the lighter they are, but only just.
  pass(haste) {
    if (!this.#awake) return;
    const now = this.out.context.currentTime, at = Math.max(now, this.#next);
    if (at - now > LATE) return;
    this.#next = at + APART;
    this.#start(TICKS[this.#passed++ % TICKS.length], this.#passing, { at, gain: (0.96 + Math.random() * 0.08) * (1 - 0.2 * haste) });
  }
  #start(name, playing, { at = 0, skip = 0, gain = 1 } = {}) {
    const sound = this.ready[name];
    if (!sound || !this.#awake) return;
    const c = this.out.context, s = c.createBufferSource(), g = c.createGain(), one = { s, g };
    s.buffer = sound.buffer; g.gain.value = SOUNDS[name][0] * gain;
    s.connect(g).connect(this.out);
    s.onended = () => playing.delete(one);
    s.start(at, sound.from + skip);
    if (playing.add(one).size > AT_ONCE) this.#end(playing.values().next().value, playing); // the oldest makes room
  }
  #end(one, playing) {
    const t = this.out.context.currentTime, seconds = 0.012; // a third of it is left after so many, and nothing after six times that
    playing.delete(one); one.g.gain.setTargetAtTime(0, t, seconds); one.s.stop(t + 6 * seconds);
  }
}
