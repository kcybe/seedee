import './empty_home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { findDisc, cropDisc } from '../app/scans/artwork.js';
import { ARTIST_ID, VIDEO_ID } from '../app/services/ids.js';
import { baseTitle, core, fold, keyFor, lead, likeness, plain } from '../app/services/names.js';
import { roomColor } from '../app/services/palette.js';
import { YouTube, artistsFor, shelfFor } from '../app/services/youtube.js';
import starter from '../resources/starter.json' with { type: 'json' };
import { KENDRICK, FAN, youtube } from './youtube.js';

test('record keys ignore punctuation, case and leading artists', () => {
  assert.equal(keyFor('Daft Punk', 'Discovery'), 'daft punk|discovery');
  assert.equal(keyFor('A$AP Rocky & Drake', 'LONG.LIVE.A$AP'), 'asap rocky|longliveasap');
  assert.equal(lead('Kendrick Lamar & SZA'), 'Kendrick Lamar');
  assert.equal(plain('good kid, m.A.A.d city (Deluxe)'), 'good kid, maad city');
});

test('edition suffixes do not stop a scan lookup', () => {
  assert.equal(baseTitle('DAMN. COLLECTORS EDITION.'), 'damn');
  assert.equal(baseTitle('good kid, m.A.A.d city (Deluxe)'), 'good kid, maad city');
  assert.equal(baseTitle('Discovery (Remastered 2011)'), 'discovery');
  assert.equal(baseTitle('25'), '25');
});

test('song titles and upload likeness', () => {
  assert.equal(core('HUMBLE. (feat. Zacari)'), 'HUMBLE.');
  assert.equal(fold('Beyoncé & JAY-Z'), 'beyonce and jay-z');
  assert.ok(likeness({ artist: 'Kendrick Lamar', title: 'HUMBLE.', s: 177 }, { artist: 'Kendrick Lamar - Topic', title: 'HUMBLE.', s: 177 }) > 0);
  assert.equal(likeness({ artist: 'Kendrick Lamar', title: 'HUMBLE.', s: 177 }, { artist: 'Karaoke Hits', title: 'HUMBLE. (Karaoke)', s: 177 }), 0);
  assert.equal(likeness({ artist: 'Daft Punk', title: 'One More Time', s: 320 }, { artist: 'Daft Punk', title: 'One More Time (Live)', s: 320 }), 0);
  // a label's upload counts when its title names the artist, and not when it doesn't
  assert.ok(likeness({ artist: 'Drake', title: '9', s: 256 }, { artist: 'Young Money Entertainment', title: 'Drake - 9', s: 256 }) > 0);
  assert.equal(likeness({ artist: 'Drake', title: '9', s: 256 }, { artist: 'Young Money Entertainment', title: '9', s: 256 }), 0);
  assert.equal(likeness({ artist: 'Drake', title: '9', s: 256 }, { artist: 'Drake', title: '9', s: 400 }), 0);
});

test('search shelf picks the record, or the record holding the matching song', () => {
  const album = (id, title, artist, kind = 'Album', year = 2017) => ({ id, title, artist, kind, year, art: 'https://example/art' });
  const song = (title, lead, album, albumTitle = album) => ({ id: 'v' + title, title, artist: lead, lead, plays: 1e8, album: { id: 'MPREb_' + album, title: albumTitle }, s: 200, art: 'https://example/art' });
  const albums = [album('MPREb_damn', 'DAMN.', 'Kendrick Lamar'), album('MPREb_other', 'Other', 'Someone')];
  const songs = [song('HUMBLE.', 'Kendrick Lamar', 'damn', 'DAMN.')];
  const { named, discs } = shelfFor('kendrick lamar humble', albums, songs);
  assert.equal(named, false);
  assert.equal(discs[0].title, 'DAMN.');
  assert.equal(discs[0].pick.title, 'HUMBLE.');
  const many = [
    song('HUMBLE.', 'Kendrick Lamar', 'damn', 'DAMN.'),
    song('DNA.', 'Kendrick Lamar', 'dna', 'DAMN.'),
    song('Alright', 'Kendrick Lamar', 'tpab', 'To Pimp a Butterfly'),
    song('Money Trees', 'Kendrick Lamar', 'gkmc', 'good kid, m.A.A.d city'),
  ];
  const artist = shelfFor('kendrick lamar', albums, many);
  assert.equal(artist.named, true);
  assert.equal(artist.discs[0].artist, 'Kendrick Lamar');
  assert.ok(artist.discs.some((d) => d.title === 'DAMN.'));
});

