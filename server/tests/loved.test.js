import './empty_home.js';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { stack } from './stack.js';

const post = (body) => ({ method: 'POST', body }), patch = (body) => ({ method: 'PATCH', body }), del = { method: 'DELETE' };
// A sound file this long, small enough that the fake sends the whole of it.
const long = (seconds) => {
  const rate = 1000, n = rate * seconds, b = Buffer.alloc(44 + n, 128);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  return b;
};
const day = () => new Date(Date.now() - 4 * 36e5).toISOString().slice(0, 10);
const AIRBAG = { disc: 'MPREb_okcomp', song: 'airbag00000' }, PARANOID = { disc: 'MPREb_okcomp', song: 'paranoid000' }, HUMBLE = { disc: 'MPREb_damnce', song: 'humble00000' }, KID = { disc: 'kid-a', song: 'NUnXxh5U25Y' };
const db = (home, job) => { const d = new DatabaseSync(path.join(home, 'seedee.sqlite')); try { return job(d); } finally { d.close(); } };
const records = (home) => db(home, (d) => d.prepare('SELECT id FROM records WHERE id LIKE ?').all('loved:%').map((r) => r.id));
const titles = (disc) => disc.tracks.map((t) => t.title);
const heart = (who, from) => who('/api/loved', post(from));
const lost = (who, song) => who(`/api/loved/${song}`, del);
const loved = async (who) => (await who('/api/home')).data.own.added.find((a) => a.id.startsWith('loved:'));

