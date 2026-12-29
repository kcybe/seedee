// A disc that was taken off the shelf can be put back as it was, by whoever took it off, and once.
import './empty_home.js';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { stack } from './stack.js';

const OK = 'MPREb_okcomp', DAMN = 'MPREb_damnce', MIN = 60_000, DAY = 864e5;
const post = (body) => ({ method: 'POST', body }), del = { method: 'DELETE' };
// a mix of the day, as the store makes them; `days` ago
const mixOf = (user, days = 0) => { const day = new Date(Date.now() - days * DAY).toISOString().slice(0, 10), id = `mix:${day}:${'a'.repeat(12)}`; return { id, row: [id, user, day, JSON.stringify({ id, title: 'Daily Mix 1', artist: 'Radiohead', kind: 'Mix', link: '', art: null, room: '#e2573f', tracks: [{ title: 'Airbag', ms: 4 * MIN, yt: ['airbag00000'], by: 'Radiohead', on: { id: OK, title: 'OK Computer', art: null } }] }), Date.now() - days * DAY] }; };
const makeMix = (d, { row }) => d.prepare('insert into mixes values (?, ?, ?, 1, ?, ?)').run(...row);
const at = (id) => `/api/shelf/${encodeURIComponent(id)}`;

test('putting a disc back', { concurrency: 4 }, async (t) => {
  const it = (name, job, env) => t.test(name, { timeout: 40_000 }, async () => {
    const s = await stack(env), write = (job) => { const d = new DatabaseSync(path.join(s.home, 'seedee.sqlite')); d.exec('pragma busy_timeout = 5000'); try { return job(d); } finally { d.close(); } };
    const reader = async (name) => {
      const who = await s.member(name), me = s.call.as(who), own = async () => (await me('/api/home')).data.own;
      return { ...who, me, own, off: async (id) => (await me(at(id), del)).data.gone, back: (id, gone) => me(`${at(id)}/back`, post({ gone })), love: (id) => me(at(id), { method: 'PATCH', body: { favourite: true } }), when: async (id) => (await own()).added.find((a) => a.id === id)?.at, user: (await me('/api/home')).data.user.id };
    };
    try { await job({ ...s, reader, write }); } finally { await s.close(); }
  });
  await Promise.all([
    it('it has its heart and its day again, and its place among the others', async ({ reader, write }) => {
      const ada = await reader('Ada'); await ada.me('/api/shelf', post({ id: OK })); await ada.me('/api/shelf', post({ id: DAMN })); await ada.love(OK); await ada.love('kid-a');
      write((d) => { d.prepare('update collection set at = 1000, favorite_at = 2000 where disc = ?').run(OK); d.prepare('update collection set at = 500, favorite_at = 700 where disc = ?').run('kid-a'); });
      const before = await ada.own(); assert.deepEqual(before.added.map((a) => a.id), [OK, DAMN]);
      const gone = [await ada.off(OK), await ada.off('kid-a')], none = await ada.own();
      assert.deepEqual([none.starters, none.added.map((a) => a.id), none.favourites], [[], [DAMN], []], 'it is off at once');
      assert.ok(gone.every((n) => Math.abs(Date.now() - n) < 10_000), 'and it says when that was');
      assert.deepEqual([(await ada.back(OK, gone[0])).data, (await ada.back('kid-a', gone[1])).data], [{ at: 1000, favourite: true }, { at: 500, favourite: true }]);
      const now = await ada.own(); assert.deepEqual({ ...now, favourites: now.favourites.sort() }, { ...before, favourites: before.favourites.sort() });
      assert.deepEqual(write((d) => d.prepare('select at, favorite_at from collection order by at limit 2').all().map((r) => ({ ...r }))), [{ at: 500, favorite_at: 700 }, { at: 1000, favorite_at: 2000 }]);
      assert.equal(write((d) => d.prepare('select count(*) n from taken_off').get().n), 0, 'nothing is left of it');
    }),
    it('what is asked says nothing of what it had, and only the last time counts', async ({ reader, write }) => {
      const ada = await reader('Ada'); await ada.me('/api/shelf', post({ id: OK })); const was = await ada.when(OK), gone = await ada.off(OK);
      for (const body of [undefined, {}, { gone: 'x' }, { gone: String(gone) }, { gone: null }, { gone: [gone] }]) assert.equal((await ada.me(`${at(OK)}/back`, post(body ?? {}))).status, 422);
      for (const [id, n] of [[OK, gone + 1], [OK, 0], [OK, -1], [DAMN, gone], ['../x', gone], ['MPREb_nothing', gone]]) { const r = await ada.back(id, n); assert.deepEqual([r.status, r.data.error], [404, 'That disc can’t be put back any more'], `${id} ${n}`); }
      assert.equal(await ada.when(OK), undefined);
      const r = await ada.me(`${at(OK)}/back`, post({ gone, at: 5, favorite_at: 6, user_id: 99, album: { title: 'Mine' } })); assert.deepEqual(r.data, { at: was, favourite: false });
      const again = await ada.off(OK); assert.notEqual(again, gone); assert.equal((await ada.back(OK, gone)).status, 404, 'an older time brings nothing back');
      assert.equal((await ada.back(OK, again)).status, 200);
      assert.equal(write((d) => d.prepare('select count(*) n from collection where disc = ?').get(OK).n), 1);
    }),
    it('nobody puts anything on somebody else’s shelf, or gets what theirs had', async ({ call, reader }) => {
      const ada = await reader('Ada'), bob = await reader('Bob'); for (const who of [ada, bob]) await who.me('/api/shelf', post({ id: OK })); await ada.love(OK);
      const gone = await ada.off(OK);
      assert.deepEqual((await bob.back(OK, gone)).data, { at: await bob.when(OK), favourite: false }, 'he has his own there, and that is what he hears of');
      const his = await bob.off(OK);
      assert.equal((await bob.back(OK, gone === his ? -1 : gone)).status, 404);
      assert.equal((await call(`${at(OK)}/back`, post({ gone }))).status, 401);
      assert.deepEqual([await ada.when(OK), await bob.when(OK)], [undefined, undefined]);
      await ada.back(OK, gone); assert.deepEqual([(await ada.own()).favourites, await bob.when(OK)], [[OK], undefined]);
    }),
    it('asked twice it is there once, and an answer that got lost can be asked for again', async ({ reader }) => {
      const ada = await reader('Ada'); await ada.me('/api/shelf', post({ id: OK })); await ada.love(OK); const was = await ada.when(OK);
      const gone = await ada.off(OK); assert.equal(await ada.off(OK), gone, 'taken off twice, it is the same time');
      const all = await Promise.all([1, 2, 3].map(() => ada.back(OK, gone))); assert.deepEqual(all.map((r) => r.data), Array(3).fill({ at: was, favourite: true }));
      assert.deepEqual((await ada.own()).added.map((a) => a.id), [OK]);
      assert.equal(await ada.off('MPREb_never00'), undefined, 'what never was there has no way back');
    }),
    it('one that was added again meanwhile stays as it is there', async ({ reader, write }) => {
      const ada = await reader('Ada'); await ada.me('/api/shelf', post({ id: OK })); await ada.love(OK); const was = await ada.when(OK), gone = await ada.off(OK);
      await new Promise((ok) => setTimeout(ok, 5)); const { data } = await ada.me('/api/shelf', post({ id: OK })); assert.ok(data.at > was); assert.equal(write((d) => d.prepare('select count(*) n from taken_off').get().n), 0, 'what it had is forgotten');
      assert.deepEqual((await ada.back(OK, gone)).data, { at: data.at, favourite: false }, 'the heart it had doesn’t come back with it');
      const later = await ada.off(OK); assert.equal((await ada.back(OK, gone)).status, 404); assert.deepEqual((await ada.back(OK, later)).data, { at: data.at, favourite: false });
    }),
    it('for a day, also after a start, and the record is kept for as long', async ({ reader, write, tidy, home, process: server, gone: stopped }) => {
      const ada = await reader('Ada'); await ada.me('/api/shelf', post({ id: OK })); await ada.me('/api/shelf', post({ id: DAMN })); const was = await ada.when(OK), gone = await ada.off(OK), other = await ada.off(DAMN);
      write((d) => d.prepare('update taken_off set gone = gone - ? where disc = ?').run(DAY + MIN, DAMN)); await tidy();
      const records = () => write((d) => d.prepare('select id from records order by id').all().map((r) => r.id)); assert.deepEqual(records(), [OK]);
      assert.equal((await ada.back(DAMN, other - DAY - MIN)).status, 404);
      server.kill(); await stopped; const s = await stack({ SEEDEE_HOME: home });
      try { assert.deepEqual((await s.call.as(ada)(`${at(OK)}/back`, post({ gone }))).data, { at: was, favourite: false }); assert.deepEqual((await s.call.as(ada)('/api/home')).data.own.added.map((a) => a.title), ['OK Computer']); await s.tidy(); assert.deepEqual(records(), [OK]); } finally { await s.close(); }
    }),
    it('a mix can be had back for a day too, and added anew for as long as a new one', async ({ reader, write, tidy }) => {
      const ada = await reader('Ada'), mix = mixOf(ada.user, 13); write((d) => makeMix(d, mix)); assert.equal((await ada.me('/api/shelf', post({ id: mix.id }))).status, 200);
      write((d) => d.prepare('update mixes set at = at - ?').run(9 * DAY)); const was = await ada.when(mix.id), gone = await ada.off(mix.id); await tidy();
      assert.deepEqual((await ada.back(mix.id, gone)).data, { at: was, favourite: false }); await ada.off(mix.id); write((d) => d.prepare('delete from taken_off').run()); await tidy();
      assert.equal((await ada.me('/api/shelf', post({ id: mix.id }))).status, 200); assert.equal((await ada.own()).added[0].title, 'Daily Mix 1');
    }),
    it('its songs are fetched if they aren’t in the folder', async ({ reader, home }) => {
      const ada = await reader('Ada'), saved = async (n) => { for (let i = 0; ((await ada.me('/api/downloads')).data.local[OK]?.have ?? 0) !== n; i++) { assert.ok(i < 200, `not ${n} saved`); await new Promise((ok) => setTimeout(ok, 100)); } };
      await ada.me('/api/shelf', post({ id: OK })); await saved(2); const other = path.join(home, 'Music', 'Radiohead'), dir = (await fs.readdir(other)).find((d) => d.startsWith('OK Computer'));
      await fs.rm(path.join(other, dir), { recursive: true }); await saved(0); const gone = await ada.off(OK); assert.equal((await ada.back(OK, gone)).status, 200); await saved(2);
    }, { SEEDEE_DOWNLOADS: '1' }),
    it('without its record it stays away, rather than standing there empty', async ({ reader, write }) => {
      const ada = await reader('Ada'); await ada.me('/api/shelf', post({ id: OK })); const gone = await ada.off(OK);
      write((d) => d.prepare('delete from records').run()); assert.equal((await ada.back(OK, gone)).status, 404); assert.equal(write((d) => d.prepare('select count(*) n from collection where disc = ?').get(OK).n), 0);
    }),
    it('a burned disc is thrown away for good, and the loved songs can’t be', async ({ reader, write }) => {
      const ada = await reader('Ada'); await ada.me('/api/shelf', post({ id: OK }));
      const { data: burned } = await ada.me('/api/discs', post({ name: 'Mine', from: { disc: OK, song: 'airbag00000' }, day: new Date(Date.now() - 4 * 36e5).toISOString().slice(0, 10) }));
      assert.equal(await ada.off(burned.id), undefined); assert.equal((await ada.back(burned.id, Date.now())).status, 404);
      assert.deepEqual(write((d) => [d.prepare('select count(*) n from taken_off').get().n, d.prepare("select count(*) n from records where id like 'burn:%'").get().n]), [0, 0]);
      const { data: { disc } } = await ada.me('/api/loved', post({ disc: OK, song: 'paranoid000' })); assert.equal((await ada.me(at(disc.id), del)).status, 422);
    }),
    it('an account that is deleted leaves nothing of it', async ({ reader, write, tidy }) => {
      await reader('Owner'); const ada = await reader('Ada'); await ada.me('/api/shelf', post({ id: OK })); await ada.off(OK);
      assert.equal((await ada.me('/api/account/delete', post({ password: ada.password }))).status, 200); await tidy();
      assert.deepEqual(write((d) => [d.prepare('select count(*) n from taken_off').get().n, d.prepare('select count(*) n from records').get().n]), [0, 0]);
    }),
  ]);
});

