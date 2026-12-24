import './empty_home.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { RATE, peaksOf, signatureOf } from '../app/audio/fingerprint.js';
import { bestPart } from '../app/services/best_part.js';
import { dice, draw } from '../app/services/chance.ts';
import { ARTISTS, channel } from './discovery_world.js';
import { services } from './lyrics.js';
import { stack } from './stack.js';
import { RADIOHEAD } from './youtube.js';

const post = (body) => ({ method: 'POST', body }), day = (ago = 0) => new Date(Date.now() - 4 * 36e5 - ago * 864e5).toISOString().slice(0, 10);
const key = (t) => `${t.by}|${t.title}`, artists = (disc) => disc.tracks.map((t) => t.by.split(',')[0]);
const neighbours = (list) => list.some((v, i) => i && v === list[i - 1]);

// ---------- the parts ----------
const tone = (seconds, ...notes) => Int16Array.from({ length: seconds * RATE }, (_, i) => notes.reduce((s, [hz, from, to]) => s + (i >= from * RATE && i < to * RATE ? 6000 * Math.sin((2 * Math.PI * hz * i) / RATE) : 0), 0));

test('a fingerprint has the tones of a sound where they were', () => {
  const peaks = peaksOf(tone(4, [440, 0.5, 1], [1000, 1.5, 2], [3000, 2.5, 3])), at = (band, hz) => peaks[band].filter((p) => Math.abs((p.pitch * RATE) / 2048 / 64 - hz) < 4);
  for (const [band, hz, from, to] of [[0, 440, 0.5, 1], [1, 1000, 1.5, 2], [2, 3000, 2.5, 3]]) {
    const found = at(band, hz);
    assert.ok(found.length, `${hz} Hz is in band ${band}`);
    for (const { step } of found) { const s = (step * 128 + 1024) / RATE; assert.ok(s > from - 0.1 && s < to + 0.1, `${hz} Hz at ${s} s`); }
  }
  assert.deepEqual(peaksOf(new Int16Array(RATE * 2)).flat(), [], 'silence has none');
  assert.deepEqual(peaksOf(new Int16Array(10)).flat(), []);
});
test('a fingerprint is written down with its length, size and checksum', () => {
  const { ms, uri } = signatureOf(tone(3, [440, 0, 3], [900, 1, 2])), b = Buffer.from(uri.split(',')[1], 'base64');
  assert.equal(ms, 3000);
  assert.equal(b.readUInt32LE(0), 0xcafe2580);
  assert.equal(b.readUInt32LE(8), b.length - 48);
  assert.equal(b.length % 4, 0);
});
test('a sample begins where people go back to', () => {
  const heat = (hot) => Array.from({ length: 100 }, (_, i) => (i < 3 ? 1 : 0.6 - i / 250) + (hot(i) ? 0.3 : 0)); // falls all the way, as people leave
  assert.ok(Math.abs(bestPart({ step: 2000, heat: heat((i) => i >= 60 && i < 75) }, 200) - 118) <= 6);
  assert.equal(bestPart({ step: 2000, heat: heat(() => false) }, 200), 60, 'nothing stands out');
  assert.equal(bestPart(null, 200), 60);
  assert.equal(bestPart({ step: 2000, heat: heat((i) => i > 95) }, 200) <= 170, true, 'there is half a minute left to play');
  assert.equal(bestPart(null, 20), 0, 'a short one from the start');
});
test('chance is the same for the same words, and follows the weights', () => {
  const list = Array.from({ length: 30 }, (_, i) => i), take = (words) => draw(dice(words), list, 10, (n) => n);
  assert.deepEqual(take('a'), take('a'));
  assert.notDeepEqual(take('a'), take('b'));
  assert.equal(new Set(take('c')).size, 10);
  const first = Array.from({ length: 300 }, (_, i) => draw(dice(`x${i}`), ['much', 'little', 'never'], 3, (n) => ({ much: 9, little: 1, never: 0 })[n]));
  assert.ok(first.every((f) => f.length === 2 && !f.includes('never')));
  assert.ok(Math.abs(first.filter((f) => f[0] === 'much').length / 300 - 0.9) < 0.07);
});

