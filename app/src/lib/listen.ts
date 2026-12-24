// Which song is this? The microphone listens, and the server is asked after a few seconds, and again with
// more of the song if that wasn't enough. What was recorded is let go at once.
import ear from '~/cd/ear.worklet.js?url&no-inline';
import { recognize, type Heard } from './discovery';

const RATE = 16_000, ASK_AT = [4, 8, 12]; // seconds

// A browser only gives a page the microphone over https, or on this computer.
export const canListen = () => isSecureContext && !!navigator.mediaDevices?.getUserMedia && 'AudioWorkletNode' in window;

/** `level` hears how loud it is, from 0 to 1. */
export async function listen(level: (v: number) => void, signal: AbortSignal): Promise<Heard> {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = 'play-and-record'; // on an iPhone a page that only plays hears nothing
  try { return await find(level, signal); } finally { if (session) session.type = 'playback'; } // as cd/audio.js has it
}
async function find(level: (v: number) => void, signal: AbortSignal): Promise<Heard> {
  // the ways to make a voice clearer spoil music
  const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const c = new AudioContext(), parts: Float32Array[] = [];
  let n = 0, wake = () => {};
  const sound = () => new Promise<void>((ok, no) => { const late = setTimeout(no, 5000, new DOMException('No sound', 'TimeoutError')); wake = () => { clearTimeout(late); ok(); }; });
  signal.addEventListener('abort', () => wake());
  try {
    signal.throwIfAborted();
    await c.audioWorklet.addModule(ear);
    const node = new AudioWorkletNode(c, 'ear', { numberOfOutputs: 0 });
    node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => { parts.push(data); n += data.length; level(Math.min(1, Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length) * 5)); wake(); };
    c.createMediaStreamSource(mic).connect(node);
    void c.resume();
    let answer: Heard = { heard: null, disc: null };
    for (const s of ASK_AT) {
      while (n < s * c.sampleRate) { await sound(); signal.throwIfAborted(); }
      answer = await recognize(await smaller(parts, n, c.sampleRate));
      signal.throwIfAborted();
      if (answer.heard) break;
    }
    return answer;
  } finally { mic.getTracks().forEach((t) => t.stop()); void c.close(); }
}
// As 16-bit samples, 16,000 a second, which is what the server takes.
async function smaller(parts: Float32Array[], n: number, rate: number) {
  const c = new OfflineAudioContext(1, Math.floor((n / rate) * RATE), RATE), b = c.createBuffer(1, n, rate), s = c.createBufferSource();
  let at = 0;
  for (const p of parts.slice()) { if (at + p.length > n) break; b.getChannelData(0).set(p, at); at += p.length; }
  s.buffer = b; s.connect(c.destination); s.start();
  return Int16Array.from((await c.startRendering()).getChannelData(0), (v) => Math.max(-1, Math.min(1, v)) * 32767);
}
