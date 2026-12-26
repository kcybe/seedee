// How loud songs are: what a file's tags say, what YouTube says of an upload, and who may ask.
import './empty_home.js';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { stack } from './stack.js';
import { songFile } from './youtube.js';

const OK = { artist: 'Radiohead', album: 'OK Computer', year: 1997 };
const post = (body) => ({ method: 'POST', body });
const until = async (job, what = 'it') => { for (const end = Date.now() + 15_000; Date.now() < end; await new Promise((ok) => setTimeout(ok, 50))) { const v = await job(); if (v) return v; } throw new Error(`Waited too long for ${what}`); };
const close = (got, want) => assert.ok(Math.abs(got - want) < 0.01, `${got} is not ${want}`);

// Eight seconds of FLAC that is all header, with whatever comments: the tags of an Opus or a FLAC file.
function flac(comments, title, track) {
  const block = (type, body, last) => Buffer.concat([Buffer.from([type | (last ? 0x80 : 0), body.length >> 16, (body.length >> 8) & 255, body.length & 255]), body]);
  const info = Buffer.alloc(34);
  info.writeUInt16BE(4096, 0); info.writeUInt16BE(4096, 2);
  info.writeBigUInt64BE((48000n << 44n) | (1n << 41n) | (15n << 36n) | 384_000n, 10); // rate, two channels, sixteen bits, how many samples
  const line = (s) => { const b = Buffer.from(s), n = Buffer.alloc(4); n.writeUInt32LE(b.length); return Buffer.concat([n, b]); };
  const all = [`TITLE=${title}`, `TRACKNUMBER=${track}`, `ARTIST=${OK.artist}`, `ALBUM=${OK.album}`, `DATE=${OK.year}`, ...comments];
  const count = Buffer.alloc(4); count.writeUInt32LE(all.length);
  return Buffer.concat([Buffer.from('fLaC'), block(0, info), block(4, Buffer.concat([line('a test'), count, ...all.map(line)]), true)]);
}

