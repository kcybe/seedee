import './empty_home.js';
import assert from 'node:assert/strict';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import test from 'node:test';
import { brotliDecompressSync, gunzipSync, zstdDecompressSync } from 'node:zlib';
import sharp from 'sharp';
import { stack } from './stack.js';
import { RADIOHEAD, SONG } from './youtube.js';

const KID_A = 'NUnXxh5U25Y', OTHER = 'airbag00000';
const post = (body, more) => ({ method: 'POST', body, ...more });

test('the server', { concurrency: 6 }, async (t) => {
  const it = (name, job, env) => t.test(name, { timeout: 30_000 }, async () => { const s = await stack(env); try { await job(s); } finally { await s.close(); } });
  await Promise.all([
    it('the first account owns the server, and decides whether there are more', async ({ call }) => {
      const b = { name: 'B', email: 'b@example.com', password: 'correct horse' };
      assert.deepEqual((({ fresh, signups }) => ({ fresh, signups }))((await call('/api/server')).data), { fresh: true, signups: true });
      const first = (await call('/api/sign-up', post({ name: ' Ada ', email: 'Ada@Example.com', password: 'correct horse' }))).data, ada = call.as(first);
      const home = (await ada('/api/home')).data;
      assert.deepEqual([home.user.name, home.user.email, home.user.owner, home.own, home.closed], ['Ada', 'ada@example.com', true, { starters: ['kid-a'], added: [], favourites: [], played: {}, last: {} }, false]);
      assert.deepEqual((({ fresh, signups }) => ({ fresh, signups }))((await call('/api/server')).data), { fresh: false, signups: false });
      assert.equal((await call('/api/sign-up', post(b))).status, 403);
      assert.equal((await ada('/api/server', { method: 'PATCH', body: { signups: true } })).status, 200);
      const second = await call('/api/sign-up', post(b));
      assert.equal(second.status, 201);
      assert.equal((await call('/api/sign-up', post(b))).status, 409);
      const bee = call.as(second.data);
      assert.equal((await bee('/api/home')).data.user.owner, false);
      assert.equal((await bee('/api/server', { method: 'PATCH', body: { signups: false } })).status, 403);
      assert.equal((await ada('/api/account/delete', post({ password: 'correct horse' }))).status, 409, 'others still live here');
    }),

    it('two first accounts at once make one owner', async ({ call }) => {
      const all = await Promise.all([1, 2, 3, 4].map((n) => call('/api/sign-up', post({ name: `N${n}`, email: `n${n}@example.com`, password: 'correct horse' }))));
      const homes = await Promise.all(all.filter((r) => r.status === 201).map((r) => call.as(r.data)('/api/home')));
      assert.equal(homes.filter((h) => h.data.user.owner).length, 1);
    }),

    it('a stranger gets the starter disc and nothing more', async ({ call, member }) => {
      assert.equal((await call('/api/store/front')).status, 200, 'whoever sets it up may look around');
      await member();
      for (const at of ['/api/store/front', '/api/store/search?q=radiohead', '/api/store/album/MPREb_okcomp', `/api/stream/${OTHER}?preload`, '/api/img?u=https://i.ytimg.com/a.jpg', '/api/face?name=Radiohead', '/api/art?artist=Daft+Punk&title=Discovery', '/api/match?artist=Daft+Punk&title=Aerodynamic']) assert.equal((await call(at)).status, 401, at);
      const { data } = await call('/api/home');
      assert.deepEqual([data.user, data.own, data.closed], [null, null, true]);
      assert.notEqual((await call(`/api/stream/${KID_A}?preload`)).status, 401);
      assert.equal((await call('/api/art?artist=Radiohead&title=Kid+A')).status, 200);
      assert.equal((await call('/api/match?artist=Radiohead&title=Idioteque')).status, 200);
      for (const [at, how] of [['/api/shelf', post({ id: 'MPREb_okcomp' })], ['/api/shelf/kid-a', { method: 'DELETE' }], ['/api/account', { method: 'PATCH', body: { name: 'x' } }], ['/api/sign-out', post({})]]) assert.equal((await call(at, how)).status, 401, at);
    }),

    it('collections are kept apart', async ({ call, member }) => {
      const [ada, bob] = [await member('Ada'), await member('Bob')].map((p) => call.as(p));
      const added = await ada('/api/shelf', post({ id: 'MPREb_okcomp', title: 'Something else', artist: 'Me' }));
      assert.deepEqual([added.status, added.data.album.title, added.data.album.artist, added.data.album.tracks.length], [200, 'OK Computer', 'Radiohead', 2], 'its name comes from YouTube, not from who adds it');
      assert.match(added.data.album.room, /^#[a-d]/, 'its red cover makes a red room');
      assert.deepEqual((await ada('/api/home')).data.own.added.map((a) => a.title), ['OK Computer']);
      assert.deepEqual((await bob('/api/home')).data.own.added, []);
      await bob('/api/shelf/MPREb_okcomp', { method: 'DELETE' });
      assert.equal((await ada('/api/home')).data.own.added.length, 1, 'nobody removes a disc of somebody else');
      await ada('/api/shelf/kid-a', { method: 'DELETE' }); await ada('/api/shelf/MPREb_okcomp', { method: 'DELETE' });
      assert.deepEqual((await ada('/api/home')).data.own, { starters: [], added: [], favourites: [], played: {}, last: {} });
      assert.deepEqual((await bob('/api/home')).data.own.starters, ['kid-a']);
      assert.deepEqual([(await ada('/api/shelf', post({ id: '../x' }))).data.error, (await ada('/api/shelf', post({ id: 'MPREb_silent' }))).data.error, (await ada('/api/shelf', post({}))).status], ['That is not a record', 'This one has no tracks to play', 400]);
    }),

    it('a heart is somebody’s own, the same on all their devices, and goes with the disc', async ({ call, member }) => {
      const [one, bob] = [await member('Ada'), call.as(await member('Bob'))], ada = call.as(one), phone = call.as((await call('/api/sign-in', post({ email: one.email, password: one.password }))).data);
      const love = (who, id, favourite) => who(`/api/shelf/${id}`, { method: 'PATCH', body: { favourite } }), loved = async (who) => (await who('/api/home')).data.own.favourites.sort();
      for (const who of [ada, bob]) await who('/api/shelf', post({ id: 'MPREb_okcomp' }));
      assert.deepEqual((await Promise.all([love(ada, 'kid-a', true), love(phone, 'MPREb_okcomp', true), love(phone, 'kid-a', true)])).map((r) => [r.status, r.data]), Array(3).fill([200, { ok: true }]), 'two devices at once');
      assert.deepEqual([await loved(ada), await loved(phone), await loved(bob)], [['MPREb_okcomp', 'kid-a'], ['MPREb_okcomp', 'kid-a'], []]);
      await love(bob, 'kid-a', true); await love(bob, 'MPREb_okcomp', false); await love(phone, 'kid-a', false);
      assert.deepEqual([await loved(ada), await loved(bob)], [['MPREb_okcomp'], ['kid-a']], 'nobody touches the hearts of somebody else');
      await ada('/api/shelf', post({ id: 'MPREb_okcomp' })); assert.deepEqual(await loved(ada), ['MPREb_okcomp'], 'adding it once more changes nothing');
      await ada('/api/shelf/MPREb_okcomp', { method: 'DELETE' }); const none = await love(phone, 'MPREb_okcomp', true);
      assert.deepEqual([none.status, none.data.error], [404, 'That disc isn’t on your shelf any more']);
      await ada('/api/shelf', post({ id: 'MPREb_okcomp' })); assert.deepEqual([await loved(ada), await loved(bob)], [[], ['kid-a']], 'it comes back without one');
      for (const favourite of ['yes', 1, null, undefined]) assert.equal((await love(ada, 'kid-a', favourite)).status, 422, String(favourite));
      assert.equal((await love(call, 'kid-a', true)).status, 401); assert.deepEqual(await loved(ada), []);
    }),

    it('what somebody chooses goes with them, and is theirs alone', async ({ call, member }) => {
      const ada = await member('Ada'), me = call.as(ada), bob = call.as(await member('Bob')), choose = (body) => me('/api/account/preferences', { method: 'PATCH', body });
      const chosen = async (who) => (await who('/api/home')).data.user.preferences;
      assert.deepEqual(await chosen(me), {});
      assert.deepEqual((await Promise.all([choose({ look: 'night' }), choose({ skipAi: true }), choose({ sounds: false })])).map((r) => r.status), [200, 200, 200]);
      assert.equal((await choose({ translateTo: 'he', password: 'x' })).status, 200);
      const phone = (await call('/api/sign-in', post({ email: ada.email, password: ada.password }))).data;
      assert.deepEqual(await chosen(call.as(phone)), { look: 'night', skipAi: true, sounds: false, translateTo: 'he' });
      assert.deepEqual(await chosen(bob), {});
      assert.deepEqual([(await choose({ skipAi: 'yes' })).status, (await choose({ sounds: 'no' })).status], [422, 422]);
      assert.equal((await call('/api/account/preferences', { method: 'PATCH', body: {} })).status, 401);
    }),

    it('passwords: wrong ones, too many, and a new one', async ({ call, member }) => {
      const ada = await member('Ada'), inn = (password) => call('/api/sign-in', post({ email: ada.email.toUpperCase(), password }));
      const phone = (await inn('correct horse')).data, me = call.as(ada);
      assert.equal((await call.as(phone)('/api/home')).data.user.name, 'Ada');
      assert.equal((await me('/api/account/password', post({ now: 'wrong', new: 'battery staple' }))).status, 400);
      assert.equal((await me('/api/account/password', post({ now: 'correct horse', new: 'short' }))).data.error, 'Use at least 8 characters for the new password');
      assert.equal((await me('/api/account/password', post({ now: 'correct horse', new: 'battery staple' }))).status, 200);
      assert.equal((await me('/api/home')).data.user.name, 'Ada', 'this device stays signed in');
      assert.equal((await call.as(phone)('/api/home')).data.user, null, 'the others are out');
      assert.equal((await call(`/api/img?u=https://i.ytimg.com/a.jpg&key=${phone.key}`)).status, 401, 'and so is their key');
      assert.equal((await inn('correct horse')).status, 400);
      assert.equal((await inn('battery staple')).status, 200);
      const wrong = []; for (let i = 0; i < 7; i++) wrong.push((await inn(`guess ${i}`)).status);
      assert.equal(wrong.at(-1), 429); assert.ok(wrong.filter((s) => s === 400).length <= 5);
      assert.equal((await inn('battery staple')).status, 429, 'also with the right one, for a while');
      assert.equal((await me('/api/account/delete', post({ password: 'battery staple' }))).status, 200);
      assert.equal((await me('/api/home')).data.user, null);
      assert.equal((await call('/api/server')).data.fresh, true);
    }),

    it('a whole cover comes half as large for the shelf, also without YouTube, and one of another size as it is', async ({ call, member, yt }) => {
      const me = call.as(await member()), at = (size) => `/api/img?u=${encodeURIComponent(`https://lh3.googleusercontent.com/x=w${size}-h${size}-l90-rj`)}`, wide = async (a) => (await sharp((await me(a)).data).metadata()).width;
      yt.large = true; assert.equal(await wide(`${at(1200)}&half`), 600); yt.down = true;
      assert.deepEqual([await wide(`${at(1200)}&half`), await wide(at(1200))], [600, 1200], 'and the whole one is there by then'); yt.down = false;
      assert.equal(await wide(`${at(1201)}&half`), 1201);
      for (const [u, status] of [['http://127.0.0.1/a=w1200-h1200', 400], ['https://evil-ytimg.com/a=w1200-h1200', 400]]) assert.equal((await me(`/api/img?half&u=${encodeURIComponent(u)}`)).status, status);
      assert.equal((await call(`${at(1200)}&half`)).status, 401);
    }),

    it('songs and pictures open with the key, and only those', async ({ call, member, yt, home }) => {
      const ada = await member(), key = `key=${ada.key}`, cover = `/api/img?u=${encodeURIComponent('https://i.ytimg.com/vi/x/hqdefault.jpg')}`;
      const got = await call(`${cover}&${key}`);
      assert.deepEqual([got.status, got.headers.get('content-type')], [200, 'image/jpeg']);
      assert.match(got.headers.get('cache-control'), /private.*immutable/);
      yt.down = true;
      assert.equal((await call(`${cover}&${key}`)).status, 200, 'it is kept, and there without YouTube');
      yt.down = false;
      assert.ok((await fs.readdir(path.join(home, 'Pictures'))).length > 0);
      const id = ada.key.split('.')[0];
      for (const bad of [`${id}.${'x'.repeat(43)}`, `99.${ada.key.split('.')[1]}`, id, '', `${ada.key}x`]) assert.equal((await call(`${cover}&key=${bad}`)).status, 401, bad);
      assert.equal((await call(`/api/store/front?${key}`)).status, 401, 'the key opens nothing else');
      assert.equal((await call(`/api/home?${key}`)).data.user, null);
      const me = call.as(ada);
      for (const [at, status] of [['/api/img?u=http://127.0.0.1/', 400], ['/api/img?u=https://evil-ytimg.com/a.jpg', 400], ['/api/img?u=https://a:b@i.ytimg.com/a.jpg', 400], ['/api/img', 400], ['/api/face', 400], ['/api/face?name=Nobody', 404], [`/api/face?id=${RADIOHEAD}`, 200], ['/api/match', 400], ['/api/nothing', 404], ['/', 404], ['/api/stream/short', 400], ['/api/art/tray?artist=a&title=b', 404], ['/api/art/toString?artist=a&title=b', 404]]) {
        const r = await me(at);
        assert.equal(r.status, status, at);
        if (status >= 400) { assert.ok(r.data.error, at); assert.equal(r.headers.get('cache-control'), 'no-store', at); }
      }
      await me('/api/sign-out', post({}));
      assert.equal((await call(`${cover}&${key}`)).status, 401, 'signing out closes it');
    }),

    it('songs play, whole or in part', async ({ call, member, yt }) => {
      const one = await call(`/api/stream/${KID_A}`);
      assert.deepEqual([one.status, one.headers.get('content-type'), Buffer.compare(one.data, SONG)], [200, 'audio/wav', 0], 'the starter disc plays for anybody');
      const { key, ...ada } = await member(), part = await call(`/api/stream/${OTHER}?key=${key}`, { headers: { range: 'bytes=100-199' } });
      assert.deepEqual([part.status, part.headers.get('content-range'), part.data.length], [206, `bytes 100-199/${SONG.length}`, 100]);
      assert.equal((await call.as(ada)(`/api/stream/${OTHER}?preload`)).status, 204);
      yt.refused.add('paranoid000');
      const none = await call(`/api/stream/paranoid000?key=${key}`);
      assert.ok(none.status >= 500 && none.data.error, String(none.status));
    }),

    it('other websites are kept out, the app gets in', async ({ url, call }) => {
      const from = (origin, how = {}) => fetch(`${url}/api/server`, { headers: { origin }, ...how });
      for (const origin of ['tauri://localhost', 'http://tauri.localhost', 'https://music.example.com', url]) { const r = await from(origin); assert.deepEqual([r.status, r.headers.get('access-control-allow-origin')], [200, origin], origin); }
      for (const origin of ['https://evil.example', 'null', 'http://localhost:3000', 'https://tauri.localhost.evil.example']) { const r = await from(origin); assert.deepEqual([r.status, r.headers.get('access-control-allow-origin')], [403, null], origin); }
      const turned = await call('/api/sign-up', post({ name: 'E', email: 'e@example.com', password: 'correct horse' }, { headers: { origin: 'https://evil.example' } }));
      assert.equal(turned.status, 403);
      assert.match(turned.data.error, /npm run dev.*SEEDEE_ORIGINS/, 'it says what to do');
      assert.ok(!turned.data.error.includes('evil'), 'and nothing of what it was told');
      const form = await fetch(`${url}/api/sign-up`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'name=E&email=e@example.com&password=correct+horse' });
      assert.equal(form.status, 422, 'a form on another page says nothing');
      assert.equal((await call('/api/server')).data.fresh, true);
      assert.equal((await call('/api/server')).headers.get('x-frame-options'), 'DENY');
      const ask = await fetch(`${url}/api/shelf`, { method: 'OPTIONS', headers: { origin: 'tauri://localhost', 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' } });
      assert.ok(ask.ok && /authorization/i.test(ask.headers.get('access-control-allow-headers')));
    }, { NODE_ENV: 'production', SEEDEE_ORIGINS: 'https://music.example.com' }),

    it('a long answer is packed for whoever is somewhere else', async ({ url, call, member }) => {
      const ada = await member('Ada'), me = call.as(ada);
      await me('/api/shelf', post({ id: 'MPREb_okcomp' }));
      await me('/api/account/preferences', { method: 'PATCH', body: { look: 'x'.repeat(400) } });
      for (let i = 0; i < 6; i++) assert.equal((await me('/api/discs', post({ name: `Disc ${i}`, from: { disc: 'MPREb_okcomp', song: 'airbag00000' } }))).status, 200);
      const plain = JSON.stringify((await me('/api/home')).data);
      const as = (headers, target = '/api/home') => new Promise((ok, no) => http.get(`${url}${target}`, { headers: { authorization: `Bearer ${ada.token}`, ...headers } }, async (r) => { const parts = []; for await (const b of r) parts.push(b); ok({ how: r.headers['content-encoding'], type: r.headers['content-type'], vary: r.headers.vary, body: Buffer.concat(parts), length: Number(r.headers['content-length']) }); }).on('error', no));
      const far = { host: 'music.example.com', 'accept-encoding': 'gzip, deflate' };
      for (const headers of [far, { ...far, host: '192.168.1.5:5190' }, { ...far, host: '127.0.0.1:5190', 'x-forwarded-for': '203.0.113.7' }]) {
        const r = await as(headers);
        assert.deepEqual([r.how, r.type, r.length], ['gzip', 'application/json; charset=utf-8', r.body.length]);
        assert.match(r.vary, /accept-encoding/i);
        assert.equal(gunzipSync(r.body).toString(), plain); assert.ok(r.body.length < plain.length / 2);
      }
      for (const [takes, how, open] of [['gzip, deflate, br', 'br', brotliDecompressSync], ['gzip, deflate, br, zstd', 'zstd', zstdDecompressSync], ['br;q=0, gzip', 'gzip', gunzipSync], ['gzip;q=1, zstd;q=0.1', 'gzip', gunzipSync], ['zstd;q=0.5, br;q=0.8, gzip;q=0.1', 'br', brotliDecompressSync], ['*', 'gzip', gunzipSync], ['identity, *;q=0.1', 'gzip', gunzipSync]]) {
        const r = await as({ ...far, 'accept-encoding': takes });
        assert.deepEqual([r.how, r.length, open(r.body).toString()], [how, r.body.length, plain]);
      }
      const others = [await as({ 'accept-encoding': 'gzip' }), await as({ ...far, 'accept-encoding': 'identity' }), await as({ ...far, 'accept-encoding': '*;q=0' }), await as({ ...far, 'accept-encoding': 'gzip;q=0, *' }), await as({ host: far.host })];
      for (const r of others) assert.deepEqual([r.how, r.body.toString()], [undefined, plain], 'as it is on this computer, and for who can’t open it');
      assert.equal((await as(far, '/api/server')).how, undefined, 'a short one isn’t worth it');
      const user = JSON.parse(plain).user.id, at = Date.now() - 36e5;
      await me('/api/plays', post({ user, plays: Array.from({ length: 12 }, (_, i) => ({ at: at + i, song: 'airbag00000', title: `Airbag ${i}`, artist: 'Radiohead', album: 'OK Computer', disc: 'MPREb_okcomp', ms: 1000, heard: 1000 })) }));
      const asJson = await as(far, '/api/replay?by=month'), all = (await me('/api/replay?by=month')).data; // one the framework writes
      assert.deepEqual([asJson.how, asJson.type, JSON.parse(gunzipSync(asJson.body))], ['gzip', 'application/json; charset=utf-8', all]);
    }),

    it('a server that belongs to the app answers to this computer, and leaves with the app', async ({ url, process: server, gone }) => {
      const as = (host) => new Promise((ok, no) => http.get(`${url}/api/server`, { headers: { host } }, (r) => { r.resume(); ok(r.statusCode); }).on('error', no));
      assert.deepEqual([await as('127.0.0.1:5190'), await as('localhost:5190'), await as('rebind.example:5190')], [200, 200, 403]);
      server.stdin.end();
      assert.equal(await Promise.race([gone, new Promise((ok) => setTimeout(ok, 4000, 'still there'))]), 0);
    }, { SEEDEE_PARENT: 'app' }),

    it('it leaves at once, whatever it is doing', async ({ url, call, yt, process: server, gone }) => {
      yt.slow = true;
      await call('/api/art?artist=Radiohead&title=Kid+A'); // looks for scans
      const song = await fetch(`${url}/api/stream/${KID_A}`), reader = song.body.getReader();
      await reader.read();
      reader.read().catch(() => {});
      const asked = Date.now(); server.kill();
      await gone;
      assert.ok(Date.now() - asked < 3000, `it took ${Date.now() - asked} ms`);
    }),

    it('the store is made from the shelf', async ({ call, member, yt }) => {
      const me = call.as(await member());
      await me('/api/shelf', post({ id: 'MPREb_damnce' }));
      const { data } = await me('/api/store/front');
      assert.equal(data.yours, false, 'two artists are too few to go by');
      const titles = data.discs.map((d) => d.title);
      assert.ok(titles.includes('OK Computer') && titles.includes('Mr. Morale') && !titles.includes('Kid A'), String(titles));
      assert.ok(data.artists.some((a) => a.name === 'Baby Keem') && !data.artists.some((a) => a.name === 'Radiohead'));
      const found = (await me('/api/store/search?q=humble')).data.discs[0];
      assert.deepEqual([found.pick.title, found.id], ['HUMBLE.', 'MPREb_damnce']);
      const asked = yt.asked.length; await me('/api/store/search?q=HUMBLE'); assert.equal(yt.asked.length, asked, 'asked once, then remembered');
      yt.down = true;
      assert.ok((await me('/api/store/search?q=never%20asked')).status >= 500);
      assert.equal((await me('/api/store/search?q=humble')).status, 200);
    }),

    // tests/stream.test.js looks closer at this, but only in the source: a packed server has to find the solver’s files as well
    it('a song whose address is a puzzle plays, solved by the player on a thread of its own', async ({ call, member, yt }) => {
      yt.puzzle = true;
      const song = await call.as(await member())(`/api/stream/${KID_A}`);
      assert.equal(song.status, 200, JSON.stringify(song.data)); assert.deepEqual(song.data, SONG);
    }),
    it('when nothing can be written, as with a full disk, people go on listening', async ({ call, member, home }) => {
      const ada = await member(), me = call.as(ada);
      const held = ['seedee', 'fetched'].map((n) => { const db = new DatabaseSync(path.join(home, `${n}.sqlite`)); db.exec('PRAGMA busy_timeout = 5000; BEGIN IMMEDIATE'); return db; }); // now nobody else can
      for (const at of ['/api/replay?by=week', `/api/stream/${OTHER}`, '/api/store/album/MPREb_okcomp', '/api/store/search?q=humble', '/api/match?artist=Radiohead&title=Idioteque&s=310']) assert.equal((await me(at)).status, 200, at);
      held.forEach((db) => db.close());
    }),
    // NODE_ENV is asked for in config/, which is read before AdonisJS knows it itself.
    it('for people it hashes with care and writes a line of JSON at a time, also where colours would do', async ({ member, home, said }) => {
      await member();
      const db = new DatabaseSync(path.join(home, 'seedee.sqlite'), { readOnly: true });
      assert.match(db.prepare('SELECT password FROM users').get().password, /^\$scrypt\$n=16384,/); db.close();
      const lines = said().trim().split('\n');
      assert.ok(lines.length && lines.every((l) => JSON.parse(l).msg), said());
    }, { NODE_ENV: 'production', LOG_LEVEL: 'info', FORCE_COLOR: '1' }),
    it('a key opens with its own secret, until it expires or is given back', async ({ call, member, home }) => {
      const ada = await member(), open = async (token) => (await call.as({ token })('/api/replay?by=week')).status, db = new DatabaseSync(path.join(home, 'seedee.sqlite')), [id] = ada.token.split('.');
      assert.deepEqual([await open(ada.token), await open(`${id}.${Buffer.from('somebody else').toString('base64url')}`), await open(`${ada.token}x`), await open('oat_x.y'), await open('')], [200, 401, 401, 401, 401]);
      db.prepare('UPDATE auth_access_tokens SET expires_at = ?').run(Date.now() - 1000);
      assert.equal(await open(ada.token), 401);
      db.prepare('UPDATE auth_access_tokens SET expires_at = ?').run(Date.now() + 1e6); db.close();
      assert.equal(await open(ada.token), 200);
      await call.as(ada)('/api/sign-out', { method: 'POST' }); assert.equal(await open(ada.token), 401);
    }),
  ]);
});

test('a log that can’t be written holds nobody up, and the server still ends when it is told to', { skip: !fsSync.existsSync('/dev/full'), timeout: 60_000 }, async () => {
  const full = fsSync.openSync('/dev/full', 'w');
  const s = await stack({ NODE_ENV: 'production', LOG_LEVEL: 'info' }, { stdio: ['pipe', full, full, 'ipc'], timeout: 30_000, killSignal: 'SIGKILL' });
  try {
    const me = s.call.as(await s.member());
    assert.equal((await me('/api/home')).status, 200);
  } finally { await s.close(); fsSync.closeSync(full); }
  assert.equal(s.process.signalCode, null, 'it had to be cut off');
  assert.equal(s.process.exitCode, 0);
});

test('audio is passed through, whole or in part, and a dead address is replaced once', async () => {
  const { proxyAudio } = await import('../app/audio/proxy.js');
  const SONG = Buffer.from('0123456789');
  const up = http.createServer((req, res) => {
    if (req.url === '/dead') return res.writeHead(403).end();
    if (req.url === '/broken') return res.writeHead(500).end();
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
    if (!m) return res.writeHead(200, { 'content-type': 'audio/webm', 'content-length': SONG.length }).end(SONG);
    if (+m[1] >= SONG.length) return res.writeHead(416, { 'content-range': `bytes */${SONG.length}` }).end();
    const part = SONG.subarray(+m[1], m[2] ? +m[2] + 1 : undefined);
    res.writeHead(206, { 'content-type': 'audio/webm', 'content-length': part.length, 'content-range': `bytes ${m[1]}-${+m[1] + part.length - 1}/${SONG.length}` }).end(part);
  });
  await new Promise((ok) => up.listen(0, '127.0.0.1', ok));
  const at = `http://127.0.0.1:${up.address().port}`, text = async (r) => Buffer.concat(await Array.fromAsync(r.body ?? Readable.from([]))).toString(), here = () => {};
  const whole = await proxyAudio({ method: 'GET' }, () => `${at}/song`, here);
  assert.deepEqual([whole.status, whole.headers['content-type'], await text(whole)], [200, 'audio/webm', '0123456789']);
  const part = await proxyAudio({ method: 'GET', range: 'bytes=4-6' }, () => `${at}/song`, here);
  assert.deepEqual([part.status, part.headers['content-range'], await text(part)], [206, 'bytes 4-6/10', '456']);
  assert.equal((await proxyAudio({ method: 'GET', range: 'bytes=99-' }, () => `${at}/song`, here)).status, 416);
  const head = await proxyAudio({ method: 'HEAD' }, () => `${at}/song`, here);
  assert.deepEqual([head.headers['content-length'], head.body], ['10', null]);
  const asked = [];
  assert.equal(await text(await proxyAudio({ method: 'GET' }, (refused) => { asked.push(refused); return `${at}/${refused ? 'song' : 'dead'}`; }, here)), '0123456789');
  assert.deepEqual(asked, [undefined, 403]);
  let n = 0;
  await assert.rejects(proxyAudio({ method: 'GET' }, () => { n++; return `${at}/dead`; }, here), { status: 502 }); assert.equal(n, 2);
  n = 0;
  await assert.rejects(proxyAudio({ method: 'GET' }, () => { n++; return `${at}/broken`; }, here), { status: 502 }); assert.equal(n, 1, 'a server error is not a dead address');
  up.closeAllConnections(); up.close();
});
