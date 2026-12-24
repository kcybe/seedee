import assert from 'node:assert/strict';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { KEY, LASTFM, SECRET, scrobblers } from './scrobblers.js';
import { stack } from './stack.js';

const MIN = 60_000, DAY = 864e5, post = (body) => ({ method: 'POST', body });
let n = 0;
// A play that began `ago` milliseconds ago; four minutes long and all of it heard, unless told otherwise.
const play = (ago, more) => ({ at: Date.now() - ago, song: `song${String(n++).padStart(7, '0')}`, title: `Song ${n}`, artist: 'Radiohead', album: 'Kid A', disc: 'kid-a', ms: 4 * MIN, heard: 4 * MIN, ...more });
const until = async (what, ms = 10_000) => { for (const end = Date.now() + ms; !(await what()); await new Promise((ok) => setTimeout(ok, 25))) assert.ok(Date.now() < end, `waited in vain: ${what}`); };

// The server with the two services behind it, and ways to look into it and to move its clock.
async function world(env) {
  const made = await scrobblers(), servers = [await stack({ FAKE_SCROBBLERS: made.url, ...env })];
  const s = () => servers.at(-1);
  const sql = (text, ...values) => { const db = new DatabaseSync(path.join(servers[0].home, 'seedee.sqlite')); try { db.exec('PRAGMA busy_timeout = 5000'); return db.prepare(text).all(...values); } finally { db.close(); } }; // waits while the server writes
  async function somebody(name) {
    const pass = await s().member(name), me = (...a) => s().call.as(pass)(...a), id = (await me('/api/home')).data.user.id;
    return {
      me, id, pass,
      hear: async (...plays) => assert.deepEqual((await me('/api/plays', post({ user: id, plays }))).data, { ok: true }),
      rows: async () => (await me('/api/scrobbling')).data,
      history: (on) => me('/api/account/preferences', { method: 'PATCH', body: { history: on } }),
      async listenbrainz(token = `token-${name.toLowerCase()}`) { const r = await me('/api/scrobbling/listenbrainz', post({ token })); assert.equal(r.status, 200, r.data.error); return r.data; },
      async lastfm(user = `${name.toLowerCase()}_fm`) {
        const { data } = await me('/api/scrobbling/lastfm', post({}));
        made.allow(new URL(data.url).searchParams.get('token'), user);
        const r = await me('/api/scrobbling/lastfm/finish', post({}));
        assert.equal(r.status, 200, r.data.error); return r.data;
      },
      // as if it had been connected for some days: what was played meanwhile can then be told late
      since: (days = 2) => sql('UPDATE scrobblers SET since = ? WHERE user_id = ?', Date.now() - days * DAY, Number(id)),
    };
  }
  return {
    made, sql, somebody, s,
    /** Lets all waiting be over, and takes a turn at sending. */
    async later() { sql('UPDATE scrobbles SET due = 0'); sql('UPDATE scrobblers SET wait_until = 0'); await s().send(); },
    async restart(other) {
      const old = s(); old.process.kill(); await old.gone;
      servers.push(await stack({ FAKE_SCROBBLERS: made.url, SEEDEE_HOME: servers[0].home, ...env, ...other }));
    },
    async close() { for (const one of [...servers].reverse()) await one.close(); made.close(); },
  };
}
const titles = (made, user) => made.plays.filter((p) => !user || p.user === user).map((p) => p.title);

