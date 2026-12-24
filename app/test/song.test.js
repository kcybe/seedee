import test from 'node:test';
import assert from 'node:assert/strict';
import { Song } from '../src/cd/song.js';
import { setLink } from '../src/lib/server.ts';

// A deck on which only the uploads in `good` play.
class FakeDeck extends EventTarget {
  constructor(good) { super(); this.good = good; this.cued = []; this.on = false; this.el = { currentTime: 0 }; }
  cue(src, from) { this.cued.push(src.split('/').at(-1)); this.src = src; this.el.currentTime = from; return src; }
  clear(place) { this.src = ''; this.el.currentTime = place; }
  breaks() { this.dispatchEvent(new CustomEvent('fail', { detail: this.src })); }
  play() { this.on = true; const { src } = this; queueMicrotask(() => { if (!this.good.includes(src.split('/').at(-1))) this.dispatchEvent(new CustomEvent('fail', { detail: src })); }); }
}
const album = { artist: 'A', title: 'B' }, settle = () => new Promise((ok) => setTimeout(ok, 5));
function setup(good, more = async () => []) {
  const deck = new FakeDeck(good), said = [];
  let gaveUp = 0, asked = 0;
  const song = new Song(deck, { note: (t) => said.push(t), gaveUp: () => gaveUp++ }, (...a) => { asked++; return more(...a); });
  return { deck, song, said, get gaveUp() { return gaveUp; }, get asked() { return asked; } };
}

test('the first upload that plays is used', async () => {
  const s = setup(['b']);
  s.song.start(album, { title: 't', yt: ['a', 'b', 'c'] }); await settle();
  assert.deepEqual(s.deck.cued, ['a', 'b']);
  assert.deepEqual([s.song.upload, s.asked, s.song.over], ['b', 0, false]);
});

test('when they all refuse the server is asked once for others, then the song is given up', async () => {
  const s = setup(['d'], async (_, __, not) => { assert.deepEqual(not, ['a']); return ['a', 'c', 'd']; });
  s.song.start(album, { title: 't', yt: ['a'] }); await settle();
  assert.deepEqual(s.deck.cued, ['a', 'c', 'd']);
  assert.equal(s.gaveUp, 0);
  const none = setup([], async () => { throw new Error('offline'); });
  none.song.start(album, { title: 't', yt: [] }); await settle();
  assert.equal(none.gaveUp, 1);
  assert.equal(none.song.over, true);
  none.song.start(album, { title: 't', yt: ['a'] });
  assert.equal(none.song.over, false, 'can be tried again');
});

test('a song that breaks halfway goes on from there with the same upload', async () => {
  const s = setup(['a', 'a?again=1', 'a?again=2']);
  s.song.start(album, { title: 't', yt: ['a', 'b'] }); await settle();
  s.deck.el.currentTime = 100; s.deck.breaks(); await settle();
  assert.deepEqual([s.deck.cued, s.deck.el.currentTime], [['a', 'a?again=1'], 100]);
  s.deck.on = false; s.deck.el.currentTime = 200; s.deck.breaks(); await settle();
  assert.equal(s.deck.cued.length, 2, 'paused, it waits to be asked');
  s.song.resume(); await settle();
  assert.deepEqual([s.deck.cued, s.deck.el.currentTime, s.deck.on], [['a', 'a?again=1', 'a?again=2'], 200, true]);
  assert.equal(s.asked, 0);
});

test('a late answer does not touch the song that came after', async () => {
  let answer;
  const s = setup(['z'], () => new Promise((ok) => { answer = ok; }));
  s.song.start(album, { title: 'one', yt: [] });
  s.song.start(album, { title: 'two', yt: ['z'] });
  answer(['x']); await settle();
  s.deck.dispatchEvent(new CustomEvent('fail', { detail: '/api/stream/old' })); await settle();
  assert.deepEqual(s.deck.cued, ['z']);
  assert.equal(s.gaveUp, 0);
});

test('a song doesn’t wait for ever for a server that says nothing', async () => {
  const s = setup(['a']);
  globalThis.document = {}; // a greeting’s time limit asks whether the page is hidden, and outlives the test
  setLink(false);
  try {
    s.song.start(album, { title: 't', yt: ['a'] }); await settle();
    assert.deepEqual([s.deck.cued, s.gaveUp], [[], 1], 'there is nothing to ask for');
    const waited = s.song.wait(10);
    assert.deepEqual([s.song.waiting, s.said.at(-1)], [true, 'Loading…']);
    await waited;
    assert.deepEqual([s.song.waiting, s.song.over, s.said.at(-1)], [false, true, 'The server can’t be reached. Press play once it is back.']);
  } finally { setLink(true); }
});