test('when a disc was last heard', { timeout: 40_000 }, async (t) => {
  const s = await stack(); t.after(() => s.close());
  const me = s.call.as(await s.member('Ada')), { user } = (await me('/api/home')).data, last = async () => (await me('/api/home')).data.own.last, now = Date.now() - 60 * MIN;
  const hear = async (...plays) => assert.equal((await me('/api/plays', post({ user: user.id, plays: plays.map((p) => ({ song: 'airbag00000', title: 'Airbag', artist: 'Radiohead', album: 'OK Computer', disc: OK, ms: 4 * MIN, heard: 4 * MIN, ...p })) }))).status, 200);
  assert.deepEqual(await last(), {}); await me('/api/shelf', post({ id: OK }));
  await hear({ at: now }); assert.deepEqual(await last(), { [OK]: now });
  await hear({ at: now - DAY }); assert.deepEqual(await last(), { [OK]: now }, 'a device that was away tells of older ones later');
  await hear({ at: now + MIN, disc: 'own:0123456789abcdef', album: 'OK COMPUTER' }); assert.deepEqual(await last(), { [OK]: now + MIN }, 'also under another id');
  const { data: burned } = await me('/api/discs', post({ name: 'Mine', from: { disc: OK, song: 'airbag00000' }, day: new Date(Date.now() - 4 * 36e5).toISOString().slice(0, 10) }));
  await hear({ at: now + 2 * MIN, mix: burned.id }, { at: now + 3 * MIN, mix: 'nonsense' }, { at: now - MIN, mix: burned.id }, { at: now, mix: 7 }, { at: now, mix: 'burn:2026-01-01:0123456789ab' });
  assert.deepEqual(await last(), { [OK]: now + 3 * MIN, [burned.id]: now + 2 * MIN }, 'a song of a mix was heard on both');
  await me(`/api/shelf/${OK}`, { method: 'PATCH', body: { favourite: true } }); assert.equal((await me('/api/home')).data.own.played[burned.id], undefined, 'how long is still the record’s alone');
  await me('/api/account/preferences', { method: 'PATCH', body: { history: false } }); await hear({ at: Date.now() - 5 * MIN, mix: burned.id }); assert.equal((await last())[burned.id], now + 2 * MIN, 'nothing is written down for somebody who doesn’t want that');
  await me('/api/plays', { method: 'DELETE' }); assert.deepEqual(await last(), {}, 'and it is cleared with the rest');
});

