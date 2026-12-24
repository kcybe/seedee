import './empty_home.js';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { stack } from './stack.js';
import { songFile } from './youtube.js';

const post = (body) => ({ method: 'POST', body }), patch = (body) => ({ method: 'PATCH', body }), del = { method: 'DELETE' };
const day = () => new Date(Date.now() - 4 * 36e5).toISOString().slice(0, 10);
const AIRBAG = { disc: 'MPREb_okcomp', song: 'airbag00000' }, PARANOID = { disc: 'MPREb_okcomp', song: 'paranoid000' }, HUMBLE = { disc: 'MPREb_damnce', song: 'humble00000' }, KID = { disc: 'kid-a', song: 'NUnXxh5U25Y' };
const titles = (disc) => disc.tracks.map((t) => t.title);
const at = (id) => `/api/discs/${encodeURIComponent(id)}`;
const db = (home, job) => { const d = new DatabaseSync(path.join(home, 'seedee.sqlite')); try { return job(d); } finally { d.close(); } };
const records = (home) => db(home, (d) => d.prepare('SELECT id FROM records WHERE id LIKE ?').all('burn:%').map((r) => r.id));

test('discs somebody burns', { concurrency: 4 }, async (t) => {
  const it = (name, job, env) => t.test(name, { timeout: 40_000 }, async () => {
    const s = await stack(env);
    const burn = async (who, name, from) => who('/api/discs', post({ name, from, day: day() }));
    try { await job({ ...s, burn }); } finally { await s.close(); }
  });
  await Promise.all([
    it('a disc is on the shelf at once, with songs that remember their records', async ({ call, member, burn }) => {
      const me = call.as(await member()), made = await burn(me, '  Road\n songs ', AIRBAG);
      assert.equal(made.status, 200);
      const { id } = made.data;
      assert.match(id, new RegExp(`^burn:${day()}:[0-9a-f]{12}$`));
      assert.deepEqual([made.data.title, made.data.kind, made.data.artist, titles(made.data)], ['Road songs', 'Mix', 'Radiohead', ['Airbag']]);
      assert.match(made.data.room, /^#[0-9a-f]{6}$/);
      // from the starter disc, from a search result that knows another upload of it, and from a video
      await me(`${at(id)}/songs`, post(KID));
      await me(`${at(id)}/songs`, post({ disc: 'MPREb_damnce', song: 'otherupload', title: 'HUMBLE. (feat. Somebody)' }));
      const all = (await me(`${at(id)}/songs`, post({ disc: 'yt:livevideo00', song: 'livevideo00' }))).data;
      assert.deepEqual(titles(all), ['Airbag', 'Everything In Its Right Place', 'HUMBLE.', 'Live at Home']);
      assert.deepEqual(all.tracks.map((x) => [x.by, x.on.id]), [['Radiohead', 'MPREb_okcomp'], ['Radiohead', 'kid-a'], ['Kendrick Lamar', 'MPREb_damnce'], ['Somebody', 'yt:livevideo00']]);
      assert.deepEqual(all.tracks[2].yt, ['humble00000'], 'nothing a device says about a song is kept');
      assert.match(all.tracks[0].on.art, /^\/api\/img\?/);
      assert.equal(all.artist, 'Radiohead, Kendrick Lamar and Somebody');
      // it is there for every device, and has a heart like any disc
      const home = (await me('/api/home')).data.own;
      assert.deepEqual([home.added.map((a) => [a.id, a.title, a.tracks.length])], [[[id, 'Road songs', 4]]]);
      assert.equal((await me(`/api/shelf/${encodeURIComponent(id)}`, patch({ favourite: true }))).status, 200);
      assert.deepEqual((await me('/api/home')).data.own.favourites, [id]);
      assert.equal((await me(`/api/store/album/${encodeURIComponent(id)}`)).data.title, 'Road songs');
      // a song of one of their discs goes onto another, and a second copy doesn't
      const other = (await burn(me, 'Other', { disc: id, song: 'humble00000' })).data;
      assert.deepEqual([titles(other), other.tracks[0].on.id], [['HUMBLE.'], 'MPREb_damnce']);
      const twice = await me(`${at(other.id)}/songs`, post(HUMBLE));
      assert.deepEqual([twice.status, twice.data.error], [409, 'HUMBLE. is on Other already']);
      assert.equal((await burn(me, 'Nowhere', { disc: 'MPREb_okcomp', song: 'nothinghere' })).status, 404);
      for (const body of [{ name: '', from: AIRBAG }, { name: 'x'.repeat(61), from: AIRBAG }, { name: 'x', from: { disc: 'MPREb_okcomp', song: '../x' } }, { name: 'x' }]) assert.equal((await me('/api/discs', post(body))).status, 422, JSON.stringify(body));
    }),

    it('a mix and a file of somebody’s own give their songs too', async ({ url, member, call, burn, home }) => {
      const person = await member(), me = call.as(person);
      const r = await fetch(`${url}/api/music?name=a.wav`, { method: 'POST', headers: { authorization: `Bearer ${person.token}`, 'content-type': 'application/octet-stream' }, body: await songFile({ artist: 'Me', album: 'Home', title: 'Kitchen', trackNumber: 1, cover: true }) });
      const record = await r.json(), mine = (await me('/api/shelf', post({ id: record.id }))).data.album.tracks[0];
      // a mix of the day, not kept
      const mix = `mix:${day()}:${'a'.repeat(12)}`, user = (await me('/api/home')).data.user.id, on = { id: 'MPREb_kida00', title: 'Kid A', art: 'https://yt3.ggpht.com/cover=w120-h120' };
      db(home, (d) => d.prepare('INSERT INTO mixes VALUES (?, ?, ?, 1, ?, ?)').run(mix, user, day(), JSON.stringify({ id: mix, title: 'Daily Mix 1', artist: 'Radiohead', kind: 'Mix', link: '', art: null, room: '#e2573f', tracks: [{ title: 'Idioteque', ms: 310_000, yt: ['svwJTnZOaco'], by: 'Radiohead', on }] }), Date.now()));
      const { data } = await burn(me, 'Mine', { disc: record.id, song: mine.yt[0] });
      const all = (await me(`${at(data.id)}/songs`, post({ disc: mix, song: 'svwJTnZOaco' }))).data;
      assert.deepEqual(all.tracks.map((x) => [x.title, x.by, x.on.id, x.on.title]), [['Kitchen', 'Me', record.id, 'Home'], ['Idioteque', 'Radiohead', 'MPREb_kida00', 'Kid A']]);
      assert.equal(Buffer.compare((await me(`/api/stream/${mine.yt[0]}`)).data, (await me(`/api/stream/${all.tracks[0].yt[0]}`)).data), 0);
      assert.equal((await me(all.tracks[0].on.art)).status, 200, 'with the cover of its own record');
      // somebody else's mix is not theirs to take from
      const bob = call.as(await member('Bob'));
      assert.equal((await burn(bob, 'Theirs', { disc: mix, song: 'svwJTnZOaco' })).status, 404);
    }),

    it('it can be renamed, coloured, put in another order and lose songs', async ({ call, member, burn }) => {
      const me = call.as(await member()), { id } = (await burn(me, 'One', AIRBAG)).data;
      await me(`${at(id)}/songs`, post(PARANOID)); await me(`${at(id)}/songs`, post(HUMBLE));
      const named = (await me(at(id), patch({ title: ' Two ', room: '#ABCDEF' }))).data;
      assert.deepEqual([named.title, named.room, titles(named)], ['Two', '#abcdef', ['Airbag', 'Paranoid Android', 'HUMBLE.']]);
      const turned = (await me(at(id), patch({ order: ['humble00000', 'airbag00000', 'paranoid000'] }))).data;
      assert.deepEqual([turned.title, titles(turned), turned.artist], ['Two', ['HUMBLE.', 'Airbag', 'Paranoid Android'], 'Radiohead and Kendrick Lamar']);
      // an order that isn't of what is on it now is refused, so a device that is behind changes nothing
      for (const order of [['airbag00000'], ['airbag00000', 'airbag00000', 'humble00000'], ['airbag00000', 'paranoid000', 'kida0000000']]) assert.equal((await me(at(id), patch({ order }))).status, 409, order.join());
      for (const body of [{ room: 'red' }, { room: '#fff' }, { title: '  ' }, { title: 'x'.repeat(61) }, { order: 'airbag00000' }]) assert.equal((await me(at(id), patch(body))).status, 422, JSON.stringify(body));
      const less = (await me(`${at(id)}/songs/humble00000`, del)).data;
      assert.deepEqual([titles(less), less.artist], [['Airbag', 'Paranoid Android'], 'Radiohead']);
      assert.equal((await me(`${at(id)}/songs/humble00000`, del)).status, 404);
      await me(`${at(id)}/songs/airbag00000`, del);
      const last = await me(`${at(id)}/songs/paranoid000`, del);
      assert.deepEqual([last.status, last.data.error], [422, 'This is the last song on it. Throw the disc away instead.']);
    }),

    it('nobody else sees it, changes it or puts it on their shelf', async ({ call, member, burn, home }) => {
      const [ada, bob] = [await member('Ada'), await member('Bob')].map((p) => call.as(p)), { id } = (await burn(ada, 'Mine', AIRBAG)).data, one = encodeURIComponent(id);
      assert.equal((await bob(`${at(id)}/songs`, post(PARANOID))).status, 404);
      assert.equal((await bob(at(id), patch({ title: 'Bob’s' }))).status, 404);
      assert.equal((await bob(`${at(id)}/songs/airbag00000`, del)).status, 404);
      assert.equal((await bob(`/api/store/album/${one}`)).status, 404);
      assert.equal((await burn(bob, 'Copy', { disc: id, song: 'airbag00000' })).status, 404, 'nor take its songs');
      assert.equal((await bob('/api/shelf', post({ id }))).status, 400);
      assert.equal((await bob(`/api/shelf/${one}`, patch({ favourite: true }))).status, 404);
      await bob(`/api/shelf/${one}`, del);
      assert.equal((await ada(`/api/store/album/${one}`)).data.title, 'Mine', 'it is still there');
      assert.deepEqual((await bob('/api/home')).data.own.added, []);
      for (const [to, how] of [['/api/discs', post({ name: 'x', from: AIRBAG })], [at(id), patch({ title: 'x' })], [`${at(id)}/songs`, post(PARANOID)], [`${at(id)}/songs/airbag00000`, del]]) assert.equal((await call(to, how)).status, 401, to);
      // thrown away, it is gone
      await ada(`/api/shelf/${one}`, del);
      assert.deepEqual([(await ada('/api/home')).data.own.added, records(home)], [[], []]);
      assert.equal((await ada(at(id), patch({ title: 'x' }))).status, 404);
    }),

    it('it holds what a CD holds: 79 minutes, 99 tracks, and there are only so many', async ({ call, member, burn, home }) => {
      const me = call.as(await member()), { id } = (await burn(me, 'Long', { disc: 'MPREb_oddone', song: 'longsong000' })).data;
      // as if it were nearly full
      const fill = (tracks) => db(home, (d) => { const row = JSON.parse(d.prepare('SELECT body FROM records WHERE id = ?').get(id).body); row.tracks = tracks; d.prepare('UPDATE records SET body = ? WHERE id = ?').run(JSON.stringify(row), id); });
      const filler = (n, ms) => Array.from({ length: n }, (_, i) => ({ title: `Filler ${i}`, ms, yt: [`filler${String(i).padStart(5, '0')}`], by: 'Somebody' }));
      fill([{ ...filler(1, 74 * 60_000)[0] }]);
      const over = await me(`${at(id)}/songs`, post(PARANOID));
      assert.deepEqual([over.status, over.data.error], [422, 'There’s no room for Paranoid Android on Long. A CD holds 79 minutes.']);
      assert.equal((await me(`${at(id)}/songs`, post(AIRBAG))).status, 200, 'a shorter one still fits');
      fill(filler(99, 1000));
      assert.equal((await me(`${at(id)}/songs`, post(AIRBAG))).data.error, 'A CD holds 99 tracks, and Long is full');
      // a video that doesn't say how long it is counts as four minutes
      fill(filler(1, 76 * 60_000));
      assert.equal((await me(`${at(id)}/songs`, post({ disc: 'yt:livevideo00', song: 'livevideo00' }))).status, 422);
      db(home, (d) => { const user = d.prepare('SELECT id FROM users').get().id, put = d.prepare('INSERT INTO collection (user_id, disc, at) VALUES (?, ?, ?)'); for (let i = 0; i < 199; i++) put.run(user, `burn:2026-01-01:${String(i).padStart(12, '0')}`, 0); });
      const many = await burn(me, 'One more', AIRBAG);
      assert.deepEqual([many.status, many.data.error], [422, 'That is 200 discs you’ve burned. Throw one away to make another.']);
    }),

    it('its songs are saved once each, and tidying and deleting an account look after it', async ({ call, member, burn, home, tidy }) => {
      const owner = call.as(await member('Ada')), me = call.as(await member('Bob'));
      const tree = async () => { const dir = path.join(home, 'Music'); return (await fs.readdir(dir, { recursive: true, withFileTypes: true }).catch(() => [])).filter((f) => f.isFile() && !f.name.startsWith('.')).map((f) => path.relative(dir, path.join(f.parentPath, f.name)).replaceAll(path.sep, '/')).sort(); };
      const saved = async (who, disc, n) => { for (let i = 0; (await who('/api/downloads')).data.local[disc]?.have !== n; i++) { assert.ok(i < 200, `not saved: ${await tree()}`); await new Promise((ok) => setTimeout(ok, 100)); } };
      const { id } = (await burn(me, 'Saved', AIRBAG)).data;
      await me(`${at(id)}/songs`, post(HUMBLE));
      const other = (await burn(owner, 'Again', HUMBLE)).data.id; // somebody else’s, while the first may still be on its way
      await saved(me, id, 2); await saved(owner, other, 1);
      const files = (await tree()).filter((f) => /Airbag|HUMBLE/.test(f));
      assert.deepEqual(files, ['Songs from mixes/Kendrick Lamar/HUMBLE.wav', 'Songs from mixes/Radiohead/Airbag.wav'], 'once each');
      await tidy();
      assert.deepEqual(records(home).sort(), [id, other].sort(), 'what is on a shelf stays');
      assert.equal((await me('/api/account/delete', post({ password: 'correct horse' }))).status, 200);
      assert.deepEqual(records(home), [other], 'their discs go with the account at once, and nobody else’s');
    }, { SEEDEE_DOWNLOADS: '1' }),
  ]);
});
