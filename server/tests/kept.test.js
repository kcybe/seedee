// Answers that are kept for the next time: they go with whatever they were made from, and are nobody else's.
import './empty_home.js';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import sharp from 'sharp';
import { stack } from './stack.js';
import { songFile } from './youtube.js';

const OK = { artist: 'Radiohead', album: 'OK Computer', year: 1997 }, MIN = 60_000;
const post = (body) => ({ method: 'POST', body }), play = (more) => ({ at: Date.parse('2025-03-10T12:00Z'), song: 'NUnXxh5U25Y', title: 'Everything in Its Right Place', artist: 'Radiohead', album: 'Kid A', disc: 'kid-a', ms: 4 * MIN, heard: 4 * MIN, ...more });
const until = async (job, what) => { for (const end = Date.now() + 15_000; Date.now() < end; await new Promise((ok) => setTimeout(ok, 50))) { const v = await job(); if (v) return v; } throw new Error(`Waited too long for ${what}`); };
const idOf = async (me) => (await me('/api/home')).data.user.id;
const isBlue = (room) => /^#[0-9a-f]{4}[a-f]/.test(room), isRed = (room) => /^#[a-f]/.test(room);

test('what is kept', { concurrency: 4 }, async (t) => {
  const it = (name, job, env) => t.test(name, { timeout: 40_000 }, async () => {
    const s = await stack(env), dir = path.join(s.home, 'Music'), at = (file) => path.join(s.home, `${file}.sqlite`);
    const send = async (who, body) => { const r = await fetch(`${s.url}/api/music?name=a.wav`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', authorization: `Bearer ${who.token}` }, body }); assert.equal(r.status, 200); return r.json(); };
    // as another program would
    const write = (file, job) => { const d = new DatabaseSync(at(file)); d.exec('pragma busy_timeout = 5000'); try { return job(d); } finally { d.close(); } };
    const song = async (name, more) => { await fs.mkdir(path.join(dir, 'Radiohead/OK Computer (1997)'), { recursive: true }); const file = path.join(dir, `Radiohead/OK Computer (1997)/${name}.wav`); await fs.writeFile(file, await songFile({ ...OK, ...more })); return file; };
    try { await job({ ...s, dir, send, write, song }); } finally { await s.close(); }
  });
  await Promise.all([
    it('a shelf is the right one after everything that can happen to it, and after a start', async ({ call, member, write, home, process: server, gone }) => {
      const ada = await member('Ada'), ben = await member('Ben'), me = call.as(ada), him = call.as(ben), own = async (ask = me) => (await ask('/api/home')).data.own, titles = async (ask) => { const o = await own(ask); return [...o.starters, ...o.added.map((a) => a.title)]; };
      const start = await own(him);
      assert.deepEqual(await titles(), ['kid-a']);
      await me('/api/shelf', post({ id: 'MPREb_okcomp' }));
      assert.deepEqual([await titles(), await titles(him)], [['kid-a', 'OK Computer'], ['kid-a']]);
      await me('/api/shelf/MPREb_okcomp', { method: 'PATCH', body: { favourite: true } });
      assert.deepEqual((await own()).favourites, ['MPREb_okcomp']);
      await me('/api/plays', post({ user: await idOf(me), plays: [play()] }));
      assert.deepEqual((await own()).played, { 'kid-a': 4 * MIN });
      await me('/api/plays', post({ user: await idOf(me), plays: [play({ at: play().at + MIN })] }));
      assert.deepEqual((await own()).played, { 'kid-a': 8 * MIN });
      const day = new Date(Date.now() - 4 * 36e5).toISOString().slice(0, 10);
      assert.ok((await me('/api/discs', post({ name: 'Mine', from: { disc: 'MPREb_okcomp', song: 'airbag00000' }, day }))).status < 300);
      assert.ok((await titles()).includes('Mine'), 'a burned disc');
      await me('/api/loved', post({ disc: 'MPREb_okcomp', song: 'paranoid000' }));
      assert.ok((await titles()).includes('Loved songs'));
      write('seedee', (d) => { const { body } = d.prepare("select body from records where id = 'MPREb_okcomp'").get(); d.prepare("update records set body = ? where id = 'MPREb_okcomp'").run(JSON.stringify({ ...JSON.parse(body), title: 'Written elsewhere' })); });
      assert.ok((await titles()).includes('Written elsewhere'), 'also when another program wrote it');
      await me('/api/shelf/kid-a', { method: 'DELETE' });
      assert.ok(!(await titles()).includes('kid-a'));
      assert.deepEqual(await own(him), start, 'and nothing of it is his');
      assert.equal((await call('/api/home')).data.own, null, 'nor a stranger’s');
      const last = await own(); server.kill(); await gone;
      const s = await stack({ SEEDEE_HOME: home });
      try { assert.deepEqual([await own(s.call.as(ada)), await own(s.call.as(ben))], [last, start], 'it is what one that knows nothing yet says'); } finally { await s.close(); }
    }),

    it('it goes with a change in the folder, that nobody writes to the database', async ({ call, member, send, song }) => {
      const ada = await member('Ada'), me = call.as(ada), { id } = await send(ada, await songFile({ ...OK, title: 'Airbag', trackNumber: 1, cover: true }));
      await me('/api/shelf', post({ id }));
      const shown = async () => { const [a] = (await me('/api/home')).data.own.added; return a.tracks.map((x) => x.title); }, look = async () => { await new Promise((ok) => setTimeout(ok, 3100)); await me('/api/store/front'); };
      assert.deepEqual(await shown(), ['Airbag']);
      const file = await song('02 Lucky', { title: 'Lucky', trackNumber: 2 }); await look();
      assert.deepEqual(await shown(), ['Airbag', 'Lucky']);
      await fs.rm(file); await look();
      assert.deepEqual(await shown(), ['Airbag']);
    }),

    it('a colour that was never written down is the one from the shelf until the cover was read, and then it is written', async ({ call, member, send, write, home, process: server, gone }) => {
      const ada = await member('Ada'), { id } = await send(ada, await songFile({ ...OK, title: 'Airbag', trackNumber: 1, cover: true })), room = async (s) => (await s.call.as(ada)('/api/home')).data.own.added[0].room, written = () => write('fetched', (d) => JSON.parse(d.prepare('select body from songs').get().body).room);
      await call.as(ada)('/api/shelf', post({ id }));
      server.kill(); await gone;
      // As an older version left it, which only wrote it down half a second later. The one on the shelf is made another here, to tell them apart.
      write('fetched', (d) => { const { path, body } = d.prepare('select path, body from songs').get(), { room: _, ...rest } = JSON.parse(body); d.prepare('update songs set body = ? where path = ?').run(JSON.stringify(rest), path); });
      write('seedee', (d) => { const { body } = d.prepare('select body from records where id = ?').get(id); d.prepare('update records set body = ? where id = ?').run(JSON.stringify({ ...JSON.parse(body), room: '#c02020' }), id); });
      const one = await stack({ SEEDEE_HOME: home });
      try { assert.equal(await room(one), '#c02020'); } finally { one.process.kill('SIGKILL'); await one.gone; one.yt.close(); }
      // the app ends its server by closing this, which is also the only way on Windows that lets it finish
      const app = await stack({ SEEDEE_HOME: home, SEEDEE_PARENT: 'app' });
      try { await until(async () => isBlue(await room(app)), 'the colour of the cover'); } finally { app.process.stdin.end(); await app.gone; app.yt.close(); }
      assert.ok(isBlue(written()), 'a server that stops at once writes down what it found');
      const two = await stack({ SEEDEE_HOME: home });
      try { assert.ok(isBlue(await room(two))); } finally { await two.close(); }
    }),

    it('the colour from the shelf doesn’t stand in for a cover that was changed while the server was off', async ({ call, member, send, song, home, process: server, gone }) => {
      const ada = await member('Ada'), { id } = await send(ada, await songFile({ ...OK, title: 'Airbag', trackNumber: 1, cover: true }));
      const { data: { album } } = await call.as(ada)('/api/shelf', post({ id })); assert.ok(isBlue(album.room));
      server.kill(); await gone;
      await song('01 Airbag', { title: 'Airbag', trackNumber: 1, cover: '#c22' });
      const s = await stack({ SEEDEE_HOME: home }), me = s.call.as(ada);
      try {
        await me('/api/home'); await me('/api/store/front'); // looks at the folder
        assert.ok(isRed((await me('/api/home')).data.own.added[0].room), 'the red one, and at once');
      } finally { await s.close(); }
    }),

    it('a cover that is small enough is given as it is, and one that has more to it than a picture isn’t', async ({ call, member, send }) => {
      const ada = await member('Ada'), me = call.as(ada), blue = (width, height = width) => sharp({ create: { width, height, channels: 3, background: '#22c' } });
      // noise, which no packing makes small
      const noise = sharp(Buffer.from(Uint8Array.from({ length: 700 * 700 * 3 }, () => Math.random() * 256)), { raw: { width: 700, height: 700, channels: 3 } });
      const covers = { small: await blue(1200, 900).jpeg().toBuffer(), large: await blue(1400).jpeg().toBuffer(), heavy: await noise.jpeg({ quality: 100 }).toBuffer(), turned: await blue(600, 300).withMetadata({ orientation: 6 }).jpeg().toBuffer(), coloured: await blue(600).withIccProfile('p3').jpeg().toBuffer(), png: await blue(600).png().toBuffer() };
      const given = async (name) => { const { id } = await send(ada, await songFile({ ...OK, album: name, title: name, trackNumber: 1, cover: covers[name] })), { data: { album } } = await me('/api/shelf', post({ id })), r = await me(album.art); assert.deepEqual([r.status, r.headers.get('content-type')], [200, 'image/jpeg']); return r.data; };
      const { id: half } = await send(ada, await songFile({ ...OK, album: 'half', title: 'half', trackNumber: 1, cover: covers.small.subarray(0, covers.small.length / 2) }));
      assert.ok((await me((await me('/api/shelf', post({ id: half }))).data.album.art)).status >= 400, 'one that was cut off is none');
      for (const name of Object.keys(covers)) {
        const got = await given(name), { width, height, exif, icc, format } = await sharp(got).metadata();
        assert.equal(Buffer.compare(got, covers[name]) === 0, name === 'small', name);
        assert.deepEqual([format, width, height, !!exif, !!icc], ['jpeg', ...{ small: [1200, 900], large: [1200, 1200], heavy: [700, 700], turned: [300, 600] }[name] ?? [600, 600], false, false], name);
      }
    }),

    it('the file that plays for an upload is found among the records as they are now', async ({ call, member, send, yt, write }) => {
      const ada = await member('Ada'), me = call.as(ada), plays = async (id) => {
        // by itself and as one of several, which are found in two ways
        const [one, , again] = [await me(`/api/loudness?ids=${id}`), await me(`/api/loudness?ids=${id},nothing0000`), await me(`/api/loudness?ids=${id}`)].map((r) => !!r.data[id].file), several = !!(await me(`/api/loudness?ids=nothing0000,${id}`)).data[id].file;
        assert.deepEqual([again, several], [one, one]); return one;
      };
      yt.silent = true;
      await send(ada, await songFile({ ...OK, title: 'Airbag', trackNumber: 1 }));
      assert.equal(await plays('airbag00000'), false, 'nobody has the record that says so');
      await me('/api/shelf', post({ id: 'MPREb_okcomp' }));
      assert.deepEqual([await plays('airbag00000'), await plays('airbag00000'), await plays('paranoid000')], [true, true, false]);
      await send(ada, await songFile({ ...OK, title: 'Paranoid Android', trackNumber: 2 }));
      assert.equal(await plays('paranoid000'), true, 'a file that came later');
      await me('/api/plays', post({ user: await idOf(me), plays: [play()] }));
      assert.equal(await plays('paranoid000'), true, 'a play changes nothing of that');
      write('seedee', (d) => { const { body } = d.prepare("select body from records where id = 'MPREb_okcomp'").get(), a = JSON.parse(body); a.tracks[0].yt = ['airbag11111']; d.prepare("update records set body = ?, at = ? where id = 'MPREb_okcomp'").run(JSON.stringify(a), Date.now()); });
      assert.deepEqual([await plays('airbag00000'), await plays('airbag11111')], [false, true], 'the store has another upload for it now');
    }),

    it('how long they had listened by now in the time before goes on by itself', async ({ call, member }) => {
      const ada = await member('Ada'), ben = await member('Ben'), me = call.as(ada), zone = 'Europe/Berlin', before = async (ask = me, by = 'week') => (await ask(`/api/replay?by=${by}&zone=${zone}`)).data.before;
      const WEEK = 7 * 864e5, now = Date.now();
      await me('/api/plays', post({ user: await idOf(me), plays: [play({ at: now - WEEK - MIN, heard: MIN, ms: MIN }), play({ at: now - WEEK + 2500, heard: 2000 }), play({ at: now - WEEK + 5 * MIN })] }));
      const first = await before();
      await until(async () => (await before()) > (first ?? 0), 'the second one to have begun'); // and nothing was written meanwhile
      assert.equal((await before()) - (first ?? 0), 2000);
      assert.equal(await before(call.as(ben)), null, 'it is theirs alone');
      await me('/api/plays', { method: 'DELETE' });
      assert.equal(await before(), null);
    }),
  ]);
});
