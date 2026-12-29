// A small YouTube Music for the tests: a few records, an artist, a video that is on no album, and a red cover.
import http from 'node:http';
import { updateBuffer } from 'music-metadata';
import sharp from 'sharp';
import { pageOf, radio, replayed, shazam } from './discovery_world.js';

const run = (text, id) => ({ text, ...(id && { navigationEndpoint: { browseEndpoint: { browseId: id } } }) });
export const runs = (text, id) => ({ runs: [run(text, id)] });
export const thumbs = (name) => ({ thumbnails: [{ url: `https://yt3.ggpht.com/${name}=w120-h120-l90-rj` }] });
export const two = (id, title, subtitle, extra) => ({ musicTwoRowItemRenderer: { title: runs(title), subtitle: runs(subtitle), navigationEndpoint: { browseEndpoint: { browseId: id } }, thumbnail: thumbs(title.replace(/\W/g, '')), ...extra } });
export const shelfOf = (items, more) => ({ musicCarouselShelfRenderer: { header: { title: more ? { runs: [{ text: 'x', navigationEndpoint: { browseEndpoint: { browseId: more, params: 'p' } } }] } : runs('x') }, contents: items } });
const cell = (text) => ({ musicResponsiveListItemFlexColumnRenderer: { text } });
export const artistRow = (id, name) => ({ musicResponsiveListItemRenderer: { flexColumns: [cell(runs(name))], navigationEndpoint: { browseEndpoint: { browseId: id } }, thumbnail: thumbs(name.replace(/\W/g, '')) } });
const songRow = (id, title, artist, album, length) => ({ musicResponsiveListItemRenderer: { playlistItemData: { videoId: id }, flexColumns: [cell(runs(title)), cell({ runs: [run(artist), run(' • '), ...(album ? [run(album.title, album.id), run(' • ')] : []), run(length)] })], ...(album && { thumbnail: thumbs('cover') }) } });
const track = (id, title, length) => ({ musicResponsiveListItemRenderer: { playlistItemData: { videoId: id }, flexColumns: [cell(runs(title))], fixedColumns: [{ musicResponsiveListItemFixedColumnRenderer: { text: runs(length) } }] } });
const record = (title, artist, artistId, year, tracks) => ({ head: { musicResponsiveHeaderRenderer: { title: runs(title), straplineTextOne: runs(artist, artistId), subtitle: runs(`Album • ${year}`), thumbnail: thumbs('cover') } }, tracks });

export const RADIOHEAD = 'UCr_iyUANcn9OX_yy9piYoLw', FAN = 'UC' + 'f'.repeat(22), KENDRICK = 'UCprAFmT0C6O4X0ToEXpeFTQ';
const artistPage = (name, items, related = []) => ({ header: { musicImmersiveHeaderRenderer: { title: runs(name), thumbnail: thumbs(name), startRadioButton: { playlistId: `RDEM${name.replace(/\W/g, '')}` } } }, body: [shelfOf(items), shelfOf(related.map(([id, n]) => two(id, n, '9M monthly audience')))] });
export const LONG = 'Several Species of Small Furry Animals Gathered Together in a Cave and Grooving with a Pict';
const PAGES = {
  [RADIOHEAD]: artistPage('Radiohead', [two('MPREb_kida00', 'Kid A', 'Album • 2000'), two('MPREb_okcomp', 'OK Computer', 'Album • 1997'), two('MPREb_creep0', 'Creep', 'Single • 1992')]),
  [KENDRICK]: artistPage('Kendrick Lamar', [two('MPREb_morale', 'Mr. Morale', 'Album • 2022'), two('MPREb_damnce', 'DAMN. COLLECTORS EDITION.', 'Album • 2017')], [[RADIOHEAD, 'Radiohead'], [FAN, 'Baby Keem']]),
  MPREb_kida00: record('Kid A', 'Radiohead', RADIOHEAD, 2000, [track('everything0', 'Everything In Its Right Place', '4:11'), track('kida0000000', 'Kid A', '4:44')]),
  MPREb_okcomp: record('OK Computer', 'Radiohead', RADIOHEAD, 1997, [track('airbag00000', 'Airbag', '4:44'), track('paranoid000', 'Paranoid Android', '6:23')]),
  MPREb_damnce: record('DAMN. COLLECTORS EDITION.', 'Kendrick Lamar', KENDRICK, 2017, [track('humble00000', 'HUMBLE.', '2:57')]),
  MPREb_oddone: record('Who?/What: Where', 'AC/DC', RADIOHEAD, 1999, [track('interlude01', 'Interlude', '0:30'), track('oddsong0000', 'Yes/No: Maybe?', '3:00'), track('interlude02', 'Interlude', '0:40'), track('longsong000', LONG, '4:59')]),
  MPREb_symbol: record('?', 'Somebody Else', RADIOHEAD, 2018, [track('moonlight00', 'Moonlight', '2:15'), track('question000', '?', '1:00')]),
  MPREb_silent: record('Silence', 'Nobody', RADIOHEAD, 2001, []),
};
PAGES.MPREb_oddone.head.musicResponsiveHeaderRenderer.straplineTextOne.runs.push(run(' & Friends')); // two artists: the first leads
const ALL = { artists: 'EgWKAQIg', songs: 'EgWKAQII', videos: 'EgWKAQIQ' };
function found({ query, params }) {
  const is = (kind) => params.startsWith(ALL[kind]), q = query.toLowerCase();
  if (is('artists')) return [[RADIOHEAD, 'Radiohead'], [KENDRICK, 'Kendrick Lamar']].filter(([, n]) => n.toLowerCase().includes(q)).map((a) => artistRow(...a));
  if (is('songs')) return q.includes('humble') ? [songRow('humble00000', 'HUMBLE.', 'Kendrick Lamar', { id: 'MPREb_damnce', title: 'DAMN. COLLECTORS EDITION.' }, '2:57')] : q.includes('idioteque') ? [songRow('svwJTnZOaco', 'Idioteque', 'Radiohead', { id: 'MPREb_kida00', title: 'Kid A' }, '5:10')] : [];
  if (is('videos')) return q.includes('live') ? [songRow('livevideo00', 'Live at Home', 'Somebody', null, '58:00')] : q.includes('attic') ? [songRow('atticvideo0', 'Attic Tape', 'Somebody', null, '31:00')] : [];
  return [];
}

