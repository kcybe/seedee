// The daily mixes of many people with all kinds of shelves, on several days. What a mix has on it goes by the dice, and
// the dice by the person and the day, so a look at one of them says little. What YouTube Music would answer is in the
// server's database from the start, so nobody is asked and it takes a moment.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { stack } from './stack.js';

// Eight kinds of music with twenty bands each, who have thirty songs. The listeners of a band also play the eight after it.
// The songs of one kind take from five to almost eight minutes, and of another there are three bands in all.
const KINDS = 8, BANDS = 20, SONGS = 30, LONG = 6, RARE = 7, two = (n) => String(n).padStart(2, '0');
const band = (kind, n) => { n %= kind === RARE ? 3 : BANDS; return { kind, n, id: `UC${`k${kind}b${two(n)}`.padEnd(22, '_')}`, name: `Band ${kind} ${two(n)}` }; };
const near = (b) => Array.from({ length: b.kind === RARE ? 2 : 8 }, (_, i) => band(b.kind, b.n + i + 1));
const song = (b, k) => ({ id: `k${b.kind}b${two(b.n)}s${two(k)}xxx`, title: `Tune ${b.kind} ${two(b.n)} ${two(k)}`, by: b, s: b.kind === LONG ? 300 + ((b.n * 7 + k * 13) % 9) * 20 : 200 });
const record = (b, d, songs = 10) => ({ id: `MPREb_k${b.kind}b${two(b.n)}d${d}n${songs}`, title: `Record ${d}`, artist: b.name, lead: { id: b.id, name: b.name }, year: 2000, kind: songs > 3 ? 'Album' : 'Single', link: '', art: null, room: '#e2573f', tracks: Array.from({ length: songs }, (_, i) => song(b, d * 10 + i)).map((s) => ({ title: s.title, ms: s.s * 1000, yt: [s.id] })) });
const every = (kinds, bands, job) => Array.from({ length: kinds }, (_, k) => Array.from({ length: bands }, (_, n) => job(band(k, n)))).flat();

// A radio begins with its song and plays the band and those near it, mostly what they are known for.
function radio(seed, b, first) {
  const roll = createHash('shake256', { outputLength: 200 }).update(seed).digest(), bands = [b, b, ...near(b), ...near(band(b.kind, b.n + 8))];
  const songs = [...(first ? [first] : []), ...Array.from({ length: 50 }, (_, i) => song(bands[roll[i * 2] % bands.length], Math.floor((roll[i * 2 + 1] / 256) ** 2 * SONGS)))];
  return [...new Map(songs.map((s) => [s.id, s])).values()].map((s) => ({ id: s.id, title: s.title, artist: s.by.name, artistId: s.by.id, album: { id: `MPREb_${s.id}`, title: 'A record' }, s: s.s, explicit: false, art: 'https://yt3.ggpht.com/c' }));
}

const SHELVES = {
  'one disc': [record(band(0, 0), 0)],
  'one artist': [0, 1, 2].map((d) => record(band(0, 0), d)),
  'four artists who have nothing to do with each other': [0, 1, 2, 3].map((k) => record(band(k, 0), 0)),
  'ten singles': every(2, 5, (b) => record(b, 0, 1)),
  'three songs in all': [record(band(0, 0), 0, 1), record(band(3, 0), 0, 2)],
  'six discs, and a single from elsewhere': [...every(3, 2, (b) => record(b, 0)), record(band(5, 0), 0, 1)],
  'a song or two each by forty artists': every(4, 10, (b) => record(b, 0, 1 + (b.n % 2))),
  'a hundred discs': every(5, 10, (b) => [0, 1].map((d) => record(b, d))).flat(),
  'long songs, three by one artist and two by another': [record(band(LONG, 0), 0, 3), record(band(LONG, 1), 0, 2)],
  'ten long singles': Array.from({ length: 10 }, (_, n) => record(band(LONG, n * 2), 0, 1)),
  'an artist whose radio has two others': [record(band(RARE, 0), 0)],
  'one artist under two names, and another': [record(band(0, 0), 0, 3), { ...record(band(0, 0), 1, 1), artist: 'The Band 0 00', lead: { id: band(0, 0).id, name: 'The Band 0 00' } }, record(band(4, 0), 0)],
};
const PEOPLE = 10, day = (ago) => new Date(Date.now() - 4 * 36e5 - ago * 864e5).toISOString().slice(0, 10);
const key = (t) => `${t.by}|${t.title}`, most = (list) => Math.max(...Map.groupBy(list, (x) => x).values().map((l) => l.length));