test('scrobbling', { concurrency: 4 }, async (t) => {
  const it = (name, job, env) => t.test(name, { timeout: 60_000 }, async () => { const w = await world(env); try { await job(w); } finally { await w.close(); } });
  await Promise.all([
    it('ListenBrainz takes a token it knows, says whose it is and never gives it back', async ({ made, sql, somebody, s }) => {
      const ada = await somebody('Ada');
      assert.deepEqual(await ada.rows(), { listenbrainz: null }, 'off until somebody turns it on, and without a key there is no Last.fm');
      for (const [token, status, error] of [['nobody-knows', 400, 'ListenBrainz doesn’t know that token'], ['a b', 422, 'That doesn’t look like a user token'], ['x\ny: z', 422, 'That doesn’t look like a user token'], ['', 422, 'That doesn’t look like a user token']]) {
        const r = await ada.me('/api/scrobbling/listenbrainz', post({ token }));
        assert.deepEqual([r.status, r.data], [status, { error }], JSON.stringify(token));
      }
      assert.equal((await ada.me('/api/scrobbling/lastfm', post({}))).status, 404);
      assert.equal((await s().call('/api/scrobbling')).status, 401);
      const connected = { listenbrainz: { name: 'ada_lb', refused: false, waiting: 0 } };
      assert.deepEqual([await ada.listenbrainz(), await ada.rows()], [connected, connected]);
      const [row] = sql('SELECT secret FROM scrobblers');
      assert.ok(row.secret.length > 20 && !row.secret.includes('token-ada'), 'not as it is in the database');
      assert.ok(!JSON.stringify([await ada.rows(), (await ada.me('/api/home')).data]).includes('token-ada'));
      await ada.hear(play(MIN, { heard: MIN }));
      made.down = true; await ada.hear(play(0, { heard: 4 * MIN })); await until(() => made.calls.some((c) => c.what === 'submit-listens'));
      assert.doesNotMatch(s().said(), /token-ada|nobody-knows/, 'nor in the log');
    }, { LOG_LEVEL: 'debug' }),

    it('only plays both services count, made since connecting', async ({ made, somebody, s }) => {
      const ada = await somebody('Ada'), before = play(MIN);
      await ada.hear(play(DAY)); // history of yesterday stays where it is
      await ada.listenbrainz();
      await ada.hear(before);
      ada.since();
      const video = { disc: 'yt:NUnXxh5U25Y', album: 'A film', title: 'A film', artist: 'Somebody' };
      await ada.hear(
        play(20 * MIN, { title: 'half a minute exactly', ms: 30_000, heard: 30_000 }),
        play(21 * MIN, { title: 'a little longer', ms: 31_000, heard: 15_500 }),
        play(22 * MIN, { title: 'not yet half', heard: 2 * MIN - 1 }),
        play(23 * MIN, { title: 'just half', heard: 2 * MIN }),
        play(40 * MIN, { title: 'four minutes of twenty', ms: 20 * MIN, heard: 4 * MIN }),
        play(41 * MIN, { title: 'almost four of twenty', ms: 20 * MIN, heard: 4 * MIN - 1 }),
        play(50 * MIN, video),
        play(51 * MIN, { title: 'no record', album: 'no record', disc: undefined }),
        play(52 * MIN, { title: 'a file that says little', album: 'Unknown album' }),
        play(53 * MIN, { title: 'by nobody', artist: 'Unknown artist' }),
        play(54 * MIN, { title: 'on a record', album: 'OK Computer', disc: 'MPREb_okcomp', ms: 4 * MIN + 400 }),
      );
      await until(() => made.plays.length === 7); await s().send();
      assert.deepEqual(titles(made).sort(), ['A film', 'a file that says little', 'a little longer', 'four minutes of twenty', 'just half', 'no record', 'on a record']);
      const of = (title) => made.plays.find((p) => p.title === title);
      assert.deepEqual([of('A film').album, of('no record').album, of('a file that says little').album, of('just half').album], [null, null, null, 'Kid A']);
      const record = of('on a record');
      assert.deepEqual(record, { to: 'listenbrainz', user: 'ada_lb', at: record.at, artist: 'Radiohead', title: 'on a record', album: 'OK Computer', ms: 4 * MIN + 400 });
      assert.ok(Math.abs(record.at - (Date.now() / 1000 - 54 * 60)) < 30, 'when it began, in seconds');
    }),

    it('a play is sent once, and not while more of it may still come', async ({ made, sql, somebody, later, s }) => {
      const ada = await somebody('Ada'); await ada.listenbrainz();
      const on = play(0, { ms: 6 * MIN, heard: 3 * MIN }), due = () => sql('SELECT due, sent FROM scrobbles')[0];
      await ada.hear({ ...on, heard: 2 * MIN }); // not half yet
      assert.equal(sql('SELECT * FROM scrobbles').length, 0);
      await ada.hear(on); // half: it is written down
      const first = due(); // the rest of the song and a minute, unless more is heard before then
      assert.ok(Math.abs(first.due - (Date.now() + 4 * MIN)) < 5000, `${first.due - Date.now()}`);
      await ada.hear({ ...on, heard: 5 * MIN });
      assert.ok(due().due < first.due - MIN, 'the longer it goes on the sooner it is over');
      await s().send();
      assert.deepEqual([made.plays.length, due().sent], [0, 0]);
      await ada.hear({ ...on, heard: 6 * MIN - 2000 }); // as good as over
      await until(() => made.plays.length === 1);
      for (const heard of [6 * MIN - 2000, 3 * MIN, 6 * MIN]) await ada.hear({ ...on, heard }); // a device that tells it again
      await later();
      assert.deepEqual([made.plays.length, sql('SELECT sent FROM scrobbles').map((r) => r.sent), made.calls.filter((c) => c.what === 'submit-listens').length], [1, [1], 1]);
    }),

    it('a window closed in the middle: what was heard is sent once the song would be over', async ({ made, somebody, later, s }) => {
      const ada = await somebody('Ada'); await ada.listenbrainz();
      await ada.hear(play(0, { title: 'closed at sixty percent', heard: 2.4 * MIN }));
      await s().send(); assert.equal(made.plays.length, 0);
      await later(); await later();
      assert.deepEqual(titles(made), ['closed at sixty percent']);
    }),

    it('it goes by itself when the song would be over, without anybody asking', async ({ made, sql, somebody, restart }) => {
      const ada = await somebody('Ada'); await ada.listenbrainz();
      await ada.hear(play(0, { title: 'on its own', heard: 3 * MIN }));
      const due = Date.now() + 4000; // as if four seconds of it were left, with the minute after
      sql('UPDATE scrobbles SET due = ?', due);
      await restart(); // it looks up when the next one is due
      await until(() => made.plays.length === 1, 20_000);
      assert.ok(made.calls.find((c) => c.what === 'submit-listens').at >= due, 'and not before');
    }),

    it('what was played without a connection arrives late, in batches, oldest first', async ({ made, somebody }) => {
      const ada = await somebody('Ada'); await ada.listenbrainz(); ada.since();
      const all = Array.from({ length: 70 }, (_, i) => play(DAY - i * 5 * MIN, { title: `Late ${i}` }));
      await ada.hear(...all);
      await until(() => made.plays.length === 70);
      assert.deepEqual(titles(made), all.map((p) => p.title));
      const sent = made.calls.filter((c) => c.what === 'submit-listens');
      assert.deepEqual(sent.map((c) => c.plays), [50, 20]);
      assert.ok(sent[1].at - sent[0].at >= 990, 'a second apart');
    }),

    it('a service that is down or slow holds nobody up, is tried less and less often, and gets everything when it is back', async ({ made, sql, somebody, later, s }) => {
      const ada = await somebody('Ada'); await ada.listenbrainz(); ada.since();
      made.hang = true;
      const began = Date.now(); await ada.hear(play(30 * MIN, { title: 'while it hangs' }));
      assert.ok(Date.now() - began < 2000, 'the app doesn’t wait for them');
      await until(() => made.calls.some((c) => c.what === 'submit-listens'));
      made.hang = false; made.down = true;
      await until(() => sql('SELECT misses FROM scrobblers')[0].misses === 1, 25_000); // it gives up after a while
      const waits = [];
      const wait = () => { const { wait_until: at, misses } = sql('SELECT wait_until, misses FROM scrobblers')[0]; waits.push(Math.round((at - Date.now()) / MIN)); return misses; };
      wait();
      for (let i = 2; i <= 8; i++) { sql('UPDATE scrobblers SET wait_until = 0'); await s().send(); assert.equal(wait(), i); }
      assert.deepEqual(waits, [1, 2, 4, 8, 16, 32, 60, 60]);
      const calls = made.calls.length;
      await ada.hear(play(20 * MIN, { title: 'while it is down' })); await s().send();
      assert.equal(made.calls.length, calls, 'nothing is asked before its time');
      assert.deepEqual((await ada.rows()).listenbrainz, { name: 'ada_lb', refused: false, waiting: 2 });
      made.down = false; await later();
      assert.deepEqual([titles(made), (await ada.rows()).listenbrainz.waiting, sql('SELECT misses, wait_until FROM scrobblers').map((r) => ({ ...r }))], [['while it hangs', 'while it is down'], 0, [{ misses: 0, wait_until: 0 }]]);
    }),

    it('what waits survives a restart', async ({ made, sql, somebody, later, restart }) => {
      const ada = await somebody('Ada'); await ada.listenbrainz(); ada.since();
      made.down = true;
      await ada.hear(play(30 * MIN, { title: 'first' }), play(20 * MIN, { title: 'second' }));
      await until(() => sql('SELECT misses FROM scrobblers')[0].misses === 1);
      await ada.hear(play(0, { title: 'still playing', heard: 3 * MIN }));
      made.down = false;
      sql('UPDATE scrobblers SET wait_until = 0');
      await restart(); // and by itself, with nobody asking
      await until(() => made.plays.length === 2);
      await later();
      assert.deepEqual(titles(made), ['first', 'second', 'still playing']);
      await restart(); await later();
      assert.equal(made.plays.length, 3, 'and not again');
    }),

    it('a token that is refused stops the sending and says so, until there is a new one', async ({ made, somebody, later, sql }) => {
      const ada = await somebody('Ada'); await ada.listenbrainz(); ada.since();
      delete made.users['token-ada'];
      await ada.hear(play(30 * MIN, { title: 'refused' }));
      await until(async () => (await ada.rows()).listenbrainz.refused);
      const calls = made.calls.length;
      await ada.hear(play(20 * MIN, { title: 'after that' })); await later(); await later();
      assert.deepEqual([made.calls.length, (await ada.rows()).listenbrainz], [calls, { name: 'ada_lb', refused: true, waiting: 2 }]);
      made.users['token-new'] = 'ada_lb';
      await ada.listenbrainz('token-new'); // the same account again
      await until(() => made.plays.length === 2);
      assert.deepEqual([titles(made), (await ada.rows()).listenbrainz], [['refused', 'after that'], { name: 'ada_lb', refused: false, waiting: 0 }]);
      // somebody else’s account gets nothing that waited for the first
      delete made.users['token-new'];
      await ada.hear(play(10 * MIN, { title: 'for the first' })); await until(async () => (await ada.rows()).listenbrainz.refused);
      await ada.listenbrainz('token-bea'); await later();
      assert.deepEqual([(await ada.rows()).listenbrainz.name, made.plays.length, sql('SELECT * FROM scrobbles').length], ['bea_lb', 2, 0]);
    }),

    it('when they say slow down, nobody is sent until the time they give', async ({ made, somebody, later, sql }) => {
      const [ada, bea] = [await somebody('Ada'), await somebody('Bea')];
      await ada.listenbrainz(); await bea.listenbrainz(); ada.since(); bea.since();
      made.limit = 3;
      await ada.hear(play(30 * MIN));
      await until(() => made.calls.some((c) => c.what === 'submit-listens'));
      const calls = made.calls.length, at = Date.now();
      made.limit = 0;
      await bea.hear(play(30 * MIN)); await later();
      assert.equal(made.calls.length, calls, 'not for somebody else either');
      sql('UPDATE scrobblers SET wait_until = 0');
      await until(() => made.plays.length === 2, 15_000);
      assert.ok(Date.now() - at > 2000);
    }),

    it('one play they won’t take doesn’t keep the others back', async ({ made, somebody, later }) => {
      const ada = await somebody('Ada'); await ada.listenbrainz(); ada.since();
      made.poison = 'poison';
      await ada.hear(play(30 * MIN, { title: 'one' }), play(25 * MIN, { title: 'poison' }), play(20 * MIN, { title: 'two' }));
      await until(() => made.plays.length === 2, 15_000); await later();
      assert.deepEqual([titles(made), made.calls.filter((c) => c.what === 'submit-listens').map((c) => c.plays)], [['one', 'two'], [3, 1, 1, 1]]);
    }),

    it('with the history off nothing is sent, and clearing it takes what waits', async ({ made, sql, somebody, later }) => {
      const ada = await somebody('Ada'); await ada.listenbrainz(); ada.since();
      made.down = true;
      await ada.hear(play(30 * MIN, { title: 'from before' })); await until(() => sql('SELECT misses FROM scrobblers')[0].misses === 1);
      await ada.history(false); made.down = false;
      const calls = made.calls.length;
      await ada.hear(play(20 * MIN, { title: 'unremembered' })); await later();
      assert.deepEqual([made.calls.length, sql('SELECT title FROM scrobbles').map((r) => r.title)], [calls, ['from before']], 'not even what waited');
      await ada.history(true); await later();
      assert.deepEqual(titles(made), ['from before']);
      made.down = true; ada.since();
      await ada.hear(play(0, { title: 'cleared', heard: 3 * MIN }));
      assert.equal(sql('SELECT * FROM scrobbles WHERE sent = 0').length, 1);
      assert.equal((await ada.me('/api/plays', { method: 'DELETE' })).status, 200);
      made.down = false; await later();
      assert.deepEqual([sql('SELECT * FROM scrobbles'), titles(made)], [[], ['from before']]);
    }),

    it('two accounts each have their own, and leaving takes it away', async ({ made, sql, somebody, later }) => {
      const [ada, bea] = [await somebody('Ada'), await somebody('Bea')];
      await ada.listenbrainz(); await bea.listenbrainz(); ada.since(); bea.since();
      await ada.hear(play(30 * MIN, { title: 'Ada’s' })); await bea.hear(play(30 * MIN, { title: 'Bea’s' }));
      await until(() => made.plays.length === 2);
      assert.deepEqual([titles(made, 'ada_lb'), titles(made, 'bea_lb')], [['Ada’s'], ['Bea’s']]);
      made.down = true;
      await ada.hear(play(20 * MIN)); await bea.hear(play(20 * MIN, { title: 'Bea’s second' }));
      await until(() => sql('SELECT * FROM scrobblers WHERE misses > 0').length === 2);
      assert.deepEqual((await ada.me('/api/scrobbling/listenbrainz', { method: 'DELETE' })).data, { listenbrainz: null });
      assert.deepEqual([sql('SELECT user_id FROM scrobblers'), sql('SELECT DISTINCT user_id FROM scrobbles')].map((r) => r.map((x) => x.user_id)), [[Number(bea.id)], [Number(bea.id)]]);
      made.down = false; await later();
      assert.deepEqual(titles(made), ['Ada’s', 'Bea’s', 'Bea’s second']);
      await ada.listenbrainz(); // once more: what was played before stays behind
      await ada.hear(play(20 * MIN)); await later(); assert.equal(made.plays.length, 3);
      assert.equal((await bea.me('/api/account/delete', post({ password: 'correct horse' }))).status, 200);
      assert.deepEqual([sql('SELECT user_id FROM scrobblers').map((r) => r.user_id), sql('SELECT * FROM scrobbles')], [[Number(ada.id)], []]);
      assert.equal((await ada.me('/api/scrobbling/spotify', { method: 'DELETE' })).status, 404);
    }),

    it('Last.fm is connected by saying yes there, and every batch is signed', async ({ made, sql, somebody, s }) => {
      const ada = await somebody('Ada');
      assert.deepEqual(await ada.rows(), { listenbrainz: null, lastfm: null });
      assert.equal((await ada.me('/api/scrobbling/lastfm/finish', post({}))).status, 410, 'nothing was begun');
      const { data } = await ada.me('/api/scrobbling/lastfm', post({})), url = new URL(data.url);
      assert.deepEqual([url.origin + url.pathname, url.searchParams.get('api_key'), url.searchParams.get('token').length], ['https://www.last.fm/api/auth/', KEY, 32]);
      const early = await ada.me('/api/scrobbling/lastfm/finish', post({}));
      assert.deepEqual([early.status, early.data], [409, { error: 'Allow Seedee at Last.fm first, then press this again' }]);
      made.allow(url.searchParams.get('token'), 'ada_fm');
      const done = await ada.me('/api/scrobbling/lastfm/finish', post({}));
      assert.deepEqual(done.data, { listenbrainz: null, lastfm: { name: 'ada_fm', refused: false, waiting: 0 } });
      const [session] = Object.keys(made.sessions), [row] = sql('SELECT secret FROM scrobblers');
      assert.ok(!row.secret.includes(session) && !JSON.stringify(done.data).includes(session));
      ada.since();
      // eleven and more, so that artist[10] has to come before artist[1] in the signature
      const all = Array.from({ length: 53 }, (_, i) => play(DAY - i * 5 * MIN, { title: `Björk & “the” ${i}`, artist: 'Sigur Rós', ...(i % 2 ? {} : { disc: undefined, album: `Björk & “the” ${i}` }) }));
      await ada.hear(...all);
      await until(() => made.plays.length === 53);
      assert.deepEqual([made.calls.filter((c) => c.what === 'track.scrobble').map((c) => c.plays), titles(made)], [[50, 3], all.map((p) => p.title)]);
      assert.deepEqual(made.plays.slice(0, 2).map((p) => [p.to, p.user, p.artist, p.album, p.ms, Math.abs(p.at - Math.floor(all[p === made.plays[0] ? 0 : 1].at / 1000))]), [['lastfm', 'ada_fm', 'Sigur Rós', null, 4 * MIN, 0], ['lastfm', 'ada_fm', 'Sigur Rós', 'Kid A', 4 * MIN, 0]]);
      assert.ok(![session, SECRET, 'token='].some((x) => s().said().includes(x)));
    }, { ...LASTFM, LOG_LEVEL: 'debug' }),

    it('Last.fm’s errors: some wait, one asks for a new yes, one drops the play', async ({ made, sql, somebody, later }) => {
      const ada = await somebody('Ada'); await ada.lastfm(); ada.since();
      const misses = () => sql('SELECT misses FROM scrobblers')[0].misses;
      for (const error of [11, 16, 8, 10, 26]) {
        made.error = error;
        if (error === 11) { await ada.hear(play(30 * MIN, { title: 'patient' })); await until(() => misses() === 1); } else await later();
        assert.equal(sql('SELECT sent FROM scrobbles')[0].sent, 0, `error ${error}: it waits`);
      }
      assert.equal(misses(), 5);
      made.error = 0; await later();
      assert.deepEqual([titles(made), misses()], [['patient'], 0]);
      made.poison = 'poison';
      await ada.hear(play(20 * MIN, { title: 'poison' }), play(15 * MIN, { title: 'fine' }));
      await until(() => made.plays.length === 2, 15_000); await later();
      assert.deepEqual([titles(made), sql('SELECT * FROM scrobbles WHERE sent = 0')], [['patient', 'fine'], []]);
      made.sessions = {}; // taken back at last.fm
      await ada.hear(play(10 * MIN, { title: 'taken back' }));
      await until(async () => (await ada.rows()).lastfm.refused);
      const calls = made.calls.length; await later(); assert.equal(made.calls.length, calls);
      await ada.lastfm(); await until(() => made.plays.length === 3);
      assert.deepEqual(titles(made), ['patient', 'fine', 'taken back']);
    }, LASTFM),

    it('both at once, and a key that is gone leaves the other alone', async ({ made, sql, somebody, later, restart }) => {
      const ada = await somebody('Ada'); await ada.listenbrainz(); await ada.lastfm(); ada.since();
      await ada.hear(play(30 * MIN, { title: 'twice' }));
      await until(() => made.plays.length === 2);
      assert.deepEqual(made.plays.map((p) => p.to).sort(), ['lastfm', 'listenbrainz']);
      await later(); assert.equal(made.plays.length, 2);
      await restart({ SEEDEE_LASTFM_KEY: '', SEEDEE_LASTFM_SECRET: '' });
      assert.deepEqual(Object.keys(await ada.rows()), ['listenbrainz']);
      await ada.hear(play(20 * MIN, { title: 'once' }));
      await until(() => made.plays.length === 3); await later();
      assert.deepEqual([made.plays.at(-1).to, sql('SELECT service FROM scrobbles WHERE sent = 0').map((r) => r.service)], ['listenbrainz', ['lastfm']]);
      await restart(); await later(); // the key is back, and what waited for it goes
      assert.deepEqual([made.plays.at(-1).to, made.plays.at(-1).title, (await ada.rows()).lastfm.name], ['lastfm', 'once', 'ada_fm']);
    }, LASTFM),

    it('trouble on our side stays ours: the app is told its plays are kept', async ({ sql, somebody }) => {
      const ada = await somebody('Ada'); await ada.listenbrainz(); ada.since();
      sql('DROP TABLE scrobbles');
      await ada.hear(play(30 * MIN));
      assert.equal((await ada.me('/api/replay?by=all')).data.plays, 1);
    }),
  ]);
});
