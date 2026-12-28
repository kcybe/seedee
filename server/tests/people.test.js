import './empty_home.js';
import assert from 'node:assert/strict';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import sharp from 'sharp';
import { NAMELESS } from '../app/services/ids.js';
import { stack } from './stack.js';

const post = (body) => ({ method: 'POST', body }), patch = (body) => ({ method: 'PATCH', body }), put = (body) => ({ method: 'PUT', body }), del = { method: 'DELETE' };
const day = () => new Date(Date.now() - 4 * 36e5).toISOString().slice(0, 10);
const AIRBAG = { disc: 'MPREb_okcomp', song: 'airbag00000' }, HUMBLE = { disc: 'MPREb_damnce', song: 'humble00000' };
const ROOM = { v: 1, look: 'studio', shell: 'loft', board: { place: 'left', tint: 'oak' }, things: [{ is: 'armchair', at: [3, 4], turn: 1, tint: 'cognac' }], wall: [{ is: 'frame', at: [10, 12], disc: 'MPREb_okcomp' }], ledge: ['kid-a'] };
const db = (home, job) => { const d = new DatabaseSync(path.join(home, 'seedee.sqlite')); try { return job(d); } finally { d.close(); } };
const change = (who, body) => who('/api/profile', patch(body)), seen = (who, more) => change(who, { seen: true, ...more });
const page = (who, handle) => who(`/api/people/${encodeURIComponent(handle)}`), find = async (who, q) => (await who(`/api/people?q=${encodeURIComponent(q)}`)).data;
const GONE = [404, { error: 'There is nobody here by that name' }], answer = ({ status, data }) => [status, data];

