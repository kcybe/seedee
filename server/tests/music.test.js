import './empty_home.js';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import sharp from 'sharp';
import { stack } from './stack.js';
import { SONG, songFile } from './youtube.js';

const LINUX_APP = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const OK = { artist: 'Radiohead', album: 'OK Computer', year: 1997 };
const post = (body) => ({ method: 'POST', body });

test('the music folder', { concurrency: 4 }, async (t) => {
  const it = (name, job) => t.test(name, { timeout: 30_000 }, async () => {
    const s = await stack(), dir = path.join(s.home, 'Music');
    const send = async (who, called, body) => { const r = await fetch(`${s.url}/api/music?name=${encodeURIComponent(called)}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', ...(who && { authorization: `Bearer ${who.token}` }) }, body }); return { status: r.status, data: await r.json() }; };
    const all = async () => (await fs.readdir(dir, { recursive: true, withFileTypes: true }).catch(() => [])).filter((f) => f.isFile()).map((f) => path.relative(dir, path.join(f.parentPath, f.name)).replaceAll(path.sep, '/')).sort(); // "/" on Windows too
    try { await job({ ...s, dir, send, all }); } finally { await s.close(); }
  });
  await Promise.all([
    it('files go to their place, and become a disc that plays', async ({ call, member, send, all, home }) => {
      const ada = await member('Ada'), me = call.as(ada), one = await songFile({ ...OK, title: 'Airbag', trackNumber: 1, cover: true }), two = await songFile({ ...OK, title: 'Paranoid Android', trackNumber: 2 });
      const [b, a] = await Promise.all([send(ada, 'x/2.wav', two), send(ada, 'x/1.wav', one)]);
      assert.deepEqual([a.status, b.status, a.data.title, a.data.id === b.data.id], [200, 200, 'OK Computer', true]);
      assert.deepEqual(await all(), ['Radiohead/OK Computer (1997)/01 Airbag.wav', 'Radiohead/OK Computer (1997)/02 Paranoid Android.wav']);
      assert.deepEqual(await fs.readdir(path.join(home, 'Incoming')), [], 'nothing is left behind');
      assert.deepEqual((await me('/api/store/front')).data.own.map((d) => [d.title, d.artist, d.year]), [['OK Computer', 'Radiohead', 1997]]);

      const { data: { album } } = await me('/api/shelf', post({ id: a.data.id }));
      assert.deepEqual([album.tracks.map((t) => t.title), album.tracks[0].ms], [['Airbag', 'Paranoid Android'], 8000]);
      assert.match(album.room, /^#[0-9a-f]{4}[a-f]/, 'its blue cover makes a blue room');
      assert.deepEqual((await me('/api/store/front')).data.own, [], 'it is on the shelf now');
      const key = `key=${ada.key}`, song = `/api/stream/${album.tracks[1].yt[0]}`;
      assert.equal(Buffer.compare((await call(`${song}?${key}`)).data, two), 0);
      const part = async (range) => { const r = await call(`${song}?${key}`, { headers: { range } }); return [r.status, r.headers.get('content-range'), r.data.length]; };
      assert.deepEqual([await part('bytes=10-19'), await part('bytes=-5'), await part(`bytes=${two.length - 3}-`), await part(`bytes=${two.length}-`)], [[206, `bytes 10-19/${two.length}`, 10], [206, `bytes ${two.length - 5}-${two.length - 1}/${two.length}`, 5], [206, `bytes ${two.length - 3}-${two.length - 1}/${two.length}`, 3], [416, `bytes */${two.length}`, 0]]);
      const head = await call(`${song}?${key}`, { method: 'HEAD' });
      assert.deepEqual([head.status, head.headers.get('content-length'), head.data.length], [200, String(two.length), 0]);
      const cover = await call(`${album.art}&${key}`);
      assert.deepEqual([cover.status, cover.headers.get('content-type')], [200, 'image/jpeg']);
      for (const at of [song, album.art]) assert.equal((await call(at)).status, 401, 'not for strangers');

      await send(ada, 'x/3.wav', await songFile({ ...OK, title: 'Subterranean Homesick Alien', trackNumber: 3 }));
      assert.equal((await me('/api/home')).data.own.added[0].tracks.length, 3, 'a song that comes later is on the disc too');
    }),

    it('a disc from the store plays from the folder when the song is there', async ({ call, member, send, yt }) => {
      const ada = await member('Ada'), me = call.as(ada), airbag = await songFile({ ...OK, album: 'OK Computer (Collector’s Edition)', title: 'Airbag (Remastered)', trackNumber: 1 });
      await me('/api/shelf', post({ id: 'MPREb_okcomp' }));
      await send(ada, 'a.wav', airbag);
      const kidA = await songFile({ artist: 'Radiohead', album: 'Kid A', title: 'Everything in Its Right Place', trackNumber: 1 });
      await send(ada, 'b.wav', kidA);
      yt.silent = true;
      const play = async (id, headers) => { const r = await me(`/api/stream/${id}`, { headers }); return r.status === 200 ? r.data : r.status; };
      assert.equal(Buffer.compare(await play('airbag00000'), airbag), 0);
      assert.equal(Buffer.compare((await call('/api/stream/NUnXxh5U25Y')).data, kidA), 0, 'the starter disc too, for anybody');
      assert.equal((await me('/api/stream/airbag00000?preload')).status, 204);
      assert.ok(await play('paranoid000') >= 500, 'the others still come from YouTube');
    }),

    it('a song with one channel goes to the app on Linux like any other', async ({ call, member, send }) => {
      const ada = await member('Ada'), me = call.as(ada), mono = await songFile({ ...OK, title: 'Airbag', trackNumber: 1, mono: true });
      const { data } = await send(ada, 'a.wav', mono), { data: { album } } = await me('/api/shelf', post({ id: data.id }));
      await me('/api/shelf', post({ id: 'MPREb_okcomp' }));
      const as = async (id, agent) => { const r = await me(`/api/stream/${id}`, { headers: { 'user-agent': agent } }); return r.status === 200 ? r.data.length : r.status; };
      assert.deepEqual([await as(album.tracks[0].yt[0], LINUX_APP), await as('airbag00000', LINUX_APP), await as('airbag00000', LINUX_APP.replace('X11; Linux x86_64', 'Macintosh; Intel Mac OS X 10_15_7'))], [mono.length, mono.length, mono.length]);
    }),

    it('only the owner adds files, only music, and nothing lands outside the folder', async ({ call, member, send, all, home, dir }) => {
      const ada = await member('Ada'), bob = await member('Bob'), wav = await songFile({ title: 'x' });
      assert.deepEqual([(await send(null, 'a.wav', wav)).status, (await send(bob, 'a.wav', wav)).status, (await send(ada, 'a.exe', wav)).status, (await send(ada, 'a.mp3', Buffer.from('not music at all'))).status, (await send(ada, '', wav)).status], [401, 403, 415, 415, 400]);
      assert.deepEqual(await all(), []);
      const before = (await fs.readdir(home)).sort();
      await send(ada, '../../../out.wav', await songFile({ artist: '../../..', album: '..', title: '/etc/passwd', trackNumber: 1 }));
      await send(ada, 'C:\\Windows\\b.wav', await songFile({ artist: 'CON', album: 'a:b*c?', title: 'x\u0001漢'.repeat(60) }));
      await send(ada, '../..//only a name.wav', SONG);
      for (const f of await all()) { assert.ok(!f.split('/').some((p) => /^\.|[<>:"|?*\\]|^con$/i.test(p) || Buffer.byteLength(p) > 250), f); assert.ok((await fs.realpath(path.join(dir, f))).startsWith(await fs.realpath(dir))); }
      assert.equal((await all()).length, 3);
      assert.deepEqual((await fs.readdir(home)).sort(), [...new Set([...before, 'Incoming', 'Music'])].sort());
      assert.equal((await call.as(bob)('/api/store/front')).data.own.length, 3, 'everybody here can put them on a shelf');
    }),

    it('any name can be somebody’s own folder, but for the one of the mixes', async ({ call, member, send, all }) => {
      const ada = await member('Ada'), me = call.as(ada);
      for (const artist of ['Mixes', 'Songs from Mixes']) assert.equal((await send(ada, 'a.wav', await songFile({ artist, album: 'Summer, 2020-06-01', title: 'Home', trackNumber: 1 }))).status, 200);
      assert.deepEqual(await all(), ['Mixes/Summer, 2020-06-01/01 Home.wav', '_Songs from Mixes/Summer, 2020-06-01/01 Home.wav']);
      assert.deepEqual((await me('/api/store/front')).data.own.map((d) => d.artist).sort(), ['Mixes', 'Songs from Mixes']);
    }),

    it('no file is written over', async ({ member, send, all, dir }) => {
      const ada = await member('Ada'), first = await songFile({ ...OK, title: 'Airbag', trackNumber: 1 }), other = await songFile({ ...OK, title: 'Airbag', trackNumber: 1, cover: true });
      await Promise.all([send(ada, 'a.wav', first), send(ada, 'a.wav', first)]);
      assert.deepEqual(await all(), ['Radiohead/OK Computer (1997)/01 Airbag.wav'], 'the same file is there once');
      assert.equal((await send(ada, 'a.wav', other)).status, 200);
      assert.equal((await all()).length, 2);
      assert.equal(Buffer.compare(await fs.readFile(path.join(dir, 'Radiohead/OK Computer (1997)/01 Airbag.wav')), first), 0);
    }),

    it('what is put there by hand is found, by its name if it has no tags, and forgotten when it goes', async ({ call, member, dir, yt }) => {
      const me = call.as(await member('Ada')), folder = path.join(dir, 'Boards of Canada/Geogaddi (2002)');
      await fs.mkdir(folder, { recursive: true });
      await Promise.all([fs.writeFile(path.join(folder, '02 - Music Is Math.wav'), SONG), fs.writeFile(path.join(folder, '01 - Ready Lets Go.wav'), SONG), fs.writeFile(path.join(folder, '.hidden.wav'), SONG), fs.writeFile(path.join(folder, 'broken.mp3'), 'x'), fs.writeFile(path.join(folder, 'notes.txt'), 'x')]);
      yt.down = true; // the folder is there without YouTube
      const [disc] = (await me('/api/store/front')).data.own;
      assert.deepEqual([disc.title, disc.artist, disc.year], ['Geogaddi', 'Boards of Canada', 2002]);
      assert.deepEqual((await me('/api/store/search?q=boards%20geo')).data.discs.map((d) => d.id), [disc.id]);
      assert.deepEqual((await me(`/api/store/album/${disc.id}`)).data.tracks.map((t) => t.title), ['Ready Lets Go', 'Music Is Math']);
      await me('/api/shelf', post({ id: disc.id }));
      await fs.rm(folder, { recursive: true });
      await new Promise((ok) => setTimeout(ok, 3100)); // it isn't looked at more often
      yt.down = false;
      assert.deepEqual((await me('/api/store/front')).data.own, []);
      const kept = (await me('/api/home')).data.own.added[0];
      assert.equal(kept.tracks.length, 2, 'the disc stays on the shelf');
      assert.equal((await me(`/api/stream/${kept.tracks[0].yt[0]}`)).status, 404);
    }),

    it('a cover and its room are made once, and again when the file has another picture', async ({ call, member, send, home, dir, process: server, gone }) => {
      const ada = await member('Ada'), me = call.as(ada), song = { ...OK, title: 'Airbag', trackNumber: 1 }, file = path.join(dir, 'Radiohead/OK Computer (1997)/01 Airbag.wav');
      const { data } = await send(ada, 'a.wav', await songFile({ ...song, cover: true })), { data: { album } } = await me('/api/shelf', post({ id: data.id }));
      const cover = async (ask = me) => { const r = await ask(album.art); return r.status === 200 ? r.data : r.status; }, room = async (ask = me) => (await ask('/api/home')).data.own.added[0].room;
      const pictures = async () => (await fs.readdir(path.join(home, 'Pictures'), { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => path.join(f.parentPath, f.name));
      const blue = await cover(), [kept] = await pictures();
      assert.equal(Buffer.compare(await cover(), blue), 0);
      assert.equal(Buffer.compare(await fs.readFile(kept), blue), 0, 'it is kept as it is sent');
      await fs.writeFile(kept, '');
      assert.equal(Buffer.compare(await cover(), blue), 0, 'half a picture, from when the power went, is none');

      await fs.writeFile(file, await songFile({ ...song, cover: '#c22' }));
      const red = await cover(), { dominant } = await sharp(red).stats();
      assert.ok(dominant.r > 150 && dominant.b < 80, 'the new one is there at once');
      await new Promise((ok) => setTimeout(ok, 3100));
      await me('/api/store/front'); // looks at the folder
      const now = await room();
      assert.match(now, /^#[a-f]/); assert.notEqual(now, album.room);

      // it is written down a moment later
      const db = new DatabaseSync(path.join(home, 'fetched.sqlite')), written = () => JSON.parse(db.prepare('SELECT body FROM songs').get().body).room;
      for (const end = Date.now() + 15_000; written() !== now && Date.now() < end;) await new Promise((ok) => setTimeout(ok, 50));
      assert.equal(written(), now); db.close();
      server.kill(); await gone;
      const s = await stack({ SEEDEE_HOME: home });
      try {
        assert.equal(await room(s.call.as(ada)), now, 'also after the next start');
        await fs.rm(file);
        assert.ok(await cover(s.call.as(ada)) >= 400, 'no picture of a file that is gone');
      } finally { await s.close(); }
    }),

    it('a cover is new at once, even from a program that keeps the size and the date of the file', async ({ call, member, send, dir }) => {
      const ada = await member('Ada'), me = call.as(ada), song = { ...OK, title: 'Airbag', trackNumber: 1 }, file = path.join(dir, 'Radiohead/OK Computer (1997)/01 Airbag.wav');
      const both = await Promise.all(['#22c', '#c22'].map((cover) => songFile({ ...song, cover }))), most = Math.max(...both.map((b) => b.length)), [blue, red] = both.map((b) => Buffer.concat([b, Buffer.alloc(most - b.length)]));
      const { data } = await send(ada, 'a.wav', blue), { data: { album } } = await me('/api/shelf', post({ id: data.id })), day = new Date('2025-01-01');
      const write = async (b) => { await fs.writeFile(file, b); await fs.utimes(file, day, day); const { size, mtimeMs } = await fs.stat(file); return [size, mtimeMs]; };
      const colour = async () => { const { r, b } = (await sharp((await me(album.art)).data).stats()).dominant; return r > b ? 'red' : 'blue'; };
      const was = await write(blue); assert.equal(await colour(), 'blue');
      assert.deepEqual(await write(red), was); assert.equal(await colour(), 'red');
    }),

    it('a cover comes half as large for the shelf, is made once, and is another one when the file has another picture', async ({ call, member, send, home, dir }) => {
      const ada = await member('Ada'), me = call.as(ada), song = { ...OK, title: 'Airbag', trackNumber: 1, size: 1500 }, file = path.join(dir, 'Radiohead/OK Computer (1997)/01 Airbag.wav');
      const { data } = await send(ada, 'a.wav', await songFile({ ...song, cover: true })), { data: { album } } = await me('/api/shelf', post({ id: data.id }));
      const wide = async (at) => { const { data } = await me(at), { width, height, format } = await sharp(data).metadata(), { r, b } = (await sharp(data).stats()).dominant; return [width, height, format, r > b ? 'red' : 'blue']; };
      const kept = async () => (await fs.readdir(path.join(home, 'Pictures'), { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).length;
      assert.deepEqual(await wide(`${album.art}&half`), [600, 600, 'jpeg', 'blue']); assert.equal(await kept(), 2, 'with the whole one it was made from');
      assert.deepEqual(await wide(album.art), [1200, 1200, 'jpeg', 'blue']); await wide(`${album.art}&half`); assert.equal(await kept(), 2);
      await fs.writeFile(file, await songFile({ ...song, cover: '#c22' }));
      assert.deepEqual(await wide(`${album.art}&half`), [600, 600, 'jpeg', 'red']);
      await fs.writeFile(file, await songFile({ ...song, cover: true, size: 300 })); const small = (await me(album.art)).data;
      assert.equal(Buffer.compare((await me(`${album.art}&half`)).data, small), 0, 'a small one goes out as it is');
      await fs.rm(file); assert.ok((await me(`${album.art}&half`)).status >= 400);
    }),

    it('when no picture can be kept, covers are there all the same', async ({ call, member, send, home }) => {
      const ada = await member('Ada'), me = call.as(ada);
      await fs.writeFile(path.join(home, 'Pictures'), 'in the way');
      const { data } = await send(ada, 'a.wav', await songFile({ ...OK, title: 'Airbag', trackNumber: 1, cover: true })), { data: { album } } = await me('/api/shelf', post({ id: data.id }));
      assert.deepEqual([(await me(album.art)).status, (await me(`${album.art}&half`)).status], [200, 200]);
    }),
  ]);
});