test('when a mix or a burned disc was last heard', { timeout: 40_000 }, async (t) => {
  const s = await stack(); t.after(() => s.close());
  const me = s.call.as(await s.member('Ada')), user = (await me('/api/home')).data.user.id, own = async () => (await me('/api/home')).data.own, now = Date.now() - 60 * MIN, mix = mixOf(user);
  const write = (job) => { const d = new DatabaseSync(path.join(s.home, 'seedee.sqlite')); d.exec('pragma busy_timeout = 5000'); try { return job(d); } finally { d.close(); } };
  const hear = async (at, on) => assert.equal((await me('/api/plays', post({ user, plays: [{ at, song: 'airbag00000', title: 'Airbag', artist: 'Radiohead', album: 'OK Computer', disc: OK, ms: 4 * MIN, heard: 4 * MIN, mix: on }] }))).status, 200);
  write((d) => makeMix(d, mix)); for (const id of [mix.id, OK, DAMN]) await me('/api/shelf', post({ id }));
  await hear(now, mix.id); await hear(now - DAY, mix.id); assert.deepEqual((await own()).last, { [OK]: now, [mix.id]: now }, 'an older one that is told later changes nothing');
  await hear(now, DAMN); assert.equal((await own()).last[DAMN], undefined, 'a record is only heard by its own songs');
  // it goes and comes with the disc
  let gone = (await me(at(mix.id), del)).data.gone; assert.equal((await own()).last[mix.id], undefined);
  assert.equal((await me(`${at(mix.id)}/back`, post({ gone }))).status, 200); assert.equal((await own()).last[mix.id], now);
  // a history that was cleared is cleared for what can still be put back as well, and what a device tells of the time before is too late
  gone = (await me(at(mix.id), del)).data.gone; assert.equal((await me('/api/plays', del)).status, 200);
  assert.equal((await me(`${at(mix.id)}/back`, post({ gone }))).status, 200); assert.deepEqual((await own()).last, {});
  await hear(now + MIN, mix.id); assert.deepEqual((await own()).last, {});
});