test('people on a server', { concurrency: 5 }, async (t) => {
  const it = (name, job, env) => t.test(name, { timeout: 40_000 }, async () => {
    const s = await stack(env);
    const people = async (...names) => { const all = []; for (const n of names) { const p = await s.member(n); all.push(Object.assign(s.call.as(p), { pass: p })); } return all; };
    const send = async (who, body, headers) => { const r = await fetch(`${s.url}/api/profile/picture`, { method: 'PUT', body, duplex: 'half', headers: { authorization: `Bearer ${who.pass.token}`, 'content-type': 'application/octet-stream', ...headers } }); return { status: r.status, data: await r.json() }; };
    try { await job({ ...s, people, send }); } finally { await s.close(); }
  });
  await Promise.all([
    it('a handle says nothing until others can find them, and then it is made from the name', async ({ call, member, home }) => {
      const handle = async (name) => { const who = call.as(await member(name)), { handle: before } = (await who('/api/home')).data.user; assert.match(before, NAMELESS); return (await seen(who)).data.handle; };
      const all = []; for (const n of ['Nora Lind', 'nora  LÍND', 'Søren Åberg', 'Bo', 'Admin', 'מיכל', '宇多田', 'A very long name that goes on. and on']) all.push(await handle(n));
      assert.deepEqual(all, ['nora.lind', 'nora.lind2', 'soren.aberg', 'bo.listener', 'admin2', 'listener2', 'listener3', 'a.very.long.name.that.go']);
      // a name that makes one which would be taken for nobody's gets another, and keeps that
      const like = call.as(await member('Listener 0123abcd')), { handle: got } = (await seen(like)).data; assert.doesNotMatch(got, NAMELESS); await change(like, { seen: false }); assert.equal((await seen(like)).data.handle, got);
      // an account that is older than all this gets one when it is first asked for
      const old = await member('Older'); db(home, (d) => d.exec('DELETE FROM profiles WHERE seen = 0'));
      const me = call.as(old), homes = await Promise.all([me('/api/home'), me('/api/home')]);
      assert.deepEqual(homes.map((h) => [NAMELESS.test(h.data.user.handle), h.data.user.picture]), Array(2).fill([true, null])); assert.equal(homes[0].data.user.handle, homes[1].data.user.handle);
      // it stays when they hide again, and one they chose isn't taken from them
      assert.deepEqual([(await seen(me)).data.handle, (await change(me, { seen: false })).data.handle, (await change(me, { handle: 'elder' })).data.handle, (await seen(me)).data.handle], ['older', 'older', 'elder', 'elder']);
      const both = call.as(await member('Both')); assert.equal((await seen(both, { handle: 'at.once' })).data.handle, 'at.once');
    }),

    it('nobody is found before they say so, and until then they answer like nobody', async ({ call, people }) => {
      const [ada, nora] = await people('Ada', 'Nora Lind');
      const { handle } = (await nora('/api/home')).data.user, mine = await page(nora, handle);
      assert.equal(mine.status, 200);
      const { since, ...rest } = mine.data;
      const joined = new Date((await nora('/api/home')).data.user.since);
      assert.deepEqual([since, rest], [Date.UTC(joined.getUTCFullYear(), joined.getUTCMonth()), { handle, name: 'Nora Lind', line: '', picture: null, discs: 1, me: true, seen: false, room: null, shelf: rest.shelf, burned: [] }]);
      assert.deepEqual(rest.shelf.map((d) => [d.slug, d.title, d.tracks]), [['kid-a', 'Kid A', undefined]]);
      assert.deepEqual([answer(await page(ada, handle)), answer(await page(ada, 'nobody.here')), (await ada('/api/home')).data.others], [GONE, GONE, false]);
      assert.deepEqual(await find(ada, 'nora'), { people: [], burned: [] });
      const shown = (await seen(nora, { line: ' Mostly\n quiet   records ' })).data;
      assert.deepEqual(shown, { handle: 'nora.lind', name: 'Nora Lind', line: 'Mostly quiet records', picture: null, discs: 1, seen: true });
      const { status, data } = await page(ada, '@NORA.lind');
      assert.deepEqual([status, data.me, data.seen, data.line], [200, false, true, 'Mostly quiet records']);
      assert.deepEqual((await find(ada, 'nora')).people, [{ handle: 'nora.lind', name: 'Nora Lind', line: 'Mostly quiet records', picture: null, discs: 1 }]);
      assert.ok(!/@example|email|preferences/.test(JSON.stringify(data)));
      await change(nora, { seen: false });
      assert.deepEqual([answer(await page(ada, 'nora.lind')), (await find(ada, 'nora')).people], [GONE, []], 'and gone again');
      for (const [to, how] of [['/api/people?q=nora'], ['/api/people/nora.lind'], ['/api/profile', patch({ seen: true })], ['/api/profile/room', put(ROOM)], ['/api/profile/picture', del], ['/api/portrait/x']]) assert.equal((await call(to, how)).status, 401, to);
    }),

    it('the search goes by the handle, how it begins and the words of the name', async ({ people }) => {
      const [ada, nora, lind, norah, soren, hikaru, hidden] = await people('Ada', 'Nora Lind', 'Lind Berg', 'Norah Okafor', 'Søren Lindgård', '宇多田ヒカル', 'Nora Hidden');
      await Promise.all([[nora, 'lullaby'], [lind, 'nora'], [norah, 'nora_o'], [soren, 'soren'], [hikaru, 'hikki']].map(([who, handle]) => seen(who, { handle })));
      const names = async (q) => (await find(ada, q)).people.map((p) => p.name);
      assert.deepEqual(await names('Nora'), ['Lind Berg', 'Norah Okafor', 'Nora Lind']);
      assert.deepEqual([await names('@nora_'), await names('LIND n'), await names('lindgard'), await names('søren'), await names('ヒカル'), await names('ora'), await names('.'), await names('')], [['Norah Okafor', 'Nora Lind'], ['Nora Lind'], ['Søren Lindgård'], ['Søren Lindgård'], ['宇多田ヒカル'], [], [], []]);
      assert.deepEqual((await find(hidden, 'hidden')).people, [], 'who hides doesn’t find themselves either');
      assert.deepEqual([(await ada('/api/home')).data.others], [true]);
    }),
    it('at most twenty of them, and nobody is asked for where there is nobody', async ({ people, home }) => {
      const [ada] = await people('Ada');
      assert.equal((await ada('/api/home')).data.others, false);
      db(home, (d) => { for (let i = 10; i < 40; i++) { d.prepare("INSERT INTO users (id, name, email, password, created_at) VALUES (?, 'Many', ?, 'x', '2026-01-01')").run(i, `m${i}@example.com`); d.prepare('INSERT INTO profiles (user_id, handle, seen) VALUES (?, ?, 1)').run(i, `many${i}`); } });
      assert.equal((await find(ada, 'many')).people.length, 20);
    }),

    it('a handle is one of a kind, and trying them finds nobody who hides and never chose one', async ({ people }) => {
      const [ada, nora, eve] = await people('Ada', 'Nora', 'Eve'); await seen(nora); await seen(ada);
      assert.equal((await change(ada, { handle: 'eve' })).status, 200); assert.equal((await seen(eve)).data.handle, 'eve2'); await change(ada, { handle: 'ada' });
      const unnamed = await change(ada, { handle: 'listener.0123abcd' }); assert.equal(unnamed.status, 409, 'that would be taken for nobody’s');
      const taken = await change(ada, { handle: 'NORA' }), kept = await change(ada, { handle: 'admin' });
      assert.deepEqual([answer(taken), answer(kept)], [[409, { error: '@nora can’t be had. Try another one.' }], [409, { error: '@admin can’t be had. Try another one.' }]]);
      for (const handle of ['ab', 'x'.repeat(25), 'a b c', 'nöra', '.ada', 'ada.', 'a..da', '___', 'a/b/c', '']) assert.equal((await change(ada, { handle })).status, 422, handle);
      assert.equal((await change(ada, { handle: ' @Ada_Lo.1 ' })).data.handle, 'ada_lo.1');
      assert.deepEqual([(await change(ada, { handle: 'ada_lo.1' })).status, (await ada('/api/home')).data.user.handle], [200, 'ada_lo.1'], 'one’s own is no trouble');
      assert.equal((await change(nora, { handle: 'ada' })).status, 200, 'the one before is free');
      const both = await Promise.all([change(ada, { handle: 'same' }), change(nora, { handle: 'same' })]);
      assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
      assert.equal((await change(ada, { line: 'x'.repeat(160) })).status, 200);
      for (const body of [{ line: 'x'.repeat(161) }, { line: 7 }, { seen: 'yes' }, { burned: ['kid-a'] }, { burned: 'x' }]) assert.equal((await change(ada, body)).status, 422, JSON.stringify(body));
      assert.equal((await ada('/api/home')).data.user.name, 'Ada');
      const many = Array.from({ length: 51 }, (_, i) => `burn:${day()}:${String(i).padStart(12, '0')}`);
      assert.deepEqual([(await change(ada, { burned: many.slice(1) })).status, answer(await change(ada, { burned: many }))], [200, [422, { error: 'A profile has room for 50 burned discs. Take one off first.' }]]);
    }),

    it('a profile has the records somebody has, and never what tells what they listen to', async ({ people, home }) => {
      const [ada, nora] = await people('Ada', 'Nora');
      await nora('/api/shelf', post({ id: 'MPREb_okcomp' })); await nora('/api/shelf/MPREb_okcomp', patch({ favourite: true }));
      await nora('/api/loved', post(AIRBAG)); await nora('/api/discs', post({ name: 'Secret', from: HUMBLE, day: day() }));
      const user = Number((await nora('/api/home')).data.user.id), mix = `mix:${day()}:${'a'.repeat(12)}`;
      db(home, (d) => { d.prepare('INSERT INTO records VALUES (?, ?, 1)').run(mix, JSON.stringify({ id: mix, title: 'Daily Mix 1', artist: 'Radiohead', kind: 'Mix', link: '', art: null, room: '#e2573f', tracks: [] })); d.prepare('INSERT INTO collection (user_id, disc, at) VALUES (?, ?, 1)').run(user, mix); });
      await seen(nora);
      const { data } = await page(ada, 'nora');
      assert.deepEqual([data.discs, data.shelf.map((d) => d.title), data.burned], [2, ['Kid A', 'OK Computer'], []]);
      assert.deepEqual(Object.keys(data.shelf[1]).sort(), ['art', 'artist', 'id', 'lead', 'room', 'title', 'year']);
      assert.match(data.shelf[1].art, /^\/api\/img\?/);
      assert.ok(!/Secret|Daily|Loved|loved|favourite|heard/.test(JSON.stringify(data)));
      assert.deepEqual((await find(ada, 'nora')).people[0].discs, 2);
      assert.deepEqual((await find(ada, 'secret')).burned, []);
    }),

    it('a room tells others of no disc that isn’t on the page', async ({ people }) => {
      const [ada, nora] = await people('Ada', 'Nora'), burn = async (name, from) => (await nora('/api/discs', post({ name, from, day: day() }))).data.id;
      const shown = await burn('Road songs', AIRBAG), secret = await burn('Secret', HUMBLE), frame = (disc, x) => ({ is: 'frame', at: [x, 12], disc });
      const room = { ...ROOM, wall: [frame(secret, 5), frame(shown, 10), frame('loved:1', 15), frame('MPREb_okcomp', 20), { is: 'poster', at: [25, 12] }], ledge: [secret, 'kid-a', shown, `mix:${day()}:${'a'.repeat(12)}`] };
      await seen(nora, { burned: [shown] }); assert.equal((await nora('/api/profile/room', put(room))).status, 200);
      const theirs = (await page(ada, 'nora')).data.room;
      assert.deepEqual([theirs.ledge, theirs.wall.map((t) => t.disc), theirs.wall.map((t) => t.at[0])], [['kid-a', shown], [null, shown, null, null, undefined], [5, 10, 15, 20, 25]], 'the frames stay, and are empty');
      assert.deepEqual((await page(nora, 'nora')).data.room, room, 'one’s own is as it was');
      await change(nora, { burned: [] }); assert.deepEqual((await page(ada, 'nora')).data.room.ledge, ['kid-a']);
      // nor where only a newer app would write one
      await nora('/api/profile/room', put({ ...ROOM, wall: [], things: [{ is: 'stand', at: [1, 1], disc: 'MPREb_okcomp', holds: [secret, 'kid-a'] }], more: { discs: ['loved:1', 'yt:airbag00000', 'rain'] } }));
      const newer = (await page(ada, 'nora')).data.room; assert.deepEqual([newer.things, newer.more], [[{ is: 'stand', at: [1, 1], disc: null, holds: [null, 'kid-a'] }], { discs: [null, null, 'rain'] }]);
      const side = (disc) => ({ is: 'frame', side: 'left', exact: [9, 14], tint: 'oak', disc }); await nora('/api/profile/room', put({ ...ROOM, more: [side('blue-hour'), side('kid-a'), side(null)] }));
      assert.deepEqual((await page(ada, 'nora')).data.room.more, [side(null), side('kid-a'), side(null)], 'nor one that came with the app and is gone from the page, on whichever wall');
    }),

    it('burned discs are shown one by one, and can be played, found and taken songs from', async ({ people }) => {
      const [ada, nora] = await people('Ada', 'Nora'), burn = async (who, name, from) => (await who('/api/discs', post({ name, from, day: day() }))).data.id;
      const one = await burn(nora, 'Road songs', AIRBAG), two = await burn(nora, 'Rain', HUMBLE), secret = await burn(nora, 'Road secrets', HUMBLE), theirs = await burn(ada, 'Road of Ada', AIRBAG);
      const album = (who, id) => who(`/api/store/album/${encodeURIComponent(id)}`);
      await change(nora, { burned: [two, one, theirs] });
      assert.deepEqual([(await album(ada, one)).status, (await find(ada, 'road')).burned], [404, []], 'not while the profile hides');
      await seen(nora);
      const { data } = await page(ada, 'nora');
      assert.deepEqual(data.burned.map((d) => [d.title, d.tracks[0].title, d.of]), [['Rain', 'HUMBLE.', { handle: 'nora', name: 'Nora' }], ['Road songs', 'Airbag', { handle: 'nora', name: 'Nora' }]]);
      assert.deepEqual((await page(nora, 'nora')).data.burned.map((d) => d.of), [undefined, undefined]);
      const found = (await find(ada, 'road')).burned;
      assert.deepEqual(found.map((d) => [d.id, d.title, d.kind, d.of.name, d.tracks]), [[one, 'Road songs', 'Mix', 'Nora', undefined]]);
      assert.deepEqual([(await find(ada, 'radioh')).burned.length, (await find(nora, 'road')).burned.length], [1, 0], 'by who is on it too, and one’s own are on the shelf');
      const got = await album(ada, one);
      assert.deepEqual([got.status, got.data.of.handle, got.data.at], [200, 'nora', undefined]);
      assert.equal((await album(ada, secret)).status, 404);
      // a song of it can go on a disc of one's own and be loved, but the disc is still nora’s
      const { data: mine } = await ada('/api/discs', post({ name: 'Mine', from: { disc: one, song: 'airbag00000' }, day: day() }));
      assert.deepEqual([mine.tracks[0].on.id, mine.of], ['MPREb_okcomp', undefined]);
      assert.equal((await ada('/api/loved', post({ disc: one, song: 'airbag00000' }))).status, 200);
      for (const [to, how] of [[`/api/discs/${encodeURIComponent(one)}`, patch({ title: 'x' })], [`/api/discs/${encodeURIComponent(one)}/songs`, post(HUMBLE)], [`/api/discs/${encodeURIComponent(one)}/songs/airbag00000`, del]]) assert.equal((await ada(to, how)).status, 404, to);
      assert.equal((await ada('/api/shelf', post({ id: one }))).status, 400);
      await change(nora, { burned: [one] }); assert.deepEqual((await page(ada, 'nora')).data.burned.map((d) => d.title), ['Road songs']);
      await nora(`/api/shelf/${encodeURIComponent(one)}`, del); assert.deepEqual((await page(ada, 'nora')).data.burned, [], 'thrown away, it is gone from there too');
    }),

    it('a room is looked at from outside only, and kept as it was sent', async ({ people }) => {
      const [ada, nora] = await people('Ada', 'Nora'), furnish = (o) => nora('/api/profile/room', put(o));
      await seen(nora);
      const newer = { ...ROOM, v: 2, finish: { wall: ['brick', '#aabbcc'] }, weather: 'rain', things: [...ROOM.things, { is: 'something.from.tomorrow', at: [1, 1], glow: true }] };
      assert.deepEqual(answer(await furnish(newer)), [200, { ok: true }]);
      await nora('/api/shelf', post({ id: 'MPREb_okcomp' }));
      assert.deepEqual((await page(ada, 'nora')).data.room, newer);
      let deep = {}; for (let i = 0; i < 1000; i++) deep = { deep };
      for (const bad of [{}, [], { ...ROOM, v: 'x' }, { ...ROOM, things: {} }, { ...ROOM, things: [{ is: 'x' }] }, { ...ROOM, things: [null] }, { ...ROOM, wall: [{ is: 'x', at: [1, 1e9] }] }, { ...ROOM, ledge: [7] }, { ...ROOM, board: null }, { ...ROOM, look: 'x'.repeat(401) }, { ...ROOM, more: deep }]) assert.equal((await furnish(bad)).status, 422, JSON.stringify(bad).slice(0, 80));
      assert.equal((await furnish({ ...ROOM, things: Array(400).fill(ROOM.things[0]) })).status, 413);
      assert.equal((await furnish({ ...ROOM, more: 'x'.repeat(70_000) })).status, 413);
      assert.deepEqual((await page(ada, 'nora')).data.room, newer, 'what was there stays');
    }),

    it('whoever starts in their room gets it with their shelf, and nobody else does', async ({ call, member }) => {
      const me = call.as(await member('Ada')), other = call.as(await member('Bo')), home = async (who) => (await who('/api/home')).data, start = (startInRoom) => me('/api/account/preferences', patch({ startInRoom })).then((r) => r.status);
      assert.ok(!('room' in await home(me))); assert.equal(await start(true), 200); assert.equal((await home(me)).user.preferences.startInRoom, true); assert.equal((await home(me)).room, null, 'nothing is furnished yet');
      assert.equal((await me('/api/profile/room', put(ROOM))).status, 200); assert.deepEqual((await home(me)).room, ROOM); assert.ok(!('room' in await home(other)));
      assert.equal(await start(false), 200); assert.ok(!('room' in await home(me))); assert.equal((await home(me)).user.preferences.startInRoom, false, 'a no is kept, so that nobody asks again');
      assert.equal(await start(null), 200); assert.equal(await start('yes'), 422);
    }),
    it('a picture is drawn anew, and only seen where its owner is', async ({ url, call, people, send }) => {
      const [ada, nora] = await people('Ada', 'Nora');
      const photo = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#c22' } }).withExif({ IFD0: { Copyright: 'Somebody Secret' }, IFD3: { GPSLatitude: '51/1 30/1 0/1' } }).jpeg().toBuffer();
      assert.ok(photo.includes('Secret'));
      const { status, data } = await send(nora, photo);
      assert.equal(status, 200); assert.match(data.picture, /^\/api\/portrait\/[0-9a-f]{32}$/);
      assert.equal((await nora('/api/home')).data.user.picture, data.picture);
      const get = (who, at = data.picture) => fetch(`${url}${at}?key=${who.pass.key}`);
      assert.deepEqual([(await get(ada)).status, (await get(nora)).status, (await call(data.picture)).status, (await nora(data.picture)).status], [404, 200, 401, 200], 'nora hides');
      await seen(nora);
      const got = await get(ada), body = Buffer.from(await got.arrayBuffer()), about = await sharp(body).metadata();
      assert.deepEqual([got.status, got.headers.get('content-type'), about.format, about.width, about.height, about.exif, about.icc, about.xmp, body.includes('Secret')], [200, 'image/webp', 'webp', 512, 512, undefined, undefined, undefined, false]);
      assert.equal((await find(ada, 'nora')).people[0].picture, data.picture);
      // a new one has a new address, and the one before is gone
      const next = (await send(nora, await sharp(photo).png().toBuffer())).data.picture;
      assert.notEqual(next, data.picture); assert.deepEqual([(await get(ada)).status, (await get(ada, next)).status], [404, 200]);
      assert.equal((await send(nora, await sharp(photo).webp().toBuffer())).status, 200);
      const none = await nora('/api/profile/picture', del); assert.deepEqual([none.status, none.data.picture], [200, null]);
    }),
    it('what isn’t a picture is refused, and so is one that is enormous once it is unpacked', async ({ people, send }) => {
      const [ada] = await people('Ada'), red = { create: { width: 60, height: 60, channels: 3, background: '#c22' } }, jpeg = await sharp({ create: { ...red.create, width: 1200, height: 1200, noise: { type: 'gaussian', mean: 120, sigma: 60 } } }).jpeg().toBuffer();
      // a PNG of a few kilobytes that says how large it is, and is
      const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
      const bomb = (w, h) => { const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 1; return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.alloc((Math.ceil(w / 8) + 1) * h))), chunk('IEND', Buffer.alloc(0))]); };
      const bad = {
        nothing: Buffer.alloc(0), text: Buffer.from('<script>alert(1)</script>'), svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script/></svg>'),
        gif: await sharp(red).gif().toBuffer(), tiff: await sharp(red).tiff().toBuffer(), 'only the first bytes of a JPEG': Buffer.concat([jpeg.subarray(0, 3), Buffer.from('<html>'.repeat(50))]), 'half a JPEG': jpeg.subarray(0, jpeg.length / 2), 'a PNG called one': Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(200)]), 'a RIFF that is a sound': Buffer.concat([Buffer.from('RIFF\0\0\0\0WAVEfmt '), Buffer.alloc(100)]),
      };
      for (const [name, body] of Object.entries(bad)) { const r = await send(ada, body); assert.deepEqual([r.status, r.data.error], [415, 'That picture can’t be read. Try a JPEG, PNG or WebP.'], name); }
      const huge = bomb(16_000, 16_000), long = bomb(8, 60_000); assert.ok(huge.length < 60_000);
      for (const body of [huge, long]) assert.deepEqual((await send(ada, body)).status, 413);
      assert.equal((await send(ada, Buffer.alloc((8 << 20) + 1, 1))).data.error, 'That picture is too large. It can have 8 MB.');
      const more = new ReadableStream({ start(c) { for (let i = 0; i < 9; i++) c.enqueue(new Uint8Array(1 << 20)); c.close(); } });
      assert.equal((await send(ada, more)).status, 413, 'nor when it doesn’t say beforehand how much it is');
      assert.equal((await ada('/api/profile/picture', put({ a: 1 }))).status, 415, 'and JSON is none');
      assert.equal((await ada('/api/home')).data.user.picture, null);
    }),

    it('an account that is deleted takes its profile with it', async ({ people, send, home }) => {
      const [ada, nora] = await people('Ada', 'Nora'), rows = () => db(home, (d) => ['profiles', 'portraits'].map((name) => d.prepare(`SELECT count(*) n FROM ${name}`).get().n));
      for (const who of [ada, nora]) { await seen(who); await who('/api/profile/room', put(ROOM)); await send(who, await sharp({ create: { width: 9, height: 9, channels: 4, background: '#0000' } }).png().toBuffer()); }
      const { picture } = (await page(ada, 'nora')).data; assert.deepEqual(await rows(), [2, 2]);
      assert.equal((await nora('/api/account/delete', post({ password: 'correct horse' }))).status, 200);
      assert.deepEqual([await rows(), answer(await page(ada, 'nora')), (await ada(picture)).status, (await ada('/api/home')).data.others], [[1, 1], GONE, 404, false]);
      assert.equal((await change(ada, { handle: 'nora' })).status, 200);
    }),
  ]);
});