test('songs somebody loves', { concurrency: 4 }, async (t) => {
  const it = (name, job, env) => t.test(name, { timeout: 40_000 }, async () => {
    const s = await stack(env);
    try { await job(s); } finally { await s.close(); }
  });
  await Promise.all([
    it('they are on a disc that is there from the first heart to the last, newest first', async ({ call, member, home }) => {
      const me = call.as(await member());
      assert.deepEqual([await loved(me), (await me('/api/home')).data.songHearts], [undefined, true]);
      const first = (await heart(me, AIRBAG)).data.disc;
      assert.match(first.id, /^loved:\d+$/);
      assert.deepEqual([first.title, first.kind, first.artist, titles(first)], ['Loved songs', 'Mix', 'Radiohead', ['Airbag']]);
      // from the starter disc, from a search result that knows another upload of it, and from a video
      await heart(me, KID); await heart(me, { disc: 'MPREb_damnce', song: 'otherupload', title: 'HUMBLE. (feat. Somebody)' });
      const all = (await heart(me, { disc: 'yt:livevideo00', song: 'livevideo00', artist: 'Somebody Famous', ms: 1 })).data.disc;
      assert.deepEqual(titles(all), ['Live at Home', 'HUMBLE.', 'Everything In Its Right Place', 'Airbag']);
      assert.deepEqual(all.tracks.map((x) => [x.by, x.on.id]), [['Somebody', 'yt:livevideo00'], ['Kendrick Lamar', 'MPREb_damnce'], ['Radiohead', 'kid-a'], ['Radiohead', 'MPREb_okcomp']]);
      assert.deepEqual([all.tracks[1].yt, all.tracks[0].ms], [['humble00000'], 0], 'nothing a device says about a song is kept');
      assert.match(all.tracks[3].on.art, /^\/api\/img\?/);
      // every device has it, it can be opened, and pressing again keeps the song where it is
      assert.deepEqual([(await loved(me)).at, titles(await loved(me))], [first.at, titles(all)]);
      assert.equal((await me(`/api/store/album/${encodeURIComponent(first.id)}`)).data.title, 'Loved songs');
      assert.deepEqual(titles((await heart(me, AIRBAG)).data.disc), titles(all));
      // a song on it can go on a burned disc and be seen on it, but it can't be written by hand, thrown away or burned onto
      const burnt = (await me('/api/discs', post({ name: 'Road', day: day(), from: { disc: first.id, song: 'airbag00000' } }))).data;
      assert.deepEqual([titles(burnt), burnt.tracks[0].on.id], [['Airbag'], 'MPREb_okcomp']);
      const one = encodeURIComponent(first.id);
      assert.equal((await me(`/api/discs/${one}`, patch({ title: 'Mine' }))).status, 404);
      assert.equal((await me(`/api/discs/${one}/songs`, post(PARANOID))).status, 404);
      assert.equal((await me(`/api/discs/${one}/songs/airbag00000`, del)).status, 404);
      assert.equal((await me(`/api/shelf/${one}`, del)).status, 422);
      assert.equal((await me('/api/shelf', post({ id: first.id }))).status, 400);
      assert.equal((await loved(me)).tracks.length, 4);
      // the hearts go one at a time, one that isn't there is no trouble, and the disc goes with the last
      assert.deepEqual(titles((await lost(me, 'humble00000')).data.disc), ['Live at Home', 'Everything In Its Right Place', 'Airbag']);
      assert.equal((await lost(me, 'humble00000')).data.disc.tracks.length, 3);
      await lost(me, 'livevideo00'); await lost(me, 'airbag00000');
      assert.deepEqual((await lost(me, 'NUnXxh5U25Y')).data, { disc: null });
      assert.deepEqual([await loved(me), records(home)], [undefined, []]);
      assert.deepEqual((await lost(me, 'NUnXxh5U25Y')).data, { disc: null });
      assert.equal((await heart(me, { disc: 'MPREb_okcomp', song: 'nothinghere' })).status, 404);
      for (const body of [{}, { disc: 'kid-a' }, { disc: 'kid-a', song: '../x' }]) assert.equal((await heart(me, body)).status, 422, JSON.stringify(body));
      assert.equal(await loved(me), undefined);
    }),

    it('a song is one, whichever disc or upload it is seen on, and however many there are', async ({ call, member, home }) => {
      const me = call.as(await member());
      await heart(me, AIRBAG);
      const burnt = (await me('/api/discs', post({ name: 'Road', day: day(), from: AIRBAG }))).data;
      const mix = `mix:${day()}:${'b'.repeat(12)}`, user = (await me('/api/home')).data.user.id;
      // another upload of it, on a mix
      db(home, (d) => d.prepare('INSERT INTO mixes VALUES (?, ?, ?, 1, ?, ?)').run(mix, user, day(), JSON.stringify({ id: mix, title: 'Daily Mix 1', artist: 'Radiohead', kind: 'Mix', link: '', art: null, room: '#e2573f', tracks: [{ title: 'Airbag (Remastered)', ms: 280_000, yt: ['otherairbag'], by: 'Radiohead & Guests' }] }), Date.now()));
      for (const from of [{ disc: burnt.id, song: 'airbag00000' }, { disc: mix, song: 'otherairbag' }]) assert.deepEqual(titles((await heart(me, from)).data.disc), ['Airbag'], JSON.stringify(from));
      // it is taken away by the upload it is there with, also when something else was pressed
      assert.equal((await lost(me, 'airbag00000')).data.disc, null);
      // no CD holds this many
      await heart(me, AIRBAG);
      const id = (await loved(me)).id, filler = Array.from({ length: 150 }, (_, i) => ({ title: `Filler ${i}`, ms: 10 * 60_000, yt: [`filler${String(i).padStart(5, '0')}`], by: 'Somebody' }));
      db(home, (d) => { const row = JSON.parse(d.prepare('SELECT body FROM records WHERE id = ?').get(id).body); row.tracks = filler; d.prepare('UPDATE records SET body = ? WHERE id = ?').run(JSON.stringify(row), id); });
      const full = (await heart(me, PARANOID)).data.disc;
      assert.deepEqual([full.tracks.length, full.tracks[0].title], [151, 'Paranoid Android']);
    }),

    it('nobody else sees them, and an account that goes takes them along', async ({ call, member, home, tidy }) => {
      const [first, second] = [await member('Ada'), await member('Bob')], [ada, bob] = [first, second].map((p) => call.as(p));
      const hers = (await heart(ada, AIRBAG)).data.disc.id, his = (await heart(bob, HUMBLE)).data.disc.id;
      assert.notEqual(hers, his);
      assert.deepEqual([titles(await loved(ada)), titles(await loved(bob))], [['Airbag'], ['HUMBLE.']]);
      assert.equal((await bob(`/api/store/album/${encodeURIComponent(hers)}`)).status, 404);
      assert.equal((await heart(bob, { disc: hers, song: 'airbag00000' })).status, 404, 'nor take from them');
      assert.equal((await bob(`/api/shelf/${encodeURIComponent(hers)}`, patch({ favourite: true }))).status, 404);
      await lost(bob, 'airbag00000');
      assert.deepEqual(titles(await loved(ada)), ['Airbag']);
      for (const [to, how] of [['/api/loved', post(AIRBAG)], ['/api/loved/airbag00000', del]]) assert.equal((await call(to, how)).status, 401, to);
      await tidy();
      assert.deepEqual(records(home).sort(), [hers, his].sort(), 'they stay');
      assert.equal((await bob('/api/account/delete', post({ password: 'correct horse' }))).status, 200);
      assert.deepEqual(records(home), [hers]);
    }),

    it('its songs are saved in the music folder, once each', async ({ call, member, home, yt }) => {
      yt.song = long(284); // as long as Airbag is, or the file of it wouldn’t be known for the same song
      const me = call.as(await member());
      const tree = async () => { const dir = path.join(home, 'Music'); return (await fs.readdir(dir, { recursive: true, withFileTypes: true }).catch(() => [])).filter((f) => f.isFile() && !f.name.startsWith('.')).map((f) => path.relative(dir, path.join(f.parentPath, f.name)).replaceAll(path.sep, '/')).filter((f) => /Airbag|Paranoid|HUMBLE/.test(f)).sort(); };
      const saved = async (disc, n) => { for (let i = 0; (await me('/api/downloads')).data.local[disc]?.have !== n; i++) { assert.ok(i < 200, `not saved: ${await tree()}`); await new Promise((ok) => setTimeout(ok, 100)); } };
      await me('/api/shelf', post({ id: 'MPREb_okcomp' }));
      await saved('MPREb_okcomp', 2);
      const { id } = (await heart(me, AIRBAG)).data.disc; // saved with its record already
      await heart(me, HUMBLE); await heart(me, { disc: id, song: 'airbag00000' });
      await saved(id, 2);
      assert.deepEqual(await tree(), ['Radiohead/OK Computer (1997)/01 Airbag.wav', 'Radiohead/OK Computer (1997)/02 Paranoid Android.wav', 'Songs from mixes/Kendrick Lamar/HUMBLE.wav']);
      // what was saved stays when the heart is taken away, as with a burned disc
      await lost(me, 'humble00000'); await lost(me, 'airbag00000');
      assert.equal((await tree()).length, 3);
    }, { SEEDEE_DOWNLOADS: '1' }),
  ]);
});
