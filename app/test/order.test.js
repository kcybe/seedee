// The order a shuffled disc is played in, by itself.
import assert from 'node:assert/strict';
import test from 'node:test';
import { keysOf, Order } from '../src/cd/order.js';

const disc = (n) => Array.from({ length: n }, (_, i) => `s${i}`);
// a die that always falls the same way for one seed
const die = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
// Lets it play on from the song that plays, `n` songs, and gives them.
const hear = (o, n, round = false) => Array.from({ length: n }, () => { const key = o.next(round); if (key !== null) o.go(key); return key; });
const sorted = (a) => [...a].sort();

test('every song comes once, the one that plays first, and the same one whoever asks', () => {
  for (let seed = 1; seed < 40; seed++) {
    const o = new Order(disc(9), 's4', [], die(seed));
    assert.equal(o.next(false), o.next(false));
    assert.equal(o.next(true), o.next(false));
    const all = ['s4', ...hear(o, 8)];
    assert.deepEqual(sorted(all), disc(9));
    assert.equal(o.next(false), null, 'and then the disc is over');
    assert.equal(o.ahead.length, 0);
  }
});

test('a new round has every song again, and doesn’t begin with the one that just ended', () => {
  for (let seed = 1; seed < 200; seed++) {
    const o = new Order(disc(4), 's0', [], die(seed));
    hear(o, 3);
    const last = o.now, first = o.next(true);
    assert.notEqual(first, last, `seed ${seed}`);
    assert.equal(o.next(true), first, 'it is drawn once');
    assert.deepEqual(sorted(hear(o, 4, true)), disc(4));
  }
});

test('what is told of the next round is what comes, whatever happens before it begins', () => {
  for (let seed = 1; seed < 200; seed++) {
    const o = new Order(disc(6), 's0', [], die(seed)), told = [...o.upcoming(true)];
    assert.equal(told.length, 11); assert.notEqual(told[4], told[5], 'no song twice in a row');
    assert.deepEqual(Array.from({ length: 11 }, () => { o.upcoming(true); return hear(o, 1, true)[0]; }), told, `seed ${seed}`);
  }
  // a song that is chosen, one that is heard out of turn and a step back leave the round after this one as it was, but for what this one ends with
  const o = new Order(disc(8), 's0', [], die(5)), next = o.upcoming(true).slice(7);
  o.go(o.ahead[2]); o.took(o.ahead[1]); hear(o, 1, true); o.back(); assert.deepEqual(o.upcoming(true).slice(-8), next);
  o.go(o.ahead.at(-1)); const now = [...o.upcoming(true)]; assert.deepEqual(sorted(now.slice(-8)), disc(8)); assert.notEqual(now.at(-9), now.at(-8)); assert.deepEqual(hear(o, now.length, true), now);
  // also one that is chosen out of the next round
  const p = new Order(disc(5), 's0', [], die(8)); hear(p, 4, true); const round = [...p.upcoming(true)]; p.go(round[2]); assert.deepEqual(p.ahead, round.filter((k) => k !== round[2]));
});

test('a disc with one song is followed by it, round and round, and ends without', () => {
  const o = new Order(['a'], 'a');
  assert.equal(o.next(false), null);
  assert.deepEqual(hear(o, 3, true), ['a', 'a', 'a']);
  assert.equal(new Order([], null).next(true), null);
});

test('back is the song that was heard before, and forward again is this one', () => {
  const o = new Order(disc(8), 's0', [], die(7)), heard = ['s0', ...hear(o, 4)];
  assert.equal(o.back(), heard[3]);
  assert.equal(o.next(false), heard[4]);
  assert.equal(o.back(), heard[2]);
  assert.deepEqual(hear(o, 2), [heard[3], heard[4]]);
  for (let i = 3; i >= 0; i--) assert.equal(o.back(), heard[i]);
  assert.equal(o.back(), null, 'nothing before the first');
  assert.deepEqual(sorted(['s0', ...hear(o, 7)]), disc(8), 'and every song still comes once');
});

