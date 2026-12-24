// The measuring itself, against the reference signals of EBU Tech 3341, and what is made of its figures.
import assert from 'node:assert/strict';
import test from 'node:test';
import { gainFor, integrated, recordGain } from '../src/lib/gain.ts';

// What an AudioWorklet has around it, as far as the meter asks.
let Meter, heard;
globalThis.currentTime = 0;
globalThis.AudioWorkletProcessor = class { port = { postMessage: (m) => heard.push(m) }; };
globalThis.registerProcessor = (_, made) => { Meter = made; };
await import('../src/cd/meter.worklet.js');

// A 1 kHz tone on both channels, `[dB under full scale, seconds]` after one another, as the meter has it at `rate`.
function measured(rate, parts) {
  globalThis.sampleRate = rate; heard = [];
  const meter = new Meter(), block = new Float32Array(128);
  let i = 0;
  for (const [db, seconds] of parts) for (const end = i + rate * seconds, high = 10 ** (db / 20); i < end;) {
    for (let n = 0; n < 128; n++, i++) block[n] = high * Math.sin((2 * Math.PI * 1000 * i) / rate);
    meter.process([[block, block]]);
  }
  return { lufs: integrated(heard.flatMap(([, square]) => square || [])), peak: Math.max(...heard.map((m) => m[2])) };
}
const near = (got, want, by = 0.1) => assert.ok(Math.abs(got - want) <= by, `${got} is not ${want}`);

test('the meter agrees with the reference signals, at both rates that music comes in', () => {
  for (const rate of [48_000, 44_100]) {
    near(measured(rate, [[-23, 20]]).lufs, -23);
    near(measured(rate, [[-33, 20]]).lufs, -33);
    near(measured(rate, [[-36, 10], [-23, 60], [-36, 10]]).lufs, -23); // what is 10 LU under the rest doesn't count
    near(measured(rate, [[-72, 10], [-36, 10], [-23, 60], [-36, 10], [-72, 10]]).lufs, -23); // nor does near silence
  }
  near(measured(48_000, [[-6, 2]]).peak, 10 ** (-6 / 20), 0.001);
  assert.equal(measured(48_000, [[-Infinity, 2]]).lufs, null, 'silence has no loudness');
});

test('down is always safe, up only as far as the highest sample leaves room', () => {
  near(gainFor(-6), -8);
  near(gainFor(30), -24); // whatever a tag says
  assert.equal(gainFor(-30), 0, 'nobody knows how high it goes');
  near(gainFor(-30, 0.0316), 15); // and no further than that
  near(gainFor(-38, 0.5), 5.02, 0.01); // to 1 dB under full scale
  assert.equal(gainFor(-30, 1), 0, 'it is up there already, and isn’t turned down for that');
});

test('a record has one gain, from its tags or else from the songs that are known', () => {
  const song = (lufs, peak, ms = 200_000) => ({ ms, level: { lufs, peak } });
  near(recordGain([{ ...song(-6), record: { lufs: -10 } }, song(-18)]), -4);
  near(recordGain([song(-6), song(-18)]), -5.26, 0.01);
  near(recordGain([song(-30, 0.1), song(-30, 0.2)]), 12.98, 0.01);
  assert.equal(recordGain([song(-30, 0.1), { ms: 200_000 }]), 0, 'with a song unknown it is only turned down');
  near(recordGain([song(-6, 0.5), { ms: 200_000 }]), -8);
  assert.equal(recordGain([{ ms: 1 }, { ms: 1 }]), 0);
});