test('disc finder locates and crops a pressed CD', async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600">
    <rect width="600" height="600" fill="#f0f0f0"/>
    <circle cx="305" cy="298" r="282" fill="#242424"/>
    <circle cx="305" cy="298" r="280" fill="#e8e8e8"/>
    <circle cx="305" cy="298" r="272" fill="#1e1e1e"/>
    <circle cx="305" cy="298" r="44" fill="#f0f0f0"/>
  </svg>`;
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  const c = await findDisc(buf);
  assert.ok(Math.abs(c.cx - 305 / 600) < 0.03, `cx ${c.cx}`);
  assert.ok(Math.abs(c.cy - 298 / 600) < 0.03, `cy ${c.cy}`);
  assert.ok(c.r > 0.44 && c.r < 0.5, `r ${c.r}`);
  assert.ok(c.rim > 3 && c.hole > 5, `rim ${c.rim}, hole ${c.hole}`);
  const jpg = await cropDisc(buf, c);
  const meta = await sharp(jpg).metadata();
  assert.equal(meta.format, 'jpeg');
  assert.equal(meta.width, 1024);
  assert.equal(meta.height, 1024);
});

test('room palette carries the cover colour', async () => {
  const red = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#cc2233"/></svg>')).jpeg().toBuffer();
  const room = roomColor(red);
  assert.match(room, /^#[0-9a-f]{6}$/);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(room.slice(i, i + 2), 16));
  assert.ok(r > g + 40 && r > b + 20, `expected a red room, got ${room}`);
  assert.equal(roomColor(Buffer.from('not an image')), '#c9c6c0');
  // a video's thumbnail has black edges that the case doesn't show
  const wide = await sharp({ create: { width: 120, height: 90, channels: 3, background: '#000' } }).composite([{ input: { create: { width: 90, height: 90, channels: 3, background: '#cc2233' } }, left: 15, top: 0 }]).jpeg({ quality: 95 }).toBuffer();
  assert.equal(roomColor(wide).slice(0, 2), room.slice(0, 2));
});

test('video ids are checked before touching the network', () => {
  assert.ok(VIDEO_ID.test('REtSNvjxBXE'));
  assert.ok(VIDEO_ID.test('q50SwIodCwg'));
  assert.equal(VIDEO_ID.test('../etc/passwd'), false);
  assert.equal(VIDEO_ID.test('short'), false);
});

test('a search finds the artist it names', () => {
  const list = ['Frank Ocean', 'Ocean Alley', 'Radiohead', 'Thom Yorke', 'Tyler, The Creator'].map((name) => ({ id: name, name, art: 'x' })), found = (q) => artistsFor(q, list).map((a) => a.name);
  assert.deepEqual(found('radiohead'), ['Radiohead']);
  assert.deepEqual(found('frank ocean blonde'), ['Frank Ocean']);
  assert.deepEqual(found('tyler'), ['Tyler, The Creator']);
  assert.deepEqual(found('humble'), []);
});

test('an artist comes with every record, once', async () => {
  const yt = await youtube(), line = new YouTube(yt.url);
  const [a, again] = await Promise.all([line.artist(KENDRICK), line.artistNamed('kendrick lamar')]);
  assert.deepEqual(a.discs.map((d) => [d.id, d.kind, d.year]), [['MPREb_morale', 'Album', 2022], ['MPREb_damnce', 'Album', 2017]]);
  assert.deepEqual(a.related.map((r) => r.name), ['Radiohead', 'Baby Keem']);
  assert.equal(a.related[1].id, FAN);
  assert.equal(again.id, KENDRICK);
  assert.equal(await line.artistNamed('Nobody'), null);
  // many at once wait for each other and all arrive
  assert.deepEqual((await Promise.all(Array.from({ length: 6 }, () => line.album('MPREb_kida00')))).map((r) => r.tracks.length), Array(6).fill(2));
  await assert.rejects(line.album('MPREb_nowhere'), { status: 404 });
  yt.down = true;
  await assert.rejects(line.artist(KENDRICK), /answered 500/);
  yt.close();
});

test('lyrics are asked for on the same line, after everybody else, and rest with it', async () => {
  const { YouTube: Resting } = await import('../app/services/youtube.js?resting'), stop = new AbortController(), asked = []; let status = () => 200; // its rest is its own
  const line = new Resting('http://music.x', async (url, { body }) => {
    const { videoId, query, browseId, context } = JSON.parse(body); if (!url.includes('visitor_id')) asked.push(videoId ?? query ?? browseId);
    await new Promise((ok) => setTimeout(ok, 30)); if (videoId) stop.abort();
    return new Response(videoId === 'song0' ? '{"tab":{"browseId":"MPLYt0"}}' : '{}', { status: status(context.client.clientName) });
  });
  await Promise.allSettled([line.lyrics('song1'), line.artistNamed('one'), line.artistNamed('two'), line.lyrics('song2'), line.lyrics('song3', stop.signal), line.artistNamed('three'), line.artistNamed('four')]);
  assert.deepEqual(asked, ['song1', 'one', 'two', 'three', 'four', 'song2'], 'and not when nobody waits for them any more');
  // YouTube can turn away the app for phones, which gets the lyrics, without a pause for the rest
  asked.length = 0; status = (client) => (client === 'ANDROID_MUSIC' ? 403 : 200); await assert.rejects(line.lyrics('song0'), /answered 403/); await line.artistNamed('six'); assert.deepEqual(asked, ['song0', 'MPLYt0', 'six']);
  asked.length = 0; status = () => 429; await assert.rejects(line.artistNamed('five'), { status: 503 });
  await assert.rejects(line.lyrics('song4'), { status: 503 }); assert.deepEqual(asked, ['five']);
});

test('the starter disc is Kid A, complete', () => {
  assert.deepEqual(starter.map((a) => [a.slug, a.title, a.tracks.length]), [['kid-a', 'Kid A', 11]]);
  for (const a of starter) {
    assert.match(a.lead.id, ARTIST_ID, a.slug);
    assert.ok(a.tracks.length && a.tracks.every((t) => t.yt.length && t.yt.every((id) => VIDEO_ID.test(id))), a.slug);
  }
});