// ---------- the server ----------
const db = (home, job) => { const d = new DatabaseSync(path.join(home, 'seedee.sqlite')); try { return job(d); } finally { d.close(); } };
// A mix as if it had been made today, its id ending in twelve times `c`.
function made(home, user, c, title, tracks) {
  const id = `mix:${day()}:${c.repeat(12)}`, disc = { id, title, artist: tracks[0].by, year: null, kind: 'Mix', link: '', art: null, room: '#e2573f', tracks };
  db(home, (d) => d.prepare('INSERT INTO mixes VALUES (?, ?, ?, 1, ?, ?)').run(id, user, day(), JSON.stringify(disc), Date.now()));
  return id;
}
// How many songs of a disc are in the folder once saving is over; what is there already isn't saved at all.
async function saved(me, id) {
  for (let i = 0; i < 300; i++) { const { jobs, local } = (await me('/api/downloads')).data, job = jobs[id]; if (job ? !['queued', 'downloading'].includes(job.status) : local[id].have === local[id].total) return { ...local[id], failed: job?.failed ?? 0 }; await new Promise((ok) => setTimeout(ok, 100)); }
  throw new Error('It is not saved');
}
const tree = async (home) => { const dir = path.join(home, 'Music'); return (await fs.readdir(dir, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => path.relative(dir, path.join(f.parentPath, f.name)).replaceAll(path.sep, '/')).sort(); };
// Somebody with records by a few artists, and a history if asked for.
const SHELF = ['MPREb_okcomp', 'MPREb_damnce', 'MPREb_amber00', 'MPREb_birch00', 'MPREb_cedar00', 'MPREb_dune00', 'MPREb_ember00'];
async function shopper({ call, member }, records = SHELF) {
  const me = call.as(await member());
  for (const id of records) assert.equal((await me('/api/shelf', post({ id }))).status, 200, id);
  return me;
}

// Plays as a device sends them, in batches.
const song = (artist, n, more) => ({ at: Date.now() - 36e5 - n * 3e5, song: `${artist.toLowerCase().slice(0, 5)}song${String(n).padStart(2, '0')}`, title: `${artist} song ${n}`, artist, artistId: channel(ARTISTS.indexOf(artist)), album: `${artist} record`, disc: `MPREb_${artist.toLowerCase()}00`, ms: 200_000, heard: 200_000, ...more });
async function listener(me) {
  const { id } = (await me('/api/home')).data.user, plays = [];
  return { on: (...some) => plays.push(...some), told: async () => { while (plays.length) assert.equal((await me('/api/plays', post({ user: id, plays: plays.splice(0, 20) }))).status, 200); } };
}

const AI_LIST = 'raw.githubusercontent.com/xoundbyte/soul-over-ai/main/dist/artists.json';
test('discovery', { concurrency: 6 }, async (t) => {
  const outside = await services();
  t.after(() => outside.close());
  const it = (name, job, env) => t.test(name, { timeout: 40_000 }, async () => { const s = await stack(env); try { await job(s); } finally { await s.close(); } });
  await Promise.all([
    it('mixes are varied, half known, and never repeat a song', async (s) => {
      const me = await shopper(s), { status, data: mixes } = await me(`/api/store/mixes?day=${day()}`);
      assert.equal(status, 200);
      const daily = mixes.filter((m) => m.title.startsWith('Daily Mix')), strange = mixes.find((m) => m.title === 'New to you');
      assert.ok(daily.length >= 2 && daily.length <= 4, `${daily.length} daily mixes`);
      assert.deepEqual(daily.map((m) => m.title), daily.map((_, i) => `Daily Mix ${i + 1}`));
      const all = mixes.flatMap((m) => m.tracks), shelf = (await me('/api/home')).data.own.added, known = new Set([...shelf.flatMap((a) => a.tracks.map((x) => `${a.artist}|${x.title}`)), ...['Everything In Its Right Place', 'Kid A', 'Idioteque'].map((x) => `Radiohead|${x}`)]);
      assert.equal(new Set(all.map(key)).size, all.length, 'no song twice, on any of them');
      for (const m of mixes) {
        assert.equal(neighbours(artists(m)), false, `${m.title} has two songs by one artist after another`);
        assert.ok(m.tracks.length >= 8 && m.tracks.length <= 20 && m.tracks.reduce((n, x) => n + x.ms, 0) <= 80 * 60_000, m.title);
        assert.ok(Math.max(...Map.groupBy(artists(m), (a) => a).values().map((l) => l.length)) <= 5, m.title);
        assert.ok(m.tracks.every((x) => x.by && x.on.title && x.yt.length && x.title !== 'A film about it'), m.title);
        assert.match(m.room, /^#[0-9a-f]{6}$/); assert.equal(m.kind, 'Mix'); assert.equal(m.art, null);
      }
      for (const m of daily) { const n = m.tracks.filter((x) => known.has(key(x))).length; assert.ok(n >= 3 && n <= m.tracks.length * 0.7, `${m.title}: ${n} known of ${m.tracks.length}`); }
      const theirs = new Set(['Radiohead', ...shelf.map((a) => a.artist)]);
      assert.ok(strange, 'there is one with nobody they know');
      assert.deepEqual(strange.tracks.filter((x) => theirs.has(x.by)), []);
      assert.match(all.find((x) => x.on.art).on.art, /^\/api\/img\?u=/, 'covers come from us');
    }),

    it('they stay as they are all day, and are other ones tomorrow', async (s) => {
      const me = await shopper(s), today = (await me(`/api/store/mixes?day=${day()}`)).data, asked = s.yt.asked.length;
      const again = await Promise.all([me(`/api/store/mixes?day=${day()}`), me(`/api/store/mixes?day=${day()}`)]);
      for (const r of again) assert.deepEqual(r.data, today);
      assert.equal(s.yt.asked.length, asked, 'nothing is asked again');
      await me('/api/shelf', post({ id: 'MPREb_fjord00' }));
      assert.deepEqual((await me(`/api/store/mixes?day=${day()}`)).data, today, 'also with another disc on the shelf');
      const other = (await me(`/api/store/mixes?day=${day(-1)}`)).data;
      assert.notDeepEqual(other.map((m) => m.tracks.map(key)), today.map((m) => m.tracks.map(key)));
      assert.deepEqual((await me('/api/store/mixes?day=1999-01-01')).data, today, 'a clock that is far off gets today');
      const bob = s.call.as(await s.member('Bob'));
      assert.equal((await bob(`/api/store/album/${today[0].id}`)).status, 404, 'nobody else can open them');
      assert.equal((await bob('/api/shelf', post({ id: today[0].id }))).status, 404);
      assert.deepEqual((await me(`/api/store/album/${today[0].id}`)).data, today[0]);
      assert.equal((await s.call('/api/store/mixes')).status, 401);
    }),

    it('few discs make few mixes, and none make none', async (s) => {
      const me = s.call.as(await s.member()), first = (await me('/api/store/mixes')).data;
      assert.deepEqual(first.map((m) => m.title), ['Daily Mix 1', 'New to you'], 'the starter disc is enough');
      const bob = s.call.as(await s.member('Bob'));
      await bob('/api/shelf/kid-a', { method: 'DELETE' });
      assert.deepEqual((await bob('/api/store/mixes')).data, []);
      await bob('/api/shelf', post({ id: 'MPREb_okcomp' }));
      assert.ok((await bob('/api/store/mixes')).data.length > 0, 'and it is not stuck with that for the day');
    }),

    it('without YouTube there is no mix, and it is made later', async (s) => {
      const me = s.call.as(await s.member());
      s.yt.down = true;
      assert.ok((await me('/api/store/mixes')).status >= 500);
      s.yt.down = false;
      assert.equal((await me('/api/store/mixes')).data.length, 2);
    }),

    it('what somebody listens to counts, and what isn’t for them stays away', async (s) => {
      const me = await shopper(s, []), hear = await listener(me);
      for (let i = 0; i < 40; i++) hear.on(song('Lagoon', i % 10, { at: Date.now() - (3 + i) * 864e5, art: 'https://i.ytimg.com/x.jpg', heard: i % 4 ? 200_000 : 30_000 }));
      for (let i = 0; i < 10; i++) hear.on(song('Amber', i, { disc: undefined, album: `Amber song ${i}` })); // nobody knew which record these are from
      await hear.told();
      assert.equal((await me('/api/store/not-for-me', post({ song: 'lagoosong05', title: 'Lagoon song 5', artist: 'Lagoon' }))).status, 200);
      for (const n of [1, 2]) await me('/api/store/not-for-me', post({ song: `kelpsong${n}00`, title: `Kelp song ${n}`, artist: 'Kelp' }));
      const mixes = (await me('/api/store/mixes')).data, all = mixes.flatMap((m) => m.tracks), lagoon = all.filter((x) => x.by === 'Lagoon').map((x) => x.title);
      assert.ok(lagoon.length >= 3, 'they play Lagoon most');
      assert.ok(!lagoon.includes('Lagoon song 5'), 'not for them');
      assert.deepEqual(all.filter((x) => x.by === 'Kelp'), [], 'two songs that weren’t for them, and it is the artist');
      assert.equal(all.find((x) => x.by === 'Lagoon').on.art, `/api/img?u=${encodeURIComponent('https://i.ytimg.com/x.jpg')}`);
      assert.ok(all.some((x) => x.by === 'Amber' && !x.on), 'nor does a song need a record');
      await me('/api/store/not-for-me', { method: 'DELETE', body: { song: 'lagoosong05', title: 'Lagoon song 5', artist: 'Lagoon' } });
      assert.equal(db(s.home, (d) => d.prepare('SELECT refused FROM offers WHERE song = ?').get('lagoosong05').refused), 0);
    }),

    it('a history that is switched off or cleared says nothing to the mixes', async (s) => {
      const me = await shopper(s, []), hear = await listener(me), art = 'https://i.ytimg.com/lagoon.jpg';
      // the cover tells the songs from their history from those a radio brings
      const known = async () => (await me('/api/store/mixes')).data.flatMap((m) => m.tracks).some((x) => x.on.art === `/api/img?u=${encodeURIComponent(art)}`);
      for (let i = 0; i < 30; i++) hear.on(song('Lagoon', i % 15, { at: Date.now() - (3 + i) * 864e5, art }));
      await hear.told();
      await me('/api/account/preferences', { method: 'PATCH', body: { history: false } });
      assert.equal(await known(), false, 'switched off');
      db(s.home, (d) => d.exec('DELETE FROM mixes'));
      await me('/api/account/preferences', { method: 'PATCH', body: { history: true } });
      assert.equal(await known(), true, 'and on again');

      const { data: [offered, refused] } = await me('/api/store/samples', post({})), radio = (await me('/api/store/radio', post({ song: 'svwJTnZOaco', title: 'Idioteque', artist: 'Radiohead' }))).data, [old] = (await me('/api/store/mixes')).data;
      await me('/api/store/not-for-me', post({ song: refused.pick.id, title: refused.pick.title, artist: refused.artist }));
      assert.equal((await me('/api/plays', { method: 'DELETE' })).status, 200);
      assert.equal((await me(`/api/store/album/${old.id}`)).status, 404, 'what was made from it is gone');
      assert.equal(await known(), false, 'and there are others at once');
      assert.deepEqual(db(s.home, (d) => d.prepare('SELECT song FROM offers').all()).map((o) => o.song), [refused.pick.id], `what was refused stays refused, and ${offered.pick.title} is new again`);
      assert.equal((await me(`/api/store/album/${radio.id}`)).status, 200, 'the radio that plays goes on');
    }),

    it('a mix is never a favourite record', async (s) => {
      const me = await shopper(s, []), hear = await listener(me), [mix] = (await me('/api/store/mixes')).data;
      hear.on(song('Fjord', 1), song('Fjord', 2, { album: mix.title, disc: mix.id }));
      await hear.told();
      const { discs, artists: [artist] } = (await me('/api/replay?by=all')).data;
      assert.deepEqual([discs.map((d) => d.id), artist.name, artist.plays], [['MPREb_fjord00'], 'Fjord', 2], 'what was heard counts all the same');
    }),

    it('AI artists are left out when somebody asks for that', async (s) => {
      // Birch and Harbor are on the list this server fetched
      db(s.home, () => {}); const f = new DatabaseSync(path.join(s.home, 'fetched.sqlite'));
      f.prepare('INSERT INTO answers VALUES (?, ?, ?)').run('ai-artists:v1', JSON.stringify([channel(1), channel(7)]), Date.now()); f.close();
      const me = await shopper(s, ['MPREb_amber00', 'MPREb_birch00', 'MPREb_cedar00', 'MPREb_dune00']), by = (discs) => new Set(discs.flatMap((m) => m.tracks.map((x) => x.by)));
      const before = by((await me('/api/store/mixes')).data);
      assert.ok(before.has('Birch') && before.has('Harbor'));
      await me('/api/account/preferences', { method: 'PATCH', body: { skipAi: true } });
      const none = (list) => assert.ok(!list.has('Birch') && !list.has('Harbor'), [...list].join());
      none(by((await me('/api/store/mixes')).data)); none(by((await me(`/api/store/mixes?day=${day(-1)}`)).data));
      none(by([(await me('/api/store/radio', post({ name: 'Amber', artist: channel(0) }))).data]));
      none(new Set((await me('/api/store/samples', post({}))).data.map((x) => x.artist)));
      const front = (await me('/api/store/front')).data;
      none(new Set([...front.discs, ...front.fresh].map((d) => d.artist))); none(new Set(front.artists.map((a) => a.name)));
      assert.equal((await me('/api/store/album/MPREb_birch00')).status, 200, 'it can still be looked up');
    }),

    it('nobody waits for the list of AI artists', async (s) => {
      // the one it has is old, and there is no new one to be had
      const f = new DatabaseSync(path.join(s.home, 'fetched.sqlite')); f.prepare('INSERT INTO answers VALUES (?, ?, ?)').run('ai-artists:v1', JSON.stringify([channel(1)]), Date.now() - 20 * 864e5); f.close();
      outside.answers[AI_LIST] = () => new Promise(() => {});
      const me = await shopper(s, ['MPREb_amber00']), began = performance.now(), names = async (me) => (await me('/api/store/front')).data.artists.map((a) => a.name);
      await me('/api/account/preferences', { method: 'PATCH', body: { skipAi: true } });
      assert.deepEqual([(await names(me)).filter((n) => ['Birch', 'Cedar'].includes(n)), outside.asked.includes(AI_LIST), performance.now() - began < 8000], [['Cedar'], true, true]);
      // a new one is used as soon as it is there
      outside.answers[AI_LIST] = [channel(2), ...Array.from({ length: 100 }, (_, i) => `UC${String(i).padStart(22, '0')}`)].map((youtube) => ({ youtube }));
      const other = await stack({ FAKE_LYRICS: outside.url });
      try {
        const him = await shopper(other, ['MPREb_amber00']); await him('/api/account/preferences', { method: 'PATCH', body: { skipAi: true } });
        for (let i = 0; (await names(him)).includes('Cedar'); i++) { assert.ok(i < 50, 'it never comes'); await new Promise((ok) => setTimeout(ok, 100)); }
      } finally { await other.close(); }
    }, { FAKE_LYRICS: outside.url }),

    it('new records by the artists on the shelf stand apart', async (s) => {
      const me = await shopper(s, ['MPREb_okcomp', 'MPREb_amber00']), look = async () => (await me('/api/store/front')).data;
      const front = await look();
      assert.deepEqual(front.fresh, [], 'what is on the shelf isn’t new');
      assert.ok(front.discs.length > 0);
      db(s.home, (d) => { const a = JSON.parse(d.prepare("SELECT body FROM records WHERE id = 'MPREb_amber00'").get().body); d.prepare("UPDATE records SET body = ? WHERE id = 'MPREb_amber00'").run(JSON.stringify({ ...a, title: 'An older one' })); });
      const later = await look();
      assert.deepEqual(later.fresh.map((d) => d.title), ['Amber record']);
      assert.ok(!later.discs.some((d) => d.title === 'Amber record'), 'and only there');
    }),

    it('a radio begins with its song and goes on without repeating itself', async (s) => {
      const me = s.call.as(await s.member()), { status, data: radio } = await me('/api/store/radio', post({ song: 'svwJTnZOaco', title: 'Idioteque', artist: 'Radiohead' }));
      assert.equal(status, 200);
      assert.deepEqual([radio.title, radio.radio, radio.kind, radio.tracks[0].title], ['Idioteque radio', true, 'Mix', 'Idioteque']);
      assert.ok(radio.tracks.length >= 20); assert.equal(neighbours(artists(radio)), false);
      const songs = [...radio.tracks];
      for (let i = 0; i < 3; i++) {
        const { data } = await me(`/api/store/radio/${radio.id}`, post({}));
        assert.ok(data.tracks.length >= 5, `${data.tracks.length} more`);
        songs.push(...data.tracks);
      }
      assert.equal(new Set(songs.map(key)).size, songs.length); assert.equal(neighbours(songs.map((x) => x.by)), false);
      assert.equal((await me(`/api/store/album/${radio.id}`)).data.tracks.length, songs.length, 'it is the same on another device');
      for (const from of [{ name: 'Radiohead', artist: RADIOHEAD }, { name: 'Radiohead' }, { disc: 'kid-a' }, { disc: 'MPREb_okcomp' }, { disc: radio.id }, { song: `f-${'0'.repeat(16)}`, title: 'Idioteque', artist: 'Radiohead' }]) {
        const r = await me('/api/store/radio', post(from));
        assert.equal(r.status, 200, JSON.stringify(from)); assert.ok(r.data.tracks.length >= 10, JSON.stringify(from));
      }
      const bob = s.call.as(await s.member('Bob'));
      assert.equal((await bob(`/api/store/radio/${radio.id}`, post({}))).status, 404);
      assert.equal((await me('/api/store/radio', post({}))).status, 422);
      assert.equal((await me('/api/store/radio', post({ name: 'Nobody at all' }))).status, 404);
    }),

    it('a radio or mix that is kept is a disc on the shelf', async (s) => {
      const me = s.call.as(await s.member()), radio = (await me('/api/store/radio', post({ disc: 'kid-a' }))).data, { data } = await me('/api/shelf', post({ id: radio.id }));
      assert.equal(data.album.radio, undefined, 'it doesn’t go on any more');
      assert.deepEqual(data.album.tracks, radio.tracks);
      const mix = (await me('/api/store/mixes')).data[0];
      await me('/api/shelf', post({ id: mix.id }));
      db(s.home, (d) => d.exec('DELETE FROM mixes'));
      assert.deepEqual((await me(`/api/store/album/${mix.id}`)).data.tracks, mix.tracks, 'also when that day is long past');
      assert.deepEqual((await me('/api/home')).data.own.added.map((a) => [a.id, a.kind]), [[radio.id, 'Mix'], [mix.id, 'Mix']]);
      assert.equal((await me('/api/store/front')).status, 200);
    }),

    it('a kept mix is saved, and what is in the folder isn’t saved twice', async (s) => {
      const me = s.call.as(await s.member()), mix = (await me('/api/store/mixes')).data.at(-1), total = mix.tracks.length;
      await me('/api/shelf', post({ id: mix.id }));
      assert.deepEqual(await saved(me, mix.id), { have: total, total, failed: 0 });
      assert.deepEqual((await tree(s.home)).filter((f) => f.startsWith('Songs')), mix.tracks.map((t) => `Songs from mixes/${t.by}/${t.title}.wav`).sort());
      s.yt.down = true;
      assert.equal((await me(`/api/stream/${mix.tracks[3].yt[0]}`)).status, 200, 'it plays without YouTube');
    }, { SEEDEE_DOWNLOADS: '1' }),

    it('songs of mixes are kept as songs, once, and nobody sees whose mix they are from', async (s) => {
      const ada = await s.member(), bob = await s.member('Bob'), me = s.call.as(ada), him = s.call.as(bob), ODD = `99 Yes/No: ${'very '.repeat(12)}long (feat. Somebody Who Goes On)`;
      const [one, two, three] = [[1, 'a'], [2, 'b'], [2, 'c']].map(([user, c]) => (tracks) => made(s.home, user, c, 'Daily Mix 1', tracks));
      const home = { title: 'Home', by: 'Amber', ms: 8000, yt: ['amberhome01'] };
      const a = one([home, { title: ODD, by: 'AC/DC & Friends', ms: 8000, yt: ['oddsong0000'] }, { title: '?', by: 'Birch', ms: 8000, yt: ['birchmark01'] }]);
      await me('/api/shelf', post({ id: a })); assert.deepEqual(await saved(me, a), { have: 3, total: 3, failed: 0 });
      // another one by that name, of the same day: with another song called "Home", and one that is here already
      const b = two([{ ...home, by: 'Birch', yt: ['birchhome01'] }, { ...home, title: 'Home (Remastered)', yt: ['amberhome02'] }]);
      await him('/api/shelf', post({ id: b })); assert.deepEqual(await saved(him, b), { have: 2, total: 2, failed: 0 });
      const all = ['AC DC & Friends/' + ODD.replaceAll(/[/:]+/g, ' ').replace(/\s+/g, ' ').slice(0, 80).trim(), 'Amber/Home', 'Birch/Home', 'Birch/_'].map((f) => `Songs from mixes/${f}.wav`);
      const songs = async () => (await tree(s.home)).filter((f) => !f.startsWith('Radiohead/'));
      assert.deepEqual(await songs(), all);
      // the same song in a longer recording
      s.yt.lasting(20);
      const c = three([{ ...home, ms: 20_000, yt: ['amberlong01'] }, home]), size = async (id) => (await him(`/api/stream/${id}`)).data.length;
      await him('/api/shelf', post({ id: c })); assert.deepEqual(await saved(him, c), { have: 2, total: 2, failed: 0 });
      all.splice(2, 0, 'Songs from mixes/Amber/Home (2).wav'); assert.deepEqual(await songs(), all.sort());
      const sizes = async () => [await size('amberhome01'), await size('amberhome02'), await size('amberlong01')], [short, , long] = await sizes();
      assert.deepEqual([await sizes(), long > 2 * short], [[short, short, long], true]);

      const { data: front } = await him('/api/store/front');
      assert.deepEqual(front.own.map((d) => d.title), []);
      for (const q of ['daily', 'songs%20from', 'amber%20home']) assert.deepEqual((await him(`/api/store/search?q=${q}`)).data.discs.filter((d) => d.id.startsWith('own:')), [], q);
      for (const name of [`mixes|daily mix 1, ${day()}`, `songs from mixes|daily mix 1, ${day()}`, 'songs from mixes|amber', 'amber|', 'amber|unknown album', 'amber|songs from mixes', 'amber|amber']) {
        const id = `own:${createHash('sha256').update(name).digest('hex').slice(0, 16)}`;
        assert.deepEqual([(await him(`/api/store/album/${id}`)).status, (await him(`/api/img?u=${id}`)).status], [404, 404], name);
      }

      // off the shelf they stay, and are used again; and the folder says it all after a restart
      s.yt.silent = true;
      for (const id of [a, b, c]) await (id === a ? me : him)(`/api/shelf/${id}`, { method: 'DELETE' });
      const again = made(s.home, 1, 'd', 'Daily Mix 1', [home, { ...home, by: 'Birch', yt: ['birchhome09'] }]);
      await me('/api/shelf', post({ id: again })); assert.deepEqual(await saved(me, again), { have: 2, total: 2, failed: 0 }); assert.deepEqual(await songs(), all);
      s.process.kill(); await s.gone;
      for (const f of await fs.readdir(s.home)) if (f.startsWith('fetched.sqlite')) await fs.rm(path.join(s.home, f));
      made(s.home, 1, 'e', 'Daily Mix 2', [{ title: ODD, by: 'AC/DC', ms: 8000, yt: ['oddsong0001'] }, { title: '?', by: 'Birch', ms: 8000, yt: ['birchmark02'] }, { ...home, ms: 20_000 }, home]);
      const later = await stack({ SEEDEE_HOME: s.home, SEEDEE_DOWNLOADS: '1' });
      try {
        later.yt.silent = true;
        const my = later.call.as(ada), id = `mix:${day()}:${'e'.repeat(12)}`;
        await my('/api/shelf', post({ id })); assert.deepEqual(await saved(my, id), { have: 4, total: 4, failed: 0 });
        assert.deepEqual((await my('/api/store/front')).data.own, []);
      } finally { later.process.kill(); await later.gone; await later.close(); }
    }, { SEEDEE_DOWNLOADS: '1' }),

    it('a mix on a shelf outlives its two weeks, and has two more when it is taken off', async (s) => {
      const me = s.call.as(await s.member()), [kept, gone] = (await me('/api/store/mixes')).data.map((m) => m.id), age = (days) => db(s.home, (d) => d.prepare('UPDATE mixes SET at = at - ?').run(days * 864e5));
      const there = async (id) => (await me(`/api/store/album/${id}`)).status;
      await me('/api/shelf', post({ id: kept })); age(20); await s.tidy();
      assert.equal(await there(gone), 404);
      await me(`/api/shelf/${kept}`, { method: 'DELETE' }); age(10); await s.tidy();
      assert.equal((await me('/api/shelf', post({ id: kept }))).status, 200, 'added again, though it was taken off');
      assert.equal((await me('/api/plays', { method: 'DELETE' })).status, 200);
      await me(`/api/shelf/${kept}`, { method: 'DELETE' }); assert.equal(await there(kept), 200, 'also after the history was cleared');
      age(15); await s.tidy(); assert.equal(await there(kept), 404);
    }),

    it('songs to try out are new, and don’t come back', async (s) => {
      const me = await shopper(s, ['MPREb_amber00', 'MPREb_birch00']), first = (await me('/api/store/samples', post({}))).data, second = (await me('/api/store/samples', post({}))).data;
      assert.equal(first.length, 12);
      const both = [...first, ...second], names = both.map((x) => `${x.artist}|${x.pick.title}`);
      assert.equal(new Set(names).size, both.length);
      for (const list of [first, second]) assert.equal(neighbours(list.map((x) => x.artist)), false);
      assert.ok(first.every((x) => x.id.startsWith('MPREb_') && x.title && x.pick.id && x.ms === 200_000 && x.art.startsWith('/api/img?')));
      const known = new Set(['Amber', 'Birch'].flatMap((a) => Array.from({ length: 10 }, (_, i) => `${a}|${a} song ${i}`)));
      assert.deepEqual(names.filter((n) => known.has(n)), []);
      assert.equal((await me(`/api/store/best/${first[0].pick.id}?s=0`)).data.s, 0);
      const from = (await me(`/api/store/best/${first[0].pick.id}?s=200`)).data.s; // whatever somebody else said about its length
      assert.ok(Math.abs(from - 60) <= 4, `it begins at ${from}, where people go back to`);
      assert.equal((await me('/api/store/best/no')).status, 400);
      const bob = s.call.as(await s.member('Bob'));
      await bob('/api/shelf/kid-a', { method: 'DELETE' });
      assert.equal((await bob('/api/store/samples', post({}))).data.length, 12, 'also for somebody with nothing yet');
    }),

    it('the song in the room is found with its record', async (s) => {
      const ada = await s.member(), hear = (sound, pass = ada) => fetch(`${s.url}/api/store/listen`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', authorization: `Bearer ${pass.token}` }, body: Buffer.from(sound.buffer) }).then(async (r) => ({ status: r.status, data: await r.json() }));
      const notes = tone(4, ...Array.from({ length: 16 }, (_, i) => [300 + ((i * 377) % 3000), i / 4, i / 4 + 0.2]));
      s.yt.down = 'YouTube';
      assert.deepEqual(await hear(notes), { status: 200, data: { heard: { title: 'Idioteque', artist: 'Radiohead' }, disc: null } }, 'its name is known all the same');
      s.yt.down = false;
      const { data } = await hear(notes);
      assert.deepEqual([data.heard, data.disc.id, data.disc.pick], [{ title: 'Idioteque', artist: 'Radiohead' }, 'MPREb_kida00', { id: 'svwJTnZOaco', title: 'Idioteque' }]);
      assert.deepEqual((await hear(new Int16Array(RATE * 4))).data, { heard: null, disc: null }, 'silence is nothing');
      assert.equal((await hear(new Int16Array(RATE * 20))).status, 413);
      s.yt.down = true;
      assert.deepEqual(await hear(notes), { status: 502, data: { error: 'The service that recognises songs can’t be reached' } });
    }),
  ]);
});