test('how loud songs are', { concurrency: 4 }, async (t) => {
  const it = (name, job) => t.test(name, { timeout: 40_000 }, async () => {
    const s = await stack();
    const send = async (who, called, body) => { const r = await fetch(`${s.url}/api/music?name=${encodeURIComponent(called)}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', authorization: `Bearer ${who.token}` }, body }); return { status: r.status, data: await r.json() }; };
    try { await job({ ...s, send }); } finally { await s.close(); }
  });
  await Promise.all([
    it('a file says it in its tags: ReplayGain, or R128', async ({ call, member, send }) => {
      const ada = await member('Ada'), me = call.as(ada);
      await send(ada, 'a.wav', await songFile({ ...OK, title: 'Airbag', trackNumber: 1, replayGainTrackGain: '-6.50 dB', replayGainTrackPeak: '0.5', replayGainAlbumGain: '-4.00 dB', replayGainAlbumPeak: '0.9' }));
      // R128 gains are in 256ths of a decibel, towards -23
      await send(ada, 'b.flac', flac(['R128_TRACK_GAIN=-512', 'R128_ALBUM_GAIN=256'], 'Paranoid Android', 2));
      await send(ada, 'c.flac', flac(['REPLAYGAIN_TRACK_GAIN=+3.00 dB'], 'Subterranean Homesick Alien', 3));
      const { data } = await send(ada, 'd.wav', await songFile({ ...OK, title: 'Exit Music', trackNumber: 4 }));
      const { data: { album } } = await me('/api/shelf', post({ id: data.id }));
      const ids = album.tracks.map((x) => x.yt[0]), { data: said, status } = await me(`/api/loudness?ids=${ids.join(',')}`);
      assert.equal(status, 200);
      const [a, b, c, d] = ids.map((id) => said[id]);
      close(a.lufs, -11.5); close(a.peak, 0.5); close(a.record.lufs, -14); close(a.record.peak, 0.9);
      close(b.lufs, -21); close(b.record.lufs, -24);
      assert.equal(b.peak, undefined, 'R128 tags give no peak');
      close(c.lufs, -21); assert.equal(c.record, undefined);
      assert.deepEqual(Object.keys(d), ['file'], 'a file that says nothing is only told apart from another');
      assert.equal(new Set([a.file, b.file, c.file, d.file]).size, 4);
    }),

    it('songs that were read before tags were asked are asked now, and keep what else is known of them', async ({ call, member, send, home, process: server, gone }) => {
      const ada = await member('Ada'), me = call.as(ada);
      const { data } = await send(ada, 'a.wav', await songFile({ ...OK, title: 'Airbag', trackNumber: 1, replayGainTrackGain: '-6.00 dB' }));
      const { data: { album } } = await me('/api/shelf', post({ id: data.id }));
      server.kill(); await gone;
      // what the store held before: the same, without a word about loudness, and a length nobody would read off the file
      const db = new DatabaseSync(path.join(home, 'fetched.sqlite'));
      const [row] = db.prepare('SELECT path, body FROM songs').all(), { loud: _, ...song } = JSON.parse(row.body);
      db.prepare('UPDATE songs SET body = ? WHERE path = ?').run(JSON.stringify({ ...song, ms: 1234 }), row.path);
      db.close();
      const again = await stack({ SEEDEE_HOME: home });
      try {
        const id = album.tracks[0].yt[0];
        const said = await until(async () => { const { data } = await again.call.as(ada)(`/api/loudness?ids=${id}`); return data[id].lufs !== undefined && data[id]; });
        close(said.lufs, -12);
        const after = new DatabaseSync(path.join(home, 'fetched.sqlite'), { readOnly: true });
        const [kept] = after.prepare('SELECT body FROM songs').all();
        after.close();
        assert.deepEqual([JSON.parse(kept.body).ms, JSON.parse(kept.body).loud.lufs], [1234, -12]);
      } finally { await again.close(); }
    }),

    it('what YouTube says of an upload comes with its address, and is kept', async ({ call, member, yt }) => {
      const ada = await member('Ada'), me = call.as(ada), of = async (ids, more = '') => (await me(`/api/loudness?ids=${ids}${more}`)).data;
      yt.loud.airbag00000 = { loudnessDb: 5, perceptualLoudnessDb: -8 };
      yt.loud.paranoid000 = { loudnessDb: -3 }; // that much below -14
      yt.loud.subterran00 = { perceptualLoudnessDb: 900 }; // no song is
      assert.deepEqual(await of('airbag00000,paranoid000'), { airbag00000: {}, paranoid000: {} }, 'nothing is fetched to find out');
      assert.deepEqual(await of('airbag00000', '&now'), { airbag00000: { lufs: -8 } }, 'but for the song that is about to play');
      assert.equal((await me('/api/stream/paranoid000?preload')).status, 204);
      assert.equal((await me('/api/stream/subterran00?preload')).status, 204);
      assert.deepEqual(await of('airbag00000,paranoid000,subterran00,nonsense'), { airbag00000: { lufs: -8 }, paranoid000: { lufs: -17 }, subterran00: {} });
      yt.silent = true;
      assert.deepEqual(await of('airbag00000', '&now'), { airbag00000: { lufs: -8 } });
      assert.deepEqual(await of('letdown0000', '&now'), { letdown0000: {} }, 'a song that can’t be had is not an error here');
    }),

    it('anybody may ask about the starter disc, and nothing else', async ({ call, member }) => {
      await member('Ada');
      assert.equal((await call('/api/loudness?ids=NUnXxh5U25Y&now')).status, 200);
      assert.equal((await call('/api/loudness?ids=NUnXxh5U25Y,airbag00000')).status, 401);
      assert.equal((await call('/api/loudness')).status, 401);
    }),

    it('a long disc is answered as a short one is, up to a hundred songs', async ({ call, member, yt }) => {
      const me = call.as(await member('Ada')), ids = Array.from({ length: 101 }, (_, n) => `longdisc${String(n).padStart(3, '0')}`);
      yt.loud[ids[0]] = { perceptualLoudnessDb: -8 };
      await me(`/api/loudness?ids=${ids[0]}&now`);
      for (const n of [20, 21, 100, 101]) for (const comma of [',', '%2C']) { // older apps send plain ones
        const { status, data } = await me(`/api/loudness?ids=${[...ids.slice(1, n), ids[0]].join(comma)}`);
        assert.equal(status, 200);
        assert.deepEqual(data, Object.fromEntries([...ids.slice(1, n), ids[0]].slice(0, 100).map((id) => [id, id === ids[0] ? { lufs: -8 } : {}])), `${n} songs, ${comma}`);
      }
    }),

    it('however the list is written, somebody without an account gets in with starter songs only', async ({ call, member }) => {
      await member('Ada');
      const [{ tracks }] = JSON.parse(await fs.readFile(new URL('../resources/starter.json', import.meta.url), 'utf8')), free = tracks.flatMap((x) => x.yt), other = 'airbag00000';
      const many = (n) => Array.from({ length: n }, (_, i) => free[i % free.length]), as = (name, ids) => ids.map((id, i) => `${name(i)}=${id}`).join('&');
      for (const n of [20, 21, 100]) {
        for (const comma of [',', '%2C']) {
          const { status, data } = await call(`/api/loudness?ids=${many(n).join(comma)}`);
          assert.deepEqual([status, Object.keys(data).sort()], [200, [...new Set(many(n))].sort()], `${n} starter songs, ${comma}`);
        }
        for (const ids of [[...many(n - 1), other], [other, ...many(n - 1)]]) for (const [how, q] of Object.entries({
          commas: `ids=${ids.join(',')}`, 'commas that are encoded': `ids=${ids.join('%2C')}`, 'one by one': as(() => 'ids', ids), 'two lists': `ids=${ids.slice(0, 5)}&ids=${ids.slice(5)}`,
          'ids[]': as(() => 'ids[]', ids), 'ids[] of lists': `ids[]=${ids.slice(0, 5)}&ids[]=${ids.slice(5)}`, 'ids[0]': as((i) => `ids[${i}]`, ids), 'an object': as((i) => `ids[a${i}]`, ids), 'an object as well': `ids=${free[0]}&${as((i) => `ids[a${i}]`, ids)}`,
        })) assert.equal((await call(`/api/loudness?${q}`)).status, 401, `${how}, ${n}`);
      }
      for (const n of [100, 1000]) for (const comma of [',', '%2C']) assert.equal((await call(`/api/loudness?ids=${[...many(n), other].join(comma)}`)).status, 401, `nor behind ${n}, ${comma}`);
      assert.equal((await call(`/api/loudness?${as(() => 'ids', many(1000))}&ids=${other}`)).status, 401);
    }),

    it('switching it off goes with the person', async ({ call, member }) => {
      const me = call.as(await member('Ada'));
      assert.equal((await me('/api/account/preferences', { method: 'PATCH', body: { even: false } })).status, 200);
      assert.equal((await me('/api/home')).data.user.preferences.even, false);
      assert.equal((await me('/api/account/preferences', { method: 'PATCH', body: { even: 'no' } })).status, 422);
    }),
  ]);
});

test('a song that was saved for offline listening is as loud as YouTube said', { timeout: 60_000 }, async () => {
  const s = await stack({ SEEDEE_DOWNLOADS: '1' });
  try {
    const me = s.call.as(await s.member('Ada'));
    s.yt.loud.airbag00000 = { perceptualLoudnessDb: -7.5 };
    await me('/api/shelf', post({ id: 'MPREb_okcomp' }));
    await until(async () => (await me('/api/downloads')).data.jobs.MPREb_okcomp?.status === 'done', 'the record to be saved');
    const { data } = await me('/api/loudness?ids=airbag00000');
    assert.equal(data.airbag00000.lufs, -7.5);
    assert.ok(data.airbag00000.file, 'and from the folder');
  } finally { await s.close(); }
});
