import './empty_home.js';
import assert from 'node:assert/strict';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { DateTime } from 'luxon';
import { stack } from './stack.js';
import { RADIOHEAD } from './youtube.js';

const HOUR = 36e5, MIN = 60_000, post = (body) => ({ method: 'POST', body }), sum = (list) => list.reduce((a, b) => a + b, 0);
const play = (at, more) => ({ at: typeof at === 'string' ? Date.parse(at) : at, song: 'NUnXxh5U25Y', title: 'Everything in Its Right Place', artist: 'Radiohead', artistId: RADIOHEAD, album: 'Kid A', disc: 'kid-a', ms: 4 * MIN, heard: 4 * MIN, ...more });
const other = (at, more) => play(at, { song: 'airbag00000', title: 'Airbag', album: 'OK Computer', disc: 'MPREb_okcomp', ...more });

test('what somebody listened to', { timeout: 60_000 }, async (t) => {
  const s = await stack();
  t.after(() => s.close());
  const somebody = async (name) => {
    const me = s.call.as(await s.member(name)), user = (await me('/api/home')).data.user.id, get = async (path, q) => { const r = await me(`${path}?${new URLSearchParams({ zone: 'Europe/Berlin', ...q })}`); assert.equal(r.status, 200); return r.data; };
    return { me, user, send: (plays, as = user) => me('/api/plays', post({ user: as, plays })), hear: async (...plays) => assert.deepEqual((await me('/api/plays', post({ user, plays }))).data, { ok: true }), replay: (by, on, more) => get('/api/replay', { by, ...(on && { on }), ...more }), rewind: (year, more) => get(`/api/rewind/${year}`, more) };
  };
  const it = (name, job) => ({ name, job }), jobs = [
    it('only what can have been is kept', async (a) => {
      const now = Date.now();
      await a.hear(play('2025-03-10T12:00Z'), play('2025-03-10T13:00Z', { heard: 9 * MIN }), null, 'x', {}, play(now + HOUR), play('1999-01-01'), play('2025-03-11', { heard: 0 }), play('2025-03-11', { heard: -5 }), play('2025-03-11', { heard: '4' }), play('2025-03-11', { title: ' ' }), play('2025-03-11', { artist: 7 }), play('2025-03-11', { song: '../../etc' }), play('2025-03-11', { ms: 2 * 864e5, heard: MIN }));
      const r = await a.replay('all');
      assert.deepEqual([r.plays, r.ms], [2, 8 * MIN], 'no more is heard of a song than there is');
      await a.hear(play('2025-06-12', { disc: 'nonsense', artistId: 'x', art: 'javascript:alert(1)', title: 'x'.repeat(5000) }));
      const [artist] = (await a.replay('week', '2025-06-12')).artists;
      assert.deepEqual(artist, { name: 'Radiohead', ms: 4 * MIN, plays: 1 });
    }),
    it('too many at once, nonsense and strangers are refused', async (a, b) => {
      assert.equal((await a.send(Array.from({ length: 101 }, (_, i) => play(1.7e12 + i)))).status, 422);
      assert.equal((await a.send('x')).status, 422);
      assert.equal((await a.send([play('2025-03-10')], b.user)).status, 409, 'kept on this device for somebody else');
      assert.equal((await a.send([play('2025-03-10')], undefined)).status, 200);
      for (const [path, how] of [['/api/plays', post({ user: a.user, plays: [] })], ['/api/plays', { method: 'DELETE' }], ['/api/replay'], ['/api/rewind/2025']]) assert.equal((await s.call(path, how)).status, 401);
      assert.equal((await b.replay('all')).plays, 0);
    }),
    it('a play is kept once however often it is told, with the most that was heard', async (a) => {
      await a.hear(play('2025-03-10', { heard: MIN }));
      await a.hear(play('2025-03-10', { heard: 3 * MIN }), play('2025-03-10', { heard: 2 * MIN }));
      await Promise.all(Array.from({ length: 6 }, () => a.hear(play('2025-03-10', { heard: 2 * MIN }), play('2025-03-11'))));
      const r = await a.replay('all');
      assert.deepEqual([r.plays, r.ms], [2, 7 * MIN]);
    }),
    it('two devices at once are both heard', async (a) => {
      await Promise.all([a.hear(play('2025-03-10T10:00:00Z'), play('2025-03-10T10:04:00Z')), a.hear(other('2025-03-10T10:00:00Z'), other('2025-03-10T10:04:01Z'))]);
      assert.deepEqual((await a.replay('month', '2025-03-10')).discs.map((d) => [d.title, d.plays]).sort(), [['Kid A', 2], ['OK Computer', 2]]);
    }),
    it('a play is in the day, week, month and year in which it began', async (a) => {
      await a.hear(play('2025-02-28T23:59:59.999+01:00', { heard: MIN }), play('2025-03-01T00:00:00+01:00', { heard: 2 * MIN }), play('2025-03-31T23:59:59.999+02:00', { heard: 3 * MIN }), play('2025-04-01T00:00:00+02:00', { heard: 4 * MIN }), play('2024-12-31T23:59:59.999+01:00', { heard: 1000 }));
      const march = await a.replay('month', '2025-03-15');
      assert.deepEqual([march.from, march.to, march.ms, march.before, march.parts.length, march.now], ['2025-03-01', '2025-03-31', 5 * MIN, MIN, 31, false]);
      assert.deepEqual([march.parts[0], march.parts[30]], [{ from: '2025-03-01', ms: 2 * MIN }, { from: '2025-03-31', ms: 3 * MIN }]);
      assert.deepEqual([march.earlier, march.later], ['2025-02-28', '2025-04-01']);
      const year = await a.replay('year', '2025-06-01');
      assert.deepEqual([year.ms, year.before, year.parts.map((p) => p.ms / MIN)], [10 * MIN, 1000, [0, 1, 5, 4, 0, 0, 0, 0, 0, 0, 0, 0]]);
      assert.deepEqual((({ from, to, ms }) => [from, to, ms])(await a.replay('week', '2025-04-01')), ['2025-03-31', '2025-04-06', 7 * MIN]);
      assert.deepEqual((({ from, to, ms }) => [from, to, ms])(await a.replay('week', '2025-04-01', { monday: 7 })), ['2025-03-30', '2025-04-05', 7 * MIN], 'where weeks begin on Sunday');
      assert.equal((await a.replay('month', '2025-02-01')).earlier, '2024-12-31', 'over a month with nothing in it');
    }),
    it('what was looked at before is right again after every play', async (a) => {
      const seen = async () => { const r = await a.replay('month', '2025-03-10'); return [r.plays, r.ms / MIN, r.songs.map((x) => x.pick.title), r.discs.map((d) => d.title)]; };
      await a.hear(play('2025-03-10', { heard: MIN }));
      assert.deepEqual([await seen(), await seen()], Array(2).fill([1, 1, ['Everything in Its Right Place'], ['Kid A']]));
      await a.hear(play('2025-03-10', { heard: 3 * MIN }));
      assert.deepEqual(await seen(), [1, 3, ['Everything in Its Right Place'], ['Kid A']], 'more of it was heard');
      await a.hear(other('2025-03-11', { heard: 3 * MIN }), other('2025-03-12', { title: 'Lucky', song: 'lucky000000', heard: 3 * MIN }));
      assert.deepEqual(await seen(), [3, 9, ['Lucky', 'Everything in Its Right Place', 'Airbag'], ['OK Computer', 'Kid A']]);
      await a.me('/api/plays', { method: 'DELETE' });
      assert.deepEqual(await seen(), [0, 0, [], []]);
    }),
    it('the days are those of where they listen', async (a) => {
      await a.hear(play('2025-06-30T22:30Z'));
      const month = async (zone) => (await a.replay('month', '2025-06-15', { zone })).plays;
      assert.deepEqual([await month('Europe/Berlin'), await month('America/New_York'), await month('UTC'), await month('Pacific/Kiritimati')], [0, 1, 1, 0]);
      assert.equal(await month('Middle/Earth'), 1, 'an unknown place has the time of Greenwich');
    }),
    it('when the clocks change a day is an hour shorter or longer', async (a) => {
      const at = async (day, zone) => (await a.replay('month', day, { zone })).parts.filter((p) => p.ms).map((p) => p.from);
      await a.hear(play('2025-03-29T23:00Z'), play('2025-03-30T21:59Z'), play('2025-03-30T22:00Z'), play('2025-10-25T22:00Z'), play('2025-10-26T22:59Z'), play('2025-10-26T23:00Z'));
      assert.deepEqual(await at('2025-03-01', 'Europe/Berlin'), ['2025-03-30', '2025-03-31']);
      assert.deepEqual(await at('2025-10-01', 'Europe/Berlin'), ['2025-10-26', '2025-10-27']);
      const spring = await a.replay('week', '2025-03-30');
      assert.deepEqual([spring.parts.length, spring.parts[6]], [7, { from: '2025-03-30', ms: 8 * MIN }]);
      // in Beirut they change at midnight, so that day begins at one
      const beirut = await a.replay('month', '2025-03-01', { zone: 'Asia/Beirut' });
      assert.deepEqual([beirut.parts.length, beirut.parts.at(-2), beirut.parts.at(-1), sum(beirut.parts.map((p) => p.ms))], [31, { from: '2025-03-30', ms: 4 * MIN }, { from: '2025-03-31', ms: 8 * MIN }, beirut.ms]);
    }),
    it('one that isn’t over yet is compared with as much of the one before', async (a) => {
      const then = DateTime.now().setZone('Europe/Berlin').minus({ year: 1 });
      await a.hear(play(+then.minus({ minutes: 5 }), { heard: MIN }), play(+then.plus({ minutes: 5 }), { heard: 2 * MIN }), play(Date.now() - 1000, { heard: 1000 }));
      const r = await a.replay('year');
      assert.deepEqual([r.now, r.before, r.later], [true, MIN, null]);
    }),
    it('favourites are one, however they are written', async (a) => {
      await a.hear(play('2025-03-10T10:00Z', { artist: 'Radiohead & Björk' }), play('2025-03-10T11:00Z'), play('2025-03-10T12:00Z', { artist: 'radiohead', artistId: undefined }), other('2025-03-10T13:00Z', { heard: MIN }), play('2025-03-10T14:00Z', { title: 'everything in its right place', song: 'anotherone0', disc: 'MPREb_deluxe', album: 'Kid A (Deluxe)' }));
      const r = await a.replay('month', '2025-03-10');
      assert.deepEqual(r.artists.map((x) => [x.name.toLowerCase(), x.id, x.plays]), [['radiohead', RADIOHEAD, 5]]);
      assert.deepEqual(r.discs.map((d) => [d.title, d.slug ?? d.id, d.plays]), [['Kid A', 'kid-a', 3], ['Kid A (Deluxe)', 'MPREb_deluxe', 1], ['OK Computer', 'MPREb_okcomp', 1]]);
      assert.deepEqual([r.songs[0].plays, r.songs.reduce((n, x) => n + x.plays, 0)], [2, 5]);
      assert.equal(r.few, 0);
    }),
    it('clearing forgets one account, and what its devices still tell from before', async (a, b) => {
      const old = [play('2025-03-10'), play(Date.now() - 10 * MIN)];
      await a.hear(...old); await b.hear(...old);
      assert.equal((await a.me('/api/plays', { method: 'DELETE' })).status, 200);
      await a.hear(...old);
      assert.deepEqual([(await a.replay('all')).plays, (await b.replay('all')).plays], [0, 2]);
      await a.hear(play(Date.now(), { heard: MIN }));
      assert.equal((await a.replay('all')).plays, 1, 'and begins again');
    }),
    it('with the history off nothing is kept, and it goes on from when it is on again', async (a) => {
      const history = (on) => a.me('/api/account/preferences', { method: 'PATCH', body: { history: on } });
      await a.hear(play('2025-03-10')); await history(false); await a.hear(play('2025-03-11'));
      const during = play(Date.now() - 1000, { heard: 1000 });
      assert.equal((await a.replay('all')).plays, 1, 'what was there stays');
      await history(true); await a.hear(during);
      assert.equal((await a.replay('all')).plays, 1, 'what was played meanwhile stays out of it');
      await history(true); await a.hear(play(Date.now(), { heard: MIN }));
      assert.equal((await a.replay('all')).plays, 2);
    }),
    it('the shelf knows how long each disc was heard, by this person, also under another id', async (a, b) => {
      const played = async (who) => (await who.me('/api/home')).data.own.played, mine = { disc: 'own:0123456789abcdef', song: 'f-0123456789abcdef' };
      assert.deepEqual(await played(a), {});
      await a.me('/api/shelf', post({ id: 'MPREb_okcomp' }));
      await a.hear(play('2023-03-10'), play('2025-03-10', { heard: MIN }), other('2025-03-11'), other('2025-03-12', { ...mine, album: 'OK COMPUTER', heard: 2 * MIN }), play('2025-03-13', { disc: 'MPREb_kida00', heard: MIN }), play('2025-03-14', { disc: undefined }), play('2025-03-15', { disc: 'MPREb_other0', album: 'Amnesiac' }), play('2025-03-16', { ...mine, disc: 'own:fedcba9876543210', artist: 'Somebody else' }));
      await b.hear(other('2025-03-10'));
      assert.deepEqual([await played(a), await played(b)], [{ 'kid-a': 6 * MIN, MPREb_okcomp: 6 * MIN }, {}], 'nobody hears of the others');
      await a.me('/api/account/preferences', { method: 'PATCH', body: { history: false } }); assert.equal((await played(a))['kid-a'], 6 * MIN, 'what is there still counts');
      await a.me('/api/plays', { method: 'DELETE' }); assert.deepEqual(await played(a), {}, 'and once it is cleared nothing does');
    }),
    it('Rewind tells the story of a year', async (a) => {
      const two = { ms: 2 * HOUR, heard: 2 * HOUR }, fresh = { artist: 'Newcomer', artistId: undefined, title: 'Hello', album: 'First', disc: undefined, song: 'newcomer000', ms: HOUR, heard: HOUR };
      assert.deepEqual((({ enough, ms, year }) => ({ enough, ms, year }))(await a.rewind(2025)), { enough: false, ms: 0, year: 2025 });
      await a.hear(...[1, 2, 3].map((d) => play(`2024-05-0${d}T12:00Z`, two)), other('2025-01-02T12:00Z'), ...[8, 11, 14].map((h) => play(`2025-03-14T${String(h).padStart(2, '0')}:00Z`, two)), play('2025-07-01T12:00Z', fresh), play('2025-07-02T12:00Z', fresh), other('2025-12-31T23:30Z', two));
      const r = await a.rewind(2025);
      assert.deepEqual([r.enough, r.over, r.ms, r.before, r.plays], [true, true, 8 * HOUR + 4 * MIN, 6 * HOUR, 6]);
      assert.deepEqual([r.first.on, r.first.song.pick.title, r.month.title, r.months.indexOf(Math.max(...r.months))], ['2025-01-02', 'Airbag', 'Kid A', 2]);
      assert.deepEqual([r.day.on, r.day.ms, r.day.discs.map((d) => d.title)], ['2025-03-14', 6 * HOUR, ['Kid A']]);
      assert.deepEqual([r.artists.map((x) => x.name), r.artistCount, r.fresh.name, r.fresh.since, r.fresh.plays], [['Radiohead', 'Newcomer'], 2, 'Newcomer', '2025-07-01', 2]);
      assert.deepEqual([r.discs.map((d) => d.title), r.songCount], [['Kid A', 'OK Computer'], 3]);
      for (const d of [...r.discs, ...r.songs, r.first.song, r.month]) assert.match(d.room, /^#[0-9a-f]{6}$/);
      assert.equal((await a.rewind(2025, { zone: 'America/New_York' })).ms, 10 * HOUR + 4 * MIN, 'there it was still New Year’s Eve');
      assert.equal((await a.rewind(2024)).fresh, null, 'nobody is new when we know nothing from before');
      const { rewind } = await a.replay('year', '2025-06-01');
      assert.deepEqual([rewind.year, rewind.discs.map((d) => d.title)], [2025, ['Kid A', 'OK Computer']]);
      for (const year of ['25', '1999', '20255', 'x']) assert.equal((await a.me(`/api/rewind/${year}`)).status, 404);
    }),
  ];
  // one after the other, because the first account lets the others in
  const people = []; for (const { name } of jobs) people.push([await somebody('Ada'), /strangers|clearing|the shelf knows/.test(name) ? await somebody('Bea') : undefined]);
  await Promise.all(jobs.map(({ name, job }, i) => t.test(name, () => job(...people[i]))));
});

test('years of plays don’t keep the app from opening', { timeout: 60_000 }, async (t) => {
  const s = await stack(); t.after(() => s.close());
  const me = s.call.as(await s.member('Ada')), { user, own } = (await me('/api/home')).data, db = new DatabaseSync(path.join(s.home, 'seedee.sqlite'));
  assert.deepEqual(own.played, {});
  db.exec('BEGIN'); const one = db.prepare('INSERT INTO plays (user_id, at, song, title, artist, album, disc, ms, heard) VALUES (?, ?, ?, ?, ?, ?, ?, 240000, 200000)');
  for (let i = 0; i < 100_000; i++) { const n = i % 1500; one.run(user.id, 1.5e12 + i * 3e5, `song${i % 9000}`, `Song ${i % 9000}`, `Artist ${n % 400}`, n ? `Album ${n}` : 'Kid A', n ? `MPREb_${String(n).padStart(8, '0')}` : 'kid-a'); }
  db.exec('COMMIT');
  const plan = db.prepare("EXPLAIN QUERY PLAN select max(id), sum(heard) from plays where user_id = 1 and disc is not null group by disc").all().map((r) => r.detail).join(); db.close();
  assert.match(plan, /COVERING INDEX/);
  const took = []; for (let i = 0; i < 5; i++) { const at = performance.now(), { data } = await me('/api/home'); took.push(performance.now() - at); assert.deepEqual(data.own.played, { 'kid-a': 67 * 200_000 }); }
  t.diagnostic(`100,000 plays: ${took.map((ms) => ms.toFixed(0)).join(', ')} ms`); assert.ok(Math.min(...took) < 500, `${took}`);
});