test('a song that is chosen takes its turn now, and the rest still come', () => {
  const o = new Order(disc(8), 's0', [], die(3)), heard = ['s0', ...hear(o, 2)];
  const chosen = o.ahead[3];
  o.go(chosen); heard.push(chosen);
  heard.push(...hear(o, 4));
  assert.deepEqual(sorted(heard), disc(8));
  assert.equal(o.next(false), null);
  // chosen once all are played: they all come again from there
  o.go('s5');
  assert.deepEqual(sorted(['s5', ...hear(o, 7)]), disc(8));
});

test('a song that was heard can be chosen again', () => {
  const o = new Order(disc(5), 's0', [], die(9)), [one, two] = hear(o, 2);
  o.go(one);
  assert.equal(o.back(), two);
});

test('a song that never played is not one to go back to', () => {
  const o = new Order(disc(5), 's0', [], die(11)), [one, two] = hear(o, 2);
  o.go(o.ahead[0], true); // `two` wouldn't play
  assert.equal(o.back(), one);
  assert.ok(!o.done().includes(two));
});

test('songs that come to the disc are mixed into what is to come, but not in front of the next one', () => {
  for (let seed = 1; seed < 50; seed++) {
    let keys = disc(6);
    const o = new Order(keys, 's0', [], die(seed)), before = o.ahead.slice(), heard = ['s0', ...hear(o, 2)];
    keys = [...keys, 'new1', 'new2', 'new3'];
    o.sync(keys);
    assert.equal(o.next(false), before[2]);
    assert.deepEqual(o.ahead.filter((k) => !k.startsWith('new')), before.slice(2), 'the rest keep their order');
    heard.push(...hear(o, 6));
    assert.deepEqual(sorted(heard), sorted(keys));
  }
});

test('a song that is taken off leaves the rest as it was, also when it comes back', () => {
  const keys = disc(7), o = new Order(keys, 's0', [], die(5)), before = o.ahead.slice();
  const [one] = hear(o, 1), gone = before[3];
  o.sync(keys.filter((k) => k !== gone && k !== one));
  assert.deepEqual(o.ahead, before.slice(1).filter((k) => k !== gone));
  o.sync(keys.slice());
  assert.equal(o.ahead.filter((k) => k === gone).length, 1, 'still to come');
  assert.ok(!o.ahead.includes(one), 'what was heard doesn’t come again');
});

test('the song that plays can be taken off and put back without being played twice', () => {
  const keys = disc(4), o = new Order(keys, 's0', [], die(2));
  o.sync(keys.slice(1)); o.sync(keys.slice());
  assert.deepEqual(sorted(o.ahead), ['s1', 's2', 's3']);
});

test('what has been played is remembered, and the round goes on from it', () => {
  const o = new Order(disc(8), 's0', [], die(21)), heard = ['s0', ...hear(o, 3)];
  const done = o.done();
  assert.deepEqual(done, heard.slice(0, 3));
  const again = new Order(disc(8), heard[3], done, die(4));
  assert.deepEqual(sorted([...done, again.now, ...again.ahead]), disc(8));
  assert.equal(again.back(), heard[2], 'also what was before');
  // in the round after the first, only that round counts
  hear(o, 4); hear(o, 3, true);
  assert.equal(o.done().length, 2);
});

test('the songs of a disc are known apart, also two of one upload or with none', () => {
  const tracks = [{ title: 'A', ms: 1, yt: ['x'] }, { title: 'B', ms: 2, yt: ['x'] }, { title: 'C', ms: 3, yt: [] }, { title: 'D', ms: 4, yt: [] }];
  assert.deepEqual(keysOf(tracks), ['x', 'x#1', 'C 3', 'D 4']);
  assert.equal(keysOf(tracks), keysOf(tracks));
  tracks.push({ title: 'E', ms: 5, yt: ['y'] }); // as a radio writes itself on
  assert.equal(keysOf(tracks).length, 5);
});
