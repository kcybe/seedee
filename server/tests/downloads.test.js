import './empty_home.js';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { stack } from './stack.js';
import { LONG, SONG } from './youtube.js';

const post = (body) => ({ method: 'POST', body });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function until(what, job, ms = 20_000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await job();
    if (last) return last;
    await sleep(40);
  }
  throw new Error(`Timed out waiting for ${what}: ${JSON.stringify(last)}`);
}
async function tree(dir) {
  return (await fs.readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []))
    .filter((f) => f.isFile() && !f.name.startsWith('.')).map((f) => path.relative(dir, path.join(f.parentPath, f.name)).replaceAll(path.sep, '/')).sort(); // "/" on Windows too
}

test('saving records for offline listening', { concurrency: 2 }, async (t) => {
  const it = (name, job) => t.test(name, { timeout: 60_000 }, async () => {
    const s = await stack({ SEEDEE_DOWNLOADS: '1' });
    try { await job(s); } finally { await s.close(); }
  });

  await Promise.all([
    it('a disc added to a shelf is saved in the music folder, and then plays without YouTube', async ({ call, member, home, yt }) => {
      const ada = await member('Ada'), me = call.as(ada), dir = path.join(home, 'Music');
      await me('/api/shelf', post({ id: 'MPREb_okcomp' }));
      // The shelf answered at once; the songs arrive in the background.
      const state = await until('OK Computer to be saved', async () => {
        const r = await me('/api/downloads');
        return r.status === 200 && r.data.jobs['MPREb_okcomp']?.status === 'done' && r.data.local['kid-a']?.have === 11 ? r.data : null;
      });
      assert.deepEqual(state.jobs['MPREb_okcomp'], { status: 'done', done: 2, total: 2, current: '', failed: 0, error: '' });
      assert.deepEqual(state.local['MPREb_okcomp'], { have: 2, total: 2 });
      assert.deepEqual(state.local['kid-a'], { have: 11, total: 11 }, 'the starter disc every account begins with is saved too');
      assert.deepEqual((await tree(dir)).filter((f) => f.includes('OK Computer')), ['Radiohead/OK Computer (1997)/01 Airbag.wav', 'Radiohead/OK Computer (1997)/02 Paranoid Android.wav']);
      assert.ok(Buffer.compare(await fs.readFile(path.join(dir, 'Radiohead/OK Computer (1997)/01 Airbag.wav')), SONG) === 0);
      assert.deepEqual((await fs.readdir(path.join(home, 'Incoming'))).filter((f) => !f.startsWith('.')), [], 'nothing is left half downloaded');

      // No YouTube at all: the stream comes from the folder.
      yt.down = true;
      const key = `key=${ada.key}`;
      const airbag = await call(`/api/stream/airbag00000?${key}`);
      assert.deepEqual([airbag.status, airbag.headers.get('content-type'), Buffer.compare(airbag.data, SONG)], [200, 'audio/wav', 0]);
      const kid = await call('/api/stream/NUnXxh5U25Y');
      assert.equal(kid.status, 200, 'the starter disc plays from the folder for anybody');
      assert.equal(Buffer.compare(kid.data, SONG), 0);
    }),

    it('a video disc is saved and plays locally as well', async ({ call, member, home, yt }) => {
      const ada = await member('Ada'), me = call.as(ada), dir = path.join(home, 'Music');
      const added = await me('/api/shelf', post({ id: 'yt:livevideo00' }));
      assert.equal(added.status, 200);
      const state = await until('the video disc to be saved', async () => {
        const r = await me('/api/downloads');
        return r.status === 200 && r.data.jobs['yt:livevideo00']?.status === 'done' ? r.data : null;
      });
      assert.deepEqual(state.local['yt:livevideo00'], { have: 1, total: 1 });
      assert.deepEqual((await tree(dir)).filter((f) => f.includes('Live at Home')), ['Somebody/Live at Home/01 Live at Home.wav']);
      yt.down = true;
      const got = await call(`/api/stream/livevideo00?key=${ada.key}`);
      assert.deepEqual([got.status, Buffer.compare(got.data, SONG)], [200, 0]);
    }),

    it('a record another account already saved is not downloaded again', async ({ call, member, home, yt }) => {
      const ada = await member('Ada'), bob = await member('Bob'), dir = path.join(home, 'Music');
      await call.as(ada)('/api/shelf', post({ id: 'MPREb_okcomp' }));
      await until('Ada’s copy', async () => (await call.as(ada)('/api/downloads')).data.jobs['MPREb_okcomp']?.status === 'done');
      const before = await tree(dir);
      await call.as(bob)('/api/shelf', post({ id: 'MPREb_okcomp' }));
      const state = await until('Bob’s shelf to see the local songs', async () => {
        const r = await call.as(bob)('/api/downloads');
        return r.status === 200 && r.data.local['MPREb_okcomp']?.have === 2 && r.data.local['kid-a']?.have === 11 ? r.data : null;
      });
      assert.equal(state.jobs['MPREb_okcomp'].status, 'done');
      assert.equal(state.jobs['kid-a'].status, 'done');
      assert.deepEqual(await tree(dir), before, 'no song was downloaded twice');
    }),

    it('a stream that refuses the whole song is resolved another way', async ({ call, member, home, yt }) => {
      yt.refuseSong.add('NUnXxh5U25Y'); // the first upload's address probes fine, then answers 403
      const ada = await member('Ada'), me = call.as(ada), dir = path.join(home, 'Music');
      const state = await until('the starter disc despite the refusal', async () => {
        const r = await me('/api/downloads');
        return r.status === 200 && r.data.local['kid-a']?.have === 11 && r.data.jobs['kid-a']?.status === 'done' ? r.data : null;
      });
      assert.deepEqual(state.local['kid-a'], { have: 11, total: 11 });
      assert.deepEqual((await tree(dir)).filter((f) => f.startsWith('Radiohead/Kid A (2000)/')).length, 11);
    }),

    it('songs that could not be saved are reported, and can be tried again', async ({ call, member, home, yt }) => {
      const ada = await member('Ada'), me = call.as(ada), dir = path.join(home, 'Music');
      yt.silent = true; // every upload refuses
      await me('/api/shelf', post({ id: 'MPREb_okcomp' }));
      const failed = await until('the failed job', async () => {
        const r = await me('/api/downloads');
        return r.status === 200 && r.data.jobs['MPREb_okcomp']?.status === 'failed' ? r.data : null;
      });
      assert.deepEqual([failed.jobs['MPREb_okcomp'].done, failed.jobs['MPREb_okcomp'].failed, failed.local['MPREb_okcomp']], [2, 2, { have: 0, total: 2 }]);
      assert.ok(failed.jobs['MPREb_okcomp'].error.length > 0);
      assert.deepEqual((await tree(dir)).filter((f) => f.includes('OK Computer')), []);

      yt.silent = false;
      assert.equal((await me('/api/downloads/MPREb_okcomp', post({}))).status, 200);
      const done = await until('the retry to finish', async () => {
        const r = await me('/api/downloads');
        return r.status === 200 && r.data.jobs['MPREb_okcomp']?.status === 'done' ? r.data : null;
      });
      assert.deepEqual(done.local['MPREb_okcomp'], { have: 2, total: 2 });
      assert.deepEqual((await tree(dir)).filter((f) => f.includes('OK Computer')), ['Radiohead/OK Computer (1997)/01 Airbag.wav', 'Radiohead/OK Computer (1997)/02 Paranoid Android.wav']);
    }),

    it('names that a file can’t have, and two songs with one name, are still recognised', async ({ call, member, home, yt }) => {
      const ada = await member('Ada'), me = call.as(ada), dir = path.join(home, 'Music'), id = 'MPREb_oddone';
      const odd = async () => (await tree(dir)).filter((f) => !f.includes('Kid A'));
      await me('/api/shelf', post({ id }));
      const state = await until('the record with the odd names', async () => {
        const { data } = await me('/api/downloads');
        return ['done', 'partial', 'failed'].includes(data.jobs[id]?.status) ? data : null;
      });
      assert.deepEqual(await odd(), ['01 Interlude', '02 Yes No Maybe', '03 Interlude', `04 ${LONG}`.slice(0, 80)].map((f) => `AC DC & Friends/Who What Where (1999)/${f}.wav`));
      assert.deepEqual([state.jobs[id].status, state.local[id]], ['done', { have: 4, total: 4 }]);
      assert.deepEqual((await me('/api/store/front')).data.own, [], 'it is on the shelf already, so the store doesn’t offer it');
      yt.down = true;
      for (const song of ['interlude01', 'oddsong0000', 'interlude02', 'longsong000']) assert.equal((await me(`/api/stream/${song}`)).status, 200, song);
    }),

    it('a name without a character that a file can have is recognised as well', async ({ call, member, home }) => {
      const me = call.as(await member('Ada')), id = 'MPREb_symbol';
      await me('/api/shelf', post({ id }));
      const state = await until('the record called ?', async () => { const { data } = await me('/api/downloads'); return ['done', 'partial', 'failed'].includes(data.jobs[id]?.status) ? data : null; });
      assert.deepEqual((await tree(path.join(home, 'Music'))).filter((f) => !f.includes('Kid A')), ['Somebody Else/_ (2018)/01 Moonlight.wav', 'Somebody Else/_ (2018)/02 _.wav']);
      assert.deepEqual([state.jobs[id].status, state.local[id]], ['done', { have: 2, total: 2 }]);
    }),

    it('a song that breaks off halfway is not kept', async ({ call, member, home, yt }) => {
      const me = call.as(await member('Ada')), dir = path.join(home, 'Music');
      yt.cut.add('paranoid000');
      await me('/api/shelf', post({ id: 'MPREb_okcomp' }));
      const state = await until('the record without its second song', async () => {
        const { data } = await me('/api/downloads');
        return data.jobs['MPREb_okcomp']?.status === 'partial' ? data : null;
      });
      assert.deepEqual([state.jobs['MPREb_okcomp'].failed, state.local['MPREb_okcomp']], [1, { have: 1, total: 2 }]);
      assert.deepEqual((await tree(dir)).filter((f) => f.includes('OK Computer')), ['Radiohead/OK Computer (1997)/01 Airbag.wav']);
      assert.deepEqual(await fs.readdir(path.join(home, 'Incoming')), []);
    }),
  ]);
});

