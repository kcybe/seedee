// The fingerprint of a sound, as Shazam takes it. The idea is Avery Wang's ("An Industrial-Strength Audio
// Search Algorithm", 2003): draw the sound as a map of time and pitch and keep only its peaks, the points
// louder than everything around them. Noise in the room moves few of those, and what was played can't be
// heard back from them. Shazam takes the sound at 16 kHz and sorts the peaks into four bands of pitch.
export const RATE = 16_000;
const SIZE = 2048, HOP = 128, HALF = SIZE / 2; // each step is 8 ms, each bin 7.8 Hz
const BANDS = [250, 520, 1450, 3500, 5500], bin = (hz) => Math.round((hz * SIZE) / RATE), LOW = bin(BANDS[0]), HIGH = bin(BANDS[4]);
// How far around a peak nothing is louder: in steps, and in bins. Fewer steps give more peaks.
const LATE = 40, WIDE = 12;
const FLOOR = 1 / 64; // quieter than this is silence

const hann = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 1)) / (SIZE + 1)));
const cos = Float64Array.from({ length: HALF }, (_, i) => Math.cos((2 * Math.PI * i) / SIZE)), sin = Float64Array.from({ length: HALF }, (_, i) => Math.sin((2 * Math.PI * i) / SIZE));
const mirrored = Uint16Array.from({ length: SIZE }, (_, i) => { let r = 0; for (let b = 1; b < SIZE; b <<= 1) { r = (r << 1) | (i & 1); i >>= 1; } return r; });

function fourier(re, im) {
  for (let i = 0; i < SIZE; i++) { const j = mirrored[i]; if (j > i) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let half = 1, turn = HALF; half < SIZE; half <<= 1, turn >>= 1) for (let from = 0; from < SIZE; from += half * 2) for (let k = 0; k < half; k++) {
    const c = cos[k * turn], s = -sin[k * turn], a = from + k, b = a + half, x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
    re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
  }
}

// How loud each bin is at each step, up to the highest one that counts.
function spectrogram(sound) {
  const steps = Math.max(0, Math.floor((sound.length - SIZE) / HOP) + 1), wide = HIGH + WIDE + 2, map = Array.from({ length: steps }, () => new Float32Array(wide));
  const re = new Float64Array(SIZE), im = new Float64Array(SIZE), loud = (a, b) => Math.max((a * a + b * b) / 2 ** 19, 1e-10);
  // two steps go through at once, one as the real and one as the imaginary part, and are told apart after
  for (let n = 0; n < steps; n += 2) {
    for (let i = 0; i < SIZE; i++) { re[i] = sound[n * HOP + i] * hann[i]; im[i] = n + 1 < steps ? sound[(n + 1) * HOP + i] * hann[i] : 0; }
    fourier(re, im);
    for (let k = 1; k < wide; k++) {
      const m = SIZE - k;
      map[n][k] = loud(re[k] + re[m], im[k] - im[m]);
      if (n + 1 < steps) map[n + 1][k] = loud(im[k] + im[m], re[m] - re[k]);
    }
  }
  return map;
}

/** The peaks of a sound (16-bit samples, one channel), a list for each band: { step, loud, pitch }. */
export function peaksOf(sound) {
  const map = spectrogram(sound), bands = [[], [], [], []];
  // the loudest of the bins around each one, so that most points are ruled out by one look at each step
  const around = map.map((row) => row.map((_, k) => { let top = 0; for (let j = Math.max(1, k - WIDE); j <= k + WIDE && j < row.length; j++) if (row[j] > top) top = row[j]; return top; }));
  for (let n = 0; n < map.length; n++) for (let k = LOW; k < HIGH; k++) {
    const v = map[n][k];
    if (v < FLOOR || v < around[n][k]) continue;
    let top = true;
    for (let d = 1; d <= LATE && top; d++) top = !(around[n - d]?.[k] >= v || around[n + d]?.[k] > v);
    if (!top) continue;
    // where between the bins it really is: the top of the curve through it and its neighbours
    const scale = (x) => Math.log(Math.max(FLOOR, x)) * 1477.3 + 6144, here = scale(v), before = scale(map[n][k - 1]), after = scale(map[n][k + 1]);
    const pitch = Math.round(k * 64 + ((after - before) * 32) / (2 * here - before - after || 1)), hz = (pitch * RATE) / SIZE / 64;
    const band = BANDS.findIndex((_, b) => hz >= BANDS[b] && hz < BANDS[b + 1]);
    if (band >= 0) bands[band].push({ step: n, loud: Math.round(here), pitch });
  }
  return bands;
}

const table = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n; });
const crc32 = (bytes) => { let c = -1; for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
const words = (...list) => { const b = Buffer.alloc(list.length * 4); list.forEach((v, i) => b.writeUInt32LE(v >>> 0, i * 4)); return b; };

// Written down the way Shazam reads it: a head of 48 bytes, then for each band the steps since the peak
// before, how loud and how high. All numbers have their smallest byte first.
export function signatureOf(sound) {
  const found = peaksOf(sound), parts = found.flatMap((peaks, band) => {
    if (!peaks.length) return [];
    const bytes = [];
    let last = 0;
    for (const { step, loud, pitch } of peaks) {
      if (step - last >= 255) { bytes.push(255, step & 255, (step >> 8) & 255, (step >> 16) & 255, step >>> 24); last = step; }
      bytes.push(step - last, loud & 255, loud >> 8, pitch & 255, pitch >> 8);
      last = step;
    }
    return [words(0x60030040 + band, bytes.length), Buffer.from(bytes), Buffer.alloc(-bytes.length & 3)];
  });
  const body = Buffer.concat(parts), size = body.length + 8;
  const rest = Buffer.concat([words(size, 0x94119c00, 0, 0, 0, 3 << 27, 0, 0, sound.length + RATE * 0.24, (15 << 19) + 0x40000, 0x40000000, size), body]);
  return { peaks: found.flat().length, ms: Math.round((sound.length / RATE) * 1000), uri: `data:audio/vnd.shazam.sig;base64,${Buffer.concat([words(0xcafe2580, crc32(rest)), rest]).toString('base64')}` };
}
