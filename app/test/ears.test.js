import test from 'node:test';
import assert from 'node:assert/strict';
import { Ears, counts } from '../src/cd/ears.js';

// Somebody at a player whose clock and sound we turn by hand.
function setup(ms = 200_000) {
  const el = Object.assign(new EventTarget(), { currentTime: 0, seeking: false, duration: ms / 1000 }), deck = { el, volume: 1 }, told = [], clock = { t: 1_000_000, now() { return this.t; } };
  const s = { deck, el, told, clock, who: 'ada', is: (e) => el.dispatchEvent(new Event(e)) };
  s.ears = new Ears(deck, () => s.who, (who, play, rest) => told.push({ who, ...play, rest }), clock);
  s.song = (title, length = ms) => { s.ears.begin({ title, ms: length }); el.currentTime = 0; el.duration = length / 1000; s.is('playing'); };
  s.hear = (seconds) => { for (let n = 0; n < seconds * 4; n++) { clock.t += 250; el.currentTime += 0.25; s.is('timeupdate'); } };
  s.wait = (seconds) => { clock.t += seconds * 1000; };
  s.seek = (to) => { el.seeking = true; el.currentTime = to; s.is('seeking'); s.wait(0.1); el.seeking = false; s.is('seeked'); };
  // what the server ends up with: of each play the most that was heard
  s.kept = () => [...told.reduce((all, p) => all.set(`${p.who} ${p.at}`, Math.max(all.get(`${p.who} ${p.at}`)?.[1] ?? 0, p.heard) && [`${p.who}: ${p.title}`, Math.max(all.get(`${p.who} ${p.at}`)?.[1] ?? 0, p.heard)]), new Map()).values()];
  return s;
}

test('a play counts from thirty seconds, or half of a short song', () => {
  assert.deepEqual([counts(29_999, 200_000), counts(30_000, 200_000), counts(9_999, 20_000), counts(10_000, 20_000), counts(29_999, 0), counts(30_000, 0)], [false, true, false, true, false, true]);
  const s = setup(); s.song('one'); s.hear(29); s.song('two'); s.hear(31); s.ears.rest();
  assert.deepEqual(s.kept(), [['ada: two', 31_000]], 'one that is skipped before that is no play');
});

test('a pause and the time it takes are not heard, and it stays one play', () => {
  const s = setup(); s.song('one'); s.hear(40); s.is('pause'); s.wait(3600); s.is('playing'); s.hear(20); s.is('pause');
  assert.deepEqual(s.kept(), [['ada: one', 60_000]]);
  assert.equal(new Set(s.told.map((p) => p.at)).size, 1);
  assert.equal(s.told[0].at, 1_000_000, 'it began when the first sound did');
});

test('a clock that is set back and hours of sleep in the middle of a song are not heard', () => {
  const s = setup(); s.song('one'); s.hear(20); s.wait(-3600); s.hear(20); s.wait(8 * 3600); s.hear(20); s.ears.rest();
  assert.deepEqual(s.kept(), [['ada: one', 59_750]], 'all of it but the moment the clock was set');
  assert.equal(new Set(s.told.map((p) => p.at)).size, 1);
});

test('a jump is not heard, and what is heard again is', () => {
  const s = setup(); s.song('one'); s.hear(20); s.seek(150); s.hear(20); s.seek(100); s.hear(20); s.ears.rest();
  assert.deepEqual(s.kept(), [['ada: one', 60_000]]);
  // one the player doesn't announce: more went by than there was time for
  const t = setup(); t.song('one'); t.hear(35); t.el.currentTime = 120; t.wait(0.25); t.is('timeupdate'); t.hear(5); t.ears.rest();
  assert.deepEqual(t.kept(), [['ada: one', 40_000]]);
});

test('a song that is loading or silent is not heard', () => {
  const s = setup(); s.song('one'); s.wait(50); s.is('timeupdate'); s.hear(10); s.wait(50); s.is('timeupdate'); s.deck.volume = 0; s.hear(60); s.ears.rest();
  assert.deepEqual(s.kept(), []);
});

test('each time from the beginning is a play of its own', () => {
  const s = setup(60_000); s.song('one'); s.hear(60); s.is('ended'); s.el.currentTime = 0; s.is('playing'); s.hear(60); s.is('ended');
  assert.deepEqual(s.kept(), [['ada: one', 60_000], ['ada: one', 60_000]], 'when it repeats');
  const t = setup(); t.song('one'); t.hear(40); t.seek(0); t.hear(50); t.ears.rest();
  assert.deepEqual(t.kept(), [['ada: one', 40_000], ['ada: one', 50_000]], 'when somebody starts it again');
  const u = setup(); u.song('one'); u.hear(10); u.seek(0); u.hear(25); u.ears.rest();
  assert.deepEqual(u.kept(), [['ada: one', 35_000]], 'unless it was no play yet');
  const v = setup(); v.song('one'); v.hear(190); v.seek(100); v.hear(95); v.ears.rest();
  assert.deepEqual(v.kept(), [['ada: one', 200_000], ['ada: one', 85_000]], 'or as much was heard as there is');
});

test('it is told as it goes on, so that little is lost when the window is gone', () => {
  const s = setup(); s.song('one'); s.hear(62);
  assert.deepEqual(s.told.map((p) => [p.heard, p.rest]), [[30_000, false], [35_000, false], [40_000, false], [45_000, false], [50_000, false], [55_000, false], [60_000, false]]);
});

test('it belongs to who heard it, and to nobody when nobody wants it kept', () => {
  const s = setup(); s.song('one'); s.hear(40); s.who = 'bea'; s.hear(45); s.who = null; s.hear(40); s.ears.rest();
  assert.deepEqual(s.kept(), [['ada: one', 40_000], ['bea: one', 45_000]]);
  const t = setup(); t.who = null; t.song('one'); t.hear(100); t.ears.rest();
  assert.deepEqual(t.told, []);
});
