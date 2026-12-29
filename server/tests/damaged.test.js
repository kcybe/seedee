// fetched.sqlite can be deleted without losing anything of anybody's, so whatever is wrong with it, nobody is kept out.
import './empty_home.js';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { stack } from './stack.js';
import { songFile } from './youtube.js';

const post = (body) => ({ method: 'POST', body }), OK = { artist: 'Radiohead', album: 'OK Computer', year: 1997 };
const inFile = (file, job) => { const d = new DatabaseSync(file); try { return job(d); } finally { d.close(); } };
// Page after page of nonsense from this one on. The second one is the first table, or part of it.
const overwrite = (from) => async (file) => { const b = await fs.readFile(file); assert.ok(b.length > from * 4096); b.fill(0xab, from * 4096); await fs.writeFile(file, b); };

test('a damaged fetched.sqlite', { concurrency: 4 }, async (t) => {
  // Somebody with a disc of each kind, a heart and a play, whose server has stopped.
  const used = async () => {
    const s = await stack(), ada = await s.member('Ada'), me = s.call.as(ada), { user } = (await me('/api/home')).data;
    const r = await fetch(`${s.url}/api/music?name=a.wav`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', authorization: `Bearer ${ada.token}` }, body: await songFile({ ...OK, title: 'Airbag', trackNumber: 1, cover: true }) }), { id } = await r.json();
    for (const disc of [id, 'MPREb_damnce']) assert.ok((await me('/api/shelf', post({ id: disc }))).status < 300);
    await me('/api/shelf/MPREb_damnce', { method: 'PATCH', body: { favourite: true } });
    await me('/api/plays', post({ user: user.id, plays: [{ at: Date.parse('2025-03-10T12:00Z'), song: 'humble00000', title: 'HUMBLE.', artist: 'Kendrick Lamar', album: 'DAMN. COLLECTORS EDITION.', disc: 'MPREb_damnce', ms: 177000, heard: 177000 }] }));
    const own = (await me('/api/home')).data.own; assert.deepEqual([own.added.length, own.favourites, own.played], [2, ['MPREb_damnce'], { MPREb_damnce: 177000 }]);
    s.process.stdin.end(); s.process.kill(); await s.gone; s.yt.close();
    const file = path.join(s.home, 'fetched.sqlite'); inFile(file, (d) => d.exec('pragma wal_checkpoint(truncate)')); // or what is beside it would mend it
    return { home: s.home, ada, own, file };
  };
  const works = async (s, { ada, own }) => {
    const me = s.call.as(ada);
    const [home, people, replay, store] = [await me('/api/home'), await me('/api/people?q=a'), await me('/api/replay?by=all&zone=UTC'), await me('/api/store/front')];
    assert.deepEqual([home.status, people.status, replay.status, store.status], [200, 200, 200, 200]);
    assert.deepEqual(home.data.own, own, 'everything of theirs is there');
    assert.equal(replay.data.plays, 1);
    // the folder was looked at again
    for (const end = Date.now() + 10_000; (await me(`/api/stream/${own.added.find((a) => a.id.startsWith('own:')).tracks[0].yt[0]}?preload`)).status !== 204;) { assert.ok(Date.now() < end, 'the song never plays again'); await new Promise((ok) => setTimeout(ok, 50)); }
  };
  const aside = async (home) => (await fs.readdir(home)).filter((f) => f.includes('.damaged')).sort();
  const it = (name, job) => t.test(name, { timeout: 60_000 }, async () => { const was = await used(); try { await job(was); } finally { await fs.rm(was.home, { recursive: true, force: true, maxRetries: 10 }); } });
  const leave = async (s) => { s.process.kill(); await s.gone; s.yt.close(); };

  const kinds = {
    'no database at all': async (file) => { await fs.writeFile(file, Buffer.alloc(200_000, 'x')); },
    'broken tables': (file) => inFile(file, (d) => { d.enableDefensive?.(false); d.exec("pragma writable_schema = on; update sqlite_master set sql = 'create nonsense' where name = 'songs'"); }),
    'cut short': async (file) => { inFile(file, (d) => d.exec('vacuum')); await fs.truncate(file, 4096 * 2); },
    'nonsense further in': overwrite(1),
    'a song that can’t be read': (file) => inFile(file, (d) => d.exec("update songs set body = '{'")),
    'a song that is none': (file) => inFile(file, (d) => d.exec("update songs set body = 'null'")),
  };
  await Promise.all([
    ...Object.entries(kinds).map(([kind, harm]) => it(`${kind}: it is set aside, and nothing of anybody’s is lost`, async (was) => {
      await harm(was.file);
      const harmed = await fs.readFile(was.file), s = await stack({ SEEDEE_HOME: was.home });
      try {
        await works(s, was);
        assert.ok((await fs.readFile(`${was.file}.damaged`)).equals(harmed), 'the damaged one is still there');
        assert.match(s.said(), /fetched\.sqlite is damaged/);
      } finally { await leave(s); }
      const next = await stack({ SEEDEE_HOME: was.home });
      try { await works(next, was); assert.doesNotMatch(next.said(), /damaged/, 'the new one is sound'); } finally { await leave(next); }
    })),

    it('only the last damaged one is kept', async (was) => {
      for (const [n, letter] of ['x', 'y'].entries()) {
        await fs.writeFile(was.file, Buffer.alloc(100_000, letter)); await fs.writeFile(`${was.file}-wal`, letter.repeat(100));
        const s = await stack({ SEEDEE_HOME: was.home }); try { await works(s, was); } finally { await leave(s); }
        assert.equal((await fs.readFile(`${was.file}.damaged`, 'utf8'))[0], letter, `${n}`);
        assert.deepEqual((await aside(was.home)).filter((f) => !/-(wal|shm)$/.test(f)), ['fetched.sqlite.damaged']);
      }
    }),

    it('one that can’t be set aside is done without', async (was) => {
      await fs.writeFile(was.file, Buffer.alloc(100_000, 'x')); await fs.mkdir(`${was.file}.damaged/in the way`, { recursive: true });
      const s = await stack({ SEEDEE_HOME: was.home });
      try { await works(s, was); assert.match(s.said(), /can’t be set aside/); } finally { await leave(s); }
    }),

    it('one that breaks while the server runs is set aside then', async (was) => {
      inFile(was.file, (d) => { const put = d.prepare('insert into answers values (?, ?, 1)'); d.exec('begin'); for (let i = 0; i < 300; i++) put.run(`k${i}`, JSON.stringify('x'.repeat(2000))); d.exec('commit; vacuum'); });
      const s = await stack({ SEEDEE_HOME: was.home });
      try {
        const f = await fs.open(was.file, 'r+'), { size } = await f.stat();
        try { for (let at = 4096; at < size; at += 4096) await f.write(Buffer.alloc(4096, 0xab), 0, 4096, at); } finally { await f.close(); }
        await s.tidy(); // goes through all the answers
        await works(s, was);
        assert.match(s.said(), /fetched\.sqlite is damaged/);
      } finally { await leave(s); }
    }),

    it('one that is locked is waited for, and never set aside', async (was) => {
      const d = new DatabaseSync(was.file); d.exec('pragma locking_mode = exclusive; begin exclusive; update songs set body = body');
      const starting = stack({ SEEDEE_HOME: was.home });
      setTimeout(() => d.close(), 1500);
      const s = await starting;
      try { await works(s, was); assert.deepEqual(await aside(was.home), []); assert.doesNotMatch(s.said(), /damaged/); } finally { await leave(s); }
    }),
  ]);
});