// Near silence.
const wav = (channels, seconds = 8) => {
  const rate = 8000, n = rate * channels * seconds, b = Buffer.alloc(44 + n, 128);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(channels, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * channels, 28); b.writeUInt16LE(channels, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  return b;
};
export const SONG = wav(2);
// The same as a file with tags, and a blue cover if asked for, or one of another colour, or this one.
export async function songFile({ mono = false, cover = false, size = 48, sound, ...tags } = {}) {
  const data = cover instanceof Uint8Array ? cover : cover && await sharp({ create: { width: size, height: size, channels: 3, background: cover === true ? '#22c' : cover } }).jpeg().toBuffer();
  return Buffer.from(await updateBuffer(sound ?? wav(mono ? 1 : 2), { ...tags, ...(cover && { picture: [{ data, format: 'image/jpeg', type: 'Cover (front)' }] }) }));
}
const AHEAD = 1 << 20; // of a long song about a minute is sent at once, so a browser never has all of it
function sound(req, res, { slow, song }) {
  const send = (b) => (b.length > AHEAD ? res.write(b.subarray(0, AHEAD)) : res.end(b));
  if (slow) return res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': SONG.length }).write(SONG.subarray(0, 1000)); // and then nothing
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? ''), head = { 'content-type': 'audio/wav', 'accept-ranges': 'bytes' };
  if (!m) { res.writeHead(200, { ...head, 'content-length': song.length }); return send(song); }
  const part = song.subarray(+m[1], m[2] ? +m[2] + 1 : undefined);
  res.writeHead(206, { ...head, 'content-length': part.length, 'content-range': `bytes ${m[1]}-${+m[1] + part.length - 1}/${song.length}` });
  if (m[2]) res.end(part); else send(part); // whoever asks for a piece gets it all
}

// Enough of a player for the solver: a signature comes out backwards, and an n backwards behind `n-`.
export const PLAYER = (sts = 20444) => `var _yt_player={};(function(g){var window=this;
g.config={signatureTimestamp:${sts}};
g.U=function(){this.q={}};
g.U.prototype.set=function(k,v){this.q[k]=v};
g.U.prototype.get=function(k){return this.q[k]};
g.U.prototype.turn=function(){if(this.q.n)this.q.n="n-"+this.q.n.split("").reverse().join("")};
g.build=function(url,key,sig){var u=new g.U();u.set(key,sig&&encodeURIComponent(decodeURIComponent(sig).split("").reverse().join("")));u.set("alr","yes");return u};
})(_yt_player);`;
// What `puzzle` has it answer: only the television gets a sound, whose signature and n that player has to turn round first.
const SOLVED = { sig: 'fedcba', n: 'n-54321' };
const puzzle = (id) => ({ mimeType: 'audio/webm; codecs="opus"', bitrate: 1, signatureCipher: new URLSearchParams({ s: 'abcdef', sp: 'sig', url: `https://rr1.googlevideo.com/videoplayback/${id}?n=12345` }).toString() });

