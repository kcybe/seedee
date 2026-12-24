// How loud a song is, measured while it is heard: a side branch off its <audio> element, before anything is done
// to its sound. What is measured is kept by where in the song it was, so that a part that is heard twice counts
// once, and a part that was jumped over is known to be missing.
import { integrated } from '../lib/gain.ts';
import worklet from './meter.worklet.js?url&no-inline';

const modules = new WeakMap(); // by context: the worklet, once it is asked for
/** Asks for the worklet, once for each context. WebKit stops and starts its output when a context’s first worklet is ready,
 * and before 2.52 WebKitGTK is then silent for as long as the context had been running. So the deck asks as it makes one. */
export const loaded = (ctx) => modules.get(ctx) ?? modules.set(ctx, ctx.audioWorklet?.addModule(worklet) ?? Promise.reject(new Error('No AudioWorklet'))).get(ctx);

// `heard({ lufs, peak, seconds, duration })` is told at tell(), and at close(): `seconds` of its
// `duration` went into that. Where there can be no AudioWorklet, nothing is ever told.
export function measure(ctx, source, el, heard) {
  const blocks = new Map(), seconds = new Set();
  let node = null, closed = false, peak = 0, duration = 0, since = 0;
  const jumped = () => { since = ctx.currentTime + 0.4; }; // the last 400 ms are from two places now
  el.addEventListener('seeking', jumped);
  loaded(ctx).then(() => {
    if (closed) return;
    node = new AudioWorkletNode(ctx, 'meter', { numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' }); // one channel is heard from both sides
    node.port.onmessage = ({ data: [at, square, top] }) => {
      peak = Math.max(peak, top);
      if (el.paused || el.seeking || at < since) return;
      const place = el.currentTime - (ctx.currentTime - at); // where the song was then
      if (place < 0 || place >= el.duration) return;
      duration = el.duration; seconds.add(Math.floor(place));
      if (square > 0) blocks.set(Math.round(place * 10), square);
    };
    source.connect(node);
  }).catch(() => {}); // the song plays all the same
  const tell = () => { const lufs = integrated([...blocks.values()]); if (lufs !== null) heard({ lufs, peak, seconds: seconds.size, duration }); };
  return {
    tell,
    close() {
      closed = true; tell(); el.removeEventListener('seeking', jumped);
      if (!node) return;
      node.port.onmessage = null; node.port.postMessage(0); source.disconnect(node);
    },
  };
}