test('after a restart the server saves what is still missing, also when it has forgotten what it fetched', { timeout: 60_000 }, async () => {
  const before = await stack(), ada = await before.member('Ada');
  try {
    await before.call.as(ada)('/api/shelf', post({ id: 'MPREb_oddone' }));
    before.process.kill(); await before.gone;
    const dir = path.join(before.home, 'Music');
    for (const [env, have] of [[{ SEEDEE_DOWNLOADS: '1' }, 4], [{}, 4]]) {
      const s = await stack({ SEEDEE_HOME: before.home, ...env });
      try {
        const local = await until('the songs', async () => { const { data } = await s.call.as(ada)('/api/downloads'); return data.local['kid-a'].have === 11 && data.local['MPREb_oddone'].have === have ? data.local : null; }, 15_000);
        assert.deepEqual(local, { 'kid-a': { have: 11, total: 11 }, 'MPREb_oddone': { have: 4, total: 4 } });
        assert.equal((await tree(dir)).length, 15);
        assert.equal((await s.call.as(ada)('/api/downloads')).data.on, !!env.SEEDEE_DOWNLOADS, 'what is missing can only be asked for where songs are saved');
      } finally { s.process.kill(); await s.gone; await s.close(); }
      for (const f of await fs.readdir(before.home)) if (f.startsWith('fetched.sqlite')) await fs.rm(path.join(before.home, f)); // the folder says it all
    }
  } finally { await before.close(); }
});

test('the downloads route belongs to the signed-in collector', async () => {
  const s = await stack();
  try {
    assert.equal((await s.call('/api/downloads')).status, 401);
    const ada = await s.member('Ada');
    const me = s.call.as(ada);
    const state = await me('/api/downloads');
    assert.equal(state.status, 200);
    assert.deepEqual(Object.keys(state.data), ['on', 'jobs', 'local']);
    assert.equal(state.data.on, false, 'and says so');
    assert.deepEqual(state.data.jobs, {}, 'background saving is off under tests unless asked for');
    assert.deepEqual(state.data.local['kid-a'], { have: 0, total: 11 });
    assert.equal((await me('/api/downloads/MPREb_okcomp', post({}))).status, 404, 'not on this shelf');
  } finally { await s.close(); }
});