// `asked` collects what was looked up. `down` makes it
// refuse everything (but not what goes to Shazam, if it is 'YouTube'), `silent` only songs, `refused` the uploads in it. `slow` never finishes a song, and
// the uploads in `cut` break off halfway. `lyrics` is what it answers about the words of an upload, `loud` what it says of its loudness. Songs last eight seconds, or what `lasting` says. With `large` a cover is as large as it is asked for, and small otherwise.
export async function youtube() {
  const red = await sharp({ create: { width: 48, height: 48, channels: 3, background: '#c22' } }).jpeg().toBuffer(), state = { asked: [], large: false, puzzle: false, refused: new Set(), silent: false, slow: false, down: false, refuseSong: new Set(), cut: new Set(), lyrics: {}, loud: {}, song: SONG, lasting(seconds) { this.song = wav(2, seconds); } };
  const server = http.createServer(async (req, res) => {
    const { pathname, searchParams } = new URL(req.url, 'http://x'), json = (v, status = 200) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(v));
    if (state.down && !(state.down === 'YouTube' && pathname.startsWith('/discovery/'))) return json({}, 500);
    if (pathname === '/oembed' && req.url.includes('attic')) return json({}, 401); // not to be shown elsewhere
    if (pathname === '/oembed') return json({ title: 'Live at Home', author_name: 'Somebody' });
    if (pathname === '/tv') return res.end('"PLAYER_JS_URL":"/s/player/1111aaaa/tv-player-es6.vflset/tv-player-es6.js"');
    if (pathname.startsWith('/s/player/')) return res.end(PLAYER());
    if (pathname.startsWith('/videoplayback/')) {
      if (state.puzzle && Object.entries(SOLVED).some(([k, v]) => searchParams.get(k) !== v)) return res.writeHead(403).end();
      // A one-byte probe passes, but the whole song is refused once: the next way of resolving it works.
      if (req.headers.range !== 'bytes=0-0' && state.refuseSong.delete(pathname.split('/').pop())) return res.writeHead(403).end();
      if (req.headers.range !== 'bytes=0-0' && state.cut.has(pathname.split('/').pop())) return res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': SONG.length }).write(SONG.subarray(0, SONG.length / 2), () => res.destroy());
      return sound(req, res, state);
    }
    const large = state.large && Number(/=w(\d{4})-/.exec(pathname)?.[1]), cover = large ? await sharp({ create: { width: large, height: large, channels: 3, background: '#c22' } }).jpeg().toBuffer() : red; // as large as it is asked for
    if (req.method === 'GET') return res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': cover.length }).end(cover);
    const body = JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString());
    if (pathname.endsWith('visitor_id')) return json({ responseContext: { visitorData: 'v' } });
    if (pathname.endsWith('/player') && state.puzzle) return json(body.context.client.clientName === 'TVHTML5' ? { playabilityStatus: { status: 'OK' }, streamingData: { adaptiveFormats: [puzzle(body.videoId)] } } : { playabilityStatus: { status: 'ERROR', reason: 'Not for this client' } });
    if (pathname.endsWith('/player')) return json(state.silent || state.refused.has(body.videoId) ? { playabilityStatus: { status: 'ERROR', reason: 'Video unavailable' } }
      : { playabilityStatus: { status: 'OK' }, streamingData: { adaptiveFormats: [{ mimeType: 'audio/webm; codecs="opus"', bitrate: 1, approxDurationMs: '8000', url: `https://rr1.googlevideo.com/videoplayback/${body.videoId}?dur=8` }] }, ...(state.loud[body.videoId] && { playerConfig: { audioConfig: state.loud[body.videoId] } }) });
    if (pathname.startsWith('/discovery/')) return json(shazam(body));
    if (body.browseId?.startsWith('MPLYt')) return json(state.lyrics[body.browseId] ?? {});
    // a radio, or what is known about one song: its lyrics, and where people go back to
    if (pathname.endsWith('/next')) { if (body.playlistId) state.asked.push(`next ${body.playlistId}`); return json(body.playlistId ? radio(body) : state.lyrics[body.videoId] ?? replayed()); }
    state.asked.push(body.browseId ?? body.query);
    json(body.browseId ? PAGES[body.browseId] ?? pageOf(body.browseId, { record, track, artistPage, two }) ?? {} : { found: found(body) });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return Object.assign(state, { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } });
}