test('daily mixes, whoever they are for', { timeout: 60_000 }, async (t) => {
  const s = await stack(), db = new DatabaseSync(path.join(s.home, 'seedee.sqlite')), fetched = new DatabaseSync(path.join(s.home, 'fetched.sqlite'));
  t.after(async () => { db.close(); fetched.close(); await s.close(); });
  const answer = fetched.prepare('INSERT OR REPLACE INTO answers VALUES (?, ?, ?)'), now = Date.now();
  fetched.exec('BEGIN');
  every(KINDS, BANDS, (b) => {
    answer.run(`artist:v3:${b.id}`, JSON.stringify({ id: b.id, name: b.name, art: null, discs: [], related: near(b).map(({ id, name }) => ({ id, name, art: null })), radio: `RDEM${b.id}` }), now);
    answer.run(`radio:v1:RDEM${b.id}`, JSON.stringify(radio(b.id, b)), now);
  });
  for (const { lead, tracks } of Object.values(SHELVES).flat()) for (const { yt: [id], title } of tracks) { const [, kind, n] = title.split(' '), b = band(+kind, +n); assert.equal(b.id, lead.id); answer.run(`radio:v1:${id}`, JSON.stringify(radio(id, b, { id, title, by: b })), now); }
  const away = band(0, 6); // see the last test
  answer.run('ai-artists:v1', JSON.stringify([away.id]), now);
  fetched.exec('COMMIT');
  const me = s.call.as(await s.member());

  // All mixes that so many people with these discs get on three days, one of them after another. `also` adds to what they did.
  let last = 100;
  async function mixesFor(discs, also) {
    const out = [];
    for (let i = 0; i < PEOPLE; i++) {
      const id = ++last;
      db.exec('BEGIN');
      db.prepare('INSERT INTO users (id, name, email, password, owner, created_at) SELECT ?, name, ?, password, 0, created_at FROM users WHERE id = 1').run(id, `${id}@example.com`);
      for (const d of discs) { db.prepare('INSERT OR IGNORE INTO records VALUES (?, ?, ?)').run(d.id, JSON.stringify(d), now); db.prepare('INSERT INTO collection (user_id, disc, at) VALUES (?, ?, ?)').run(id, d.id, now); }
      also?.(id);
      db.prepare('UPDATE auth_access_tokens SET tokenable_id = ?').run(id); // Ada is this one now
      db.exec('COMMIT');
      const days = [];
      for (const ago of [1, 0, -1]) { const { status, data } = await me(`/api/store/mixes?day=${day(ago)}`); assert.equal(status, 200); days.push(data); }
      out.push(days);
    }
    return out;
  }

  for (const [name, discs] of Object.entries(SHELVES)) await t.test(name, async () => {
    const knows = new Set(discs.flatMap((d) => d.tracks.map((x) => `${d.artist}|${x.title}`))), isKnown = (x) => knows.has(key(x)), people = await mixesFor(discs);
    for (const mixes of people.flat()) {
      const daily = mixes.filter((m) => m.title.startsWith('Daily Mix')), all = mixes.flatMap((m) => m.tracks);
      assert.ok(daily.length >= 1 && daily.length <= 4, `${daily.length} daily mixes`);
      assert.equal(new Set(all.map(key)).size, all.length, 'no song twice, on any of them');
      for (const m of mixes) {
        const by = m.tracks.map((x) => x.by);
        assert.ok(m.tracks.length >= 8 && m.tracks.length <= 20, `${m.title}: ${m.tracks.length} songs`);
        assert.ok(!by.some((b, i) => i && b === by[i - 1]), `${m.title} has two songs by one artist after another`);
        assert.ok(most(by) <= 5, `${m.title}: ${most(by)} songs by one artist`);
      }
      for (const m of daily) {
        const n = m.tracks.filter(isKnown).length, late = m.tracks.slice(m.tracks.length / 2).filter(isKnown).length;
        assert.ok(n >= Math.min(5, knows.size) && n <= m.tracks.length * 0.7, `${m.title}: ${n} known of ${m.tracks.length}`);
        assert.ok(late >= Math.floor(n / 2) - 1, `${m.title}: ${late} of ${n} known ones in its second half`);
      }
      assert.deepEqual(mixes.filter((m) => !daily.includes(m)).flatMap((m) => m.tracks).filter((x) => discs.some((d) => d.artist === x.by)), [], 'New to you is by nobody they know');
    }
    // who knows songs by many artists gets half a mix of them, and not from the same few artists every day
    const artists = new Set(discs.map((d) => d.artist)).size;
    if (artists >= 40) {
      for (const [m] of people.flat()) { const n = m.tracks.filter(isKnown).length; assert.ok(n >= 8, `${m.title}: ${n} known of ${m.tracks.length}`); }
      for (const days of people) { const n = new Set(days.flat().flatMap((m) => m.tracks).filter(isKnown).map((x) => x.by)).size; assert.ok(n > 15, `${n} of their ${artists} artists in three days`); }
    }
    if (knows.size < 5) assert.deepEqual(people.flat().map((mixes) => mixes.filter((m) => m.title.startsWith('Daily Mix')).length), Array(PEOPLE * 3).fill(1), 'a few songs make one mix');
  });

  await t.test('an artist somebody turned away doesn’t come back for being close to others', async () => {
    // twelve artists they like more, and three songs by one like those, of which they once heard a bit
    const discs = every(3, 4, (b) => record(b, 0)), play = db.prepare('INSERT INTO plays (user_id, at, song, title, artist, artist_id, album, ms, heard) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const heard = (id, ago, artistId) => [1, 2, 3].forEach((k) => { const x = song(away, k); play.run(id, now - (ago + k) * 864e5, x.id, x.title, away.name, artistId, 'A record', x.s * 1000, 30_000); });
    const isOn = async (also) => (await mixesFor(discs, also)).flat(2).flatMap((m) => m.tracks).some((x) => x.by === away.name);
    assert.ok(await isOn((id) => heard(id, 20, away.id)), 'they are on a mix when nothing speaks against it');
    assert.ok(!await isOn((id) => {
      heard(id, 20, away.id);
      for (const k of [10, 11]) db.prepare('INSERT INTO offers VALUES (?, ?, ?, ?, 1, ?)').run(id, song(away, k).id, song(away, k).title, away.name, now);
    }), 'two of their songs were “Not for me”');
    assert.ok(!await isOn((id) => {
      heard(id, 20, null); heard(id, 0, away.id); // the first time it wasn't known which of that name it was
      db.prepare('UPDATE users SET preferences = ? WHERE id = ?').run(JSON.stringify({ skipAi: true }), id);
    }), 'they are on the list of AI artists');
  });
  assert.deepEqual(s.yt.asked, [], 'nobody was asked');
});
