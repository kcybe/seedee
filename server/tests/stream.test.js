// Finding a song's address (app/audio/stream.js): a made-up YouTube stands in for `fetch`, a little script for yt-dlp,
// and a player of a few lines goes through the real solver files.
import './empty_home.js';
import '../app/services/store.js'; // opened here, and not later in a folder of a test, which Windows then couldn’t delete
import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const SONG = 'songsongso1', OTHER = 'othersongs2';
const soon = (seconds = 6 * 3600) => Math.floor(Date.now() / 1000) + seconds;
const address = (name, more = '') => `https://rr1.googlevideo.com/videoplayback/${name}?expire=${soon()}${more}`;
const sound = (name, extra) => ({ mimeType: 'audio/webm; codecs="opus"', bitrate: 100, url: address(name), ...extra });
const hear = (...formats) => ({ playabilityStatus: { status: 'OK' }, streamingData: { adaptiveFormats: formats } });
const no = (reason, status = 'UNPLAYABLE') => ({ playabilityStatus: { status, reason } });
const BOT = () => no('Sign in to confirm you’re not a bot', 'LOGIN_REQUIRED');
const nameOf = (url) => new URL(url).pathname.split('/').pop();

// Enough of a player for the solver: a signature comes out backwards, and an n backwards behind `n-`.
const PLAYER = (sts = 20444) => `var _yt_player={};(function(g){var window=this;
g.config={signatureTimestamp:${sts}};
g.U=function(){this.q={}};
g.U.prototype.set=function(k,v){this.q[k]=v};
g.U.prototype.get=function(k){return this.q[k]};
g.U.prototype.turn=function(){if(this.q.n)this.q.n="n-"+this.q.n.split("").reverse().join("")};
g.build=function(url,key,sig){var u=new g.U();u.set(key,sig&&encodeURIComponent(decodeURIComponent(sig).split("").reverse().join("")));u.set("alr","yes");return u};
})(_yt_player);`;

// Stands in for yt-dlp. What it does is in plan.json beside it: by the client it is asked to be, or `plain`.
const YTDLP = `#!${process.execPath}
const fs = require('fs'), path = require('path'), args = process.argv.slice(2);
fs.appendFileSync(path.join(__dirname, 'asked'), JSON.stringify(args) + '\\n');
const as = /player_client=(\\w+)/.exec(args.join(' '))?.[1] ?? 'plain', plan = JSON.parse(fs.readFileSync(path.join(__dirname, 'plan.json')))[as] ?? {};
if (plan.hang) setInterval(() => {}, 1000);
else { process.stdout.write(plan.out ?? ''); process.stderr.write(plan.err ?? ''); process.exitCode = plan.out ? 0 : 1; }
`;

// Windows doesn't read the `#!` that makes the stand-in a program, so there Node is asked to run it.
if (process.platform === 'win32') {
  const { spawn } = childProcess;
  childProcess.spawn = (file, args, how) => (file.endsWith('.cjs') ? spawn(process.execPath, [file, ...args], how) : spawn(file, args, how));
  syncBuiltinESMExports();
}

let fresh = 0;
const real = globalThis.fetch, homes = [];
test.after(() => Promise.all(homes.map((home) => fs.rm(home, { recursive: true, force: true }))));
// A new YouTube, an empty folder and stream.js as if the server had just started. `say` is what each way answers:
// one that isn't in it has no sound to offer.
async function world({ say = {}, ytdlp, home } = {}) {
  if (!home) homes.push(home = await fs.mkdtemp(path.join(os.tmpdir(), 'seedee-stream-')));
  process.env.SEEDEE_HOME = home;
  delete process.env.YT_COOKIES_FILE;
  process.env.YTDLP_PATH = path.join(home, 'no-yt-dlp');
  if (ytdlp) {
    process.env.YTDLP_PATH = path.join(home, 'yt-dlp.cjs');
    await fs.writeFile(process.env.YTDLP_PATH, YTDLP, { mode: 0o755 });
    await fs.writeFile(path.join(home, 'plan.json'), JSON.stringify(ytdlp));
  }
  const w = {
    home, say, asked: [], sent: [], refused: {}, silent: new Set(), tv: '1111aaaa', scripts: { '1111aaaa': PLAYER() },
    ytdlp: async () => (await fs.readFile(path.join(home, 'asked'), 'utf8').catch(() => '')).split('\n').filter(Boolean).map((l) => JSON.parse(l)),
    count: (what) => w.asked.filter((a) => a === what).length,
  };
  const cfg = (more) => `<script>ytcfg.set(${JSON.stringify(more)});</script>`;
  globalThis.fetch = async (to, init = {}) => {
    const u = new URL(to), body = init.body && JSON.parse(init.body);
    const what = u.pathname.endsWith('/player') ? { VISIONOS: 'visionos', TVHTML5: 'tv', WEB_EMBEDDED_PLAYER: 'embedded' }[body.context.client.clientName]
      : u.pathname.startsWith('/embed/') ? 'embed page' : u.pathname === '/tv' ? 'tv page' : u.pathname.startsWith('/s/player/') ? 'script' : u.hostname.endsWith('googlevideo.com') ? 'probe' : u.pathname.split('/').pop();
    w.asked.push(what);
    w.sent.push({ what, url: u, headers: new Headers(init.headers), body });
    if (w.silent.has(what)) {
      const wake = setInterval(() => {}, 1000); // the time limit alone would not keep the test going
      return new Promise((_, stop) => init.signal.addEventListener('abort', () => { clearInterval(wake); stop(init.signal.reason); }));
    }
    const json = (v) => new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json' } });
    if (what === 'visitor_id') return json({ responseContext: { visitorData: 'we-have-met' } });
    if (what === 'tv page') return new Response(cfg({ PLAYER_JS_URL: `/s/player/${w.tv}/tv-player-es6.vflset/tv-player-es6.js` }));
    if (what === 'embed page') return new Response(cfg({ INNERTUBE_CONTEXT: { client: { clientName: 'WEB_EMBEDDED_PLAYER', clientVersion: '2.0', hl: 'de', visitorData: 'from-the-page' } }, WEB_PLAYER_CONTEXT_CONFIGS: { WEB_PLAYER_CONTEXT_CONFIG_ID_EMBEDDED_PLAYER: { jsUrl: `\/s\/player\/${w.tv}\/player_embed.vflset\/en_US\/base.js`, encryptedHostFlags: 'flags' } } }));
    if (what === 'script') { const js = w.scripts[u.pathname.split('/')[3]]; return new Response(js ?? '', { status: js ? 200 : 404 }); }
    if (what === 'probe') return new Response('x', { status: w.refused[nameOf(u)] ?? 206 });
    const answer = w.say[what] ?? hear();
    return json(typeof answer === 'function' ? answer(body) : answer);
  };
  w.stream = await import(`../app/audio/stream.js?${++fresh}`);
  return w;
}
test.afterEach(() => { globalThis.fetch = real; });
const fails = (promise, message) => assert.rejects(promise, (e) => { assert.deepEqual([e.message, e.status], [message, 502]); return true; });

test('the first way is the cheapest: one request for the player, and the address is tried', async () => {
  const w = await world({ say: { visionos: hear(sound('plain')) } });
  assert.equal(nameOf(await w.stream.audioUrl(SONG)), 'plain');
  assert.deepEqual(w.asked, ['visitor_id', 'visionos', 'probe']);
  const [, player, probe] = w.sent;
  assert.equal(player.headers.get('x-youtube-client-name'), '101');
  assert.equal(player.headers.get('x-goog-visitor-id'), 'we-have-met');
  assert.equal(player.body.videoId, SONG);
  assert.equal(probe.headers.get('range'), 'bytes=0-0');
});

test('the television’s address has its signature and n answered by the player, which is kept for next time', async () => {
  const cipher = new URLSearchParams({ s: 'abcdef', sp: 'sig', url: address('signed', '&n=12345') }).toString();
  const w = await world({ say: { tv: hear(sound('signed', { url: undefined, signatureCipher: cipher })) } });
  const url = new URL(await w.stream.audioUrl(SONG));
  assert.deepEqual([url.searchParams.get('sig'), url.searchParams.get('n')], ['fedcba', 'n-54321']);
  assert.equal(w.sent.find((s) => s.what === 'tv').body.playbackContext.contentPlaybackContext.signatureTimestamp, 20444);
  assert.equal(w.sent.find((s) => s.what === 'script').url.pathname, '/s/player/1111aaaa/tv-player-ias.vflset/tv-player-ias.js');
  const kept = await fs.readdir(path.join(w.home, 'Tools', 'player'));
  assert.equal(kept.length, 1);
  assert.match(kept[0], /^1111aaaa-tv\.[0-9a-f]{8}\.json$/);

  // a server that was started again has it already
  const again = await world({ home: w.home, say: w.say });
  assert.equal(new URL(await again.stream.audioUrl(OTHER)).searchParams.get('n'), 'n-54321');
  assert.equal(again.count('script'), 0);
});

test('when the newest player can’t be prepared, the one from before answers', async () => {
  const say = { tv: hear(sound('old', { url: address('old', '&n=abc') })) };
  const w = await world({ say });
  await w.stream.audioUrl(SONG);
  const later = await world({ home: w.home, say });
  later.tv = '2222bbbb';
  later.scripts = { '2222bbbb': 'var nothing = 1; // signatureTimestamp:20999' };
  assert.equal(new URL(await later.stream.audioUrl(SONG)).searchParams.get('n'), 'n-cba');
  assert.equal(later.count('script'), 1);
  await later.stream.audioUrl(OTHER);
  assert.equal(later.count('script'), 1, 'it is not tried again for the next song');

  // but not for ever
  const [file] = await fs.readdir(path.join(w.home, 'Tools', 'player')), long = new Date(Date.now() - 4 * 864e5);
  await fs.utimes(path.join(w.home, 'Tools', 'player', file), long, long);
  const stale = await world({ home: w.home, say });
  stale.tv = '2222bbbb';
  stale.scripts = later.scripts;
  await fails(stale.stream.audioUrl(SONG), 'yt-dlp is not installed');
});

test('the embedded player gives the plain file, asked the way its page says', async () => {
  const file = { mimeType: 'video/mp4; codecs="avc1.42001E, mp4a.40.2"', bitrate: 500, url: address('mp4', '&n=xyz') };
  const w = await world({ say: { visionos: BOT, tv: BOT, embedded: { playabilityStatus: { status: 'OK' }, streamingData: { formats: [file], adaptiveFormats: [sound('needs-a-token')] } } } });
  const url = new URL(await w.stream.audioUrl(SONG));
  assert.deepEqual([nameOf(url), url.searchParams.get('n')], ['mp4', 'n-zyx']);
  const { body, headers } = w.sent.find((s) => s.what === 'embedded');
  assert.deepEqual(body.context.thirdParty, { embedUrl: 'https://www.reddit.com/' });
  assert.equal(body.context.client.hl, 'en');
  assert.deepEqual(body.playbackContext.contentPlaybackContext, { html5Preference: 'HTML5_PREF_WANTS', signatureTimestamp: 20444, encryptedHostFlags: 'flags' });
  assert.equal(headers.get('x-goog-visitor-id'), 'from-the-page');
});

test('yt-dlp is the last, first as it is and then as the embedded web player, with the cookies if there are any', async () => {
  const w = await world({ ytdlp: { plain: { err: 'ERROR: [youtube] songsongso1: Requested format is not available\n' }, web_embedded: { out: `${address('from-ytdlp')}\n` } } });
  await fs.writeFile(path.join(w.home, 'cookies.txt'), '# Netscape HTTP Cookie File\n');
  assert.equal(nameOf(await w.stream.audioUrl(SONG)), 'from-ytdlp');
  assert.deepEqual(w.asked.filter((a) => ['visionos', 'tv', 'embed page'].includes(a)), ['visionos', 'tv', 'embed page']);
  const [plain, second] = await w.ytdlp();
  assert.ok(!plain.join(' ').includes('player_client') && second.join(' ').includes('player_client=web_embedded'));
  assert.equal(plain[plain.indexOf('--cookies') + 1], path.join(w.home, 'cookies.txt'));
  assert.equal(plain.at(-1), `https://www.youtube.com/watch?v=${SONG}`);
  assert.ok(w.sent.every((s) => !s.headers.has('cookie')), 'only yt-dlp reads them');
});

test('of the sounds there are: the original, never a flattened one, Opus, then the most bits', async () => {
  const track = (displayName, audioIsDefault) => ({ audioTrack: { displayName, audioIsDefault } });
  const pick = async (...formats) => {
    const w = await world({ say: { visionos: hear(...formats) } });
    const name = nameOf(await w.stream.audioUrl(SONG));
    return name;
  };
  const aac = (name, extra) => sound(name, { mimeType: 'audio/mp4; codecs="mp4a.40.2"', ...extra });
  assert.equal(await pick(sound('dub', { bitrate: 900, ...track('Deutsch', true) }), aac('original', track('English original')), sound('told', { ...track('English descriptive') })), 'original');
  assert.equal(await pick(sound('flat', { bitrate: 900, isDrc: true }), sound('as-it-was')), 'as-it-was');
  assert.equal(await pick(aac('aac', { bitrate: 900 }), sound('opus', { bitrate: 100 })), 'opus');
  assert.equal(await pick(sound('small', { bitrate: 100 }), sound('large', { bitrate: 200, averageBitrate: 160 }), sound('middle', { averageBitrate: 130 })), 'large');
  assert.equal(await pick({ mimeType: 'video/webm', bitrate: 999, url: address('picture') }, sound('sound')), 'sound');
});

test('an address is kept until shortly before it ends, and two who ask at once cause one search', async () => {
  const w = await world({ say: { visionos: hear(sound('kept')) } });
  const [a, b] = await Promise.all([w.stream.audioUrl(SONG), w.stream.resolveVideo(SONG)]);
  assert.equal(a, b);
  assert.equal(await w.stream.audioUrl(SONG), a);
  assert.equal(w.count('visionos'), 1);
  await w.stream.resolveVideo(SONG, { force: true });
  assert.equal(w.count('visionos'), 2);

  // ten minutes and a second from its end: good for one second more
  w.say.visionos = () => hear(sound('short', { url: `https://rr1.googlevideo.com/videoplayback/short?expire=${soon(601)}` }));
  await w.stream.audioUrl(OTHER);
  await w.stream.audioUrl(OTHER);
  assert.equal(w.count('visionos'), 3);
  await new Promise((ok) => setTimeout(ok, 1100));
  w.say.visionos = hear(sound('next'));
  assert.equal(nameOf(await w.stream.audioUrl(OTHER)), 'next');

  // one that is about to run out is not handed out at all
  w.say.visionos = hear(sound('ending', { url: `https://rr1.googlevideo.com/videoplayback/ending?expire=${soon(120)}` }));
  await fails(w.stream.audioUrl('endingsong3'), 'yt-dlp is not installed');
  assert.equal(w.count('probe'), 4, 'nor even tried');
});

test('no more than a few dozen addresses are kept', async () => {
  const w = await world({ say: { visionos: hear(sound('one')) } });
  const ids = Array.from({ length: 49 }, (_, i) => `song${String(i).padStart(7, '0')}`);
  for (const id of ids) await w.stream.audioUrl(id);
  await w.stream.audioUrl(ids[48]);
  assert.equal(w.count('visionos'), 49);
  await w.stream.audioUrl(ids[0]);
  assert.equal(w.count('visionos'), 50, 'the oldest was let go');
});

test('a refused address is looked for again, by another way if it was forbidden', async () => {
  const w = await world({ say: { visionos: hear(sound('first')), tv: hear(sound('second')) } });
  assert.equal(nameOf(await w.stream.audioUrl(SONG)), 'first');
  assert.equal(nameOf(await w.stream.audioUrl(SONG, 0)), 'first', 'no answer says nothing about the way');
  assert.equal(nameOf(await w.stream.audioUrl(SONG, 410)), 'first');
  assert.equal(w.count('visionos'), 3);
  assert.equal(nameOf(await w.stream.audioUrl(SONG, 403)), 'second');
  assert.equal(nameOf(await w.stream.audioUrl(SONG)), 'second');
  assert.equal(nameOf(await w.stream.audioUrl(OTHER)), 'first', 'that was about one song');

  // and a way that was refused is still better than none
  w.say.tv = no('Video unavailable');
  assert.equal(nameOf(await w.stream.audioUrl(SONG, null)), 'first');
});

test('an address that is forbidden at the first byte leads to the next way', async () => {
  const w = await world({ say: { visionos: hear(sound('shut')), tv: hear(sound('open')) } });
  w.refused.shut = 403;
  assert.equal(nameOf(await w.stream.audioUrl(SONG)), 'open');
  w.refused.shut = undefined;
  assert.equal(nameOf(await w.stream.audioUrl(OTHER)), 'shut');
});

test('a way that wants a sign-in is left alone for a while', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const w = await world({ say: { visionos: BOT, tv: hear(sound('tv')) } });
  await w.stream.audioUrl(SONG);
  await w.stream.audioUrl(OTHER);
  assert.equal(w.count('visionos'), 1);
  assert.equal(w.count('tv'), 2);
  assert.equal(w.count('visitor_id'), 2, 'and it comes back as somebody new');
  t.mock.timers.tick(5 * 60_000 + 1);
  await w.stream.audioUrl('thirdsongs3');
  assert.equal(w.count('visionos'), 2);

  // when every way wants one, nobody is asked again for the next song
  const all = await world({ say: { visionos: BOT, tv: BOT, embedded: BOT }, ytdlp: { plain: { err: 'ERROR: Sign in to confirm you’re not a bot\n' }, web_embedded: { err: 'ERROR: Sign in to confirm you’re not a bot\n' } } });
  await fails(all.stream.audioUrl(SONG), 'YouTube wants somebody to sign in first.');
  const asked = all.asked.length;
  await fails(all.stream.audioUrl(OTHER), 'YouTube wants somebody to sign in first.');
  assert.deepEqual([all.asked.length, (await all.ytdlp()).length], [asked, 2]);
});

test('what people are told when nothing works', async () => {
  const told = async (say, message, ytdlp) => {
    const w = await world({ say, ytdlp });
    await fails(w.stream.audioUrl(SONG), message);
  };
  const AGE = 'YouTube only plays this track for adults who are signed in.', REGION = 'YouTube doesn’t play this track in this country.', WALL = 'YouTube wants somebody to sign in first.';
  await told({ visionos: no('Sign in to confirm your age', 'LOGIN_REQUIRED'), tv: BOT }, AGE);
  await told({ visionos: BOT, tv: { playabilityStatus: { status: 'UNPLAYABLE', reason: 'Video unavailable', errorScreen: { playerErrorMessageRenderer: { subreason: { runs: [{ text: 'The uploader has not made this video available in your country' }] } } } } } }, REGION);
  await told({ visionos: no('Video unavailable'), tv: BOT, embedded: no('Playback on other websites has been disabled') }, WALL);
  await told({ visionos: no('This video is private', 'LOGIN_REQUIRED') }, 'Could not get audio for this track: This video is private');
  await told({ visionos: no('Video unavailable') }, 'Could not get audio for this track: Video unavailable');
  await told({}, 'yt-dlp is not installed');
  await told({ visionos: { playabilityStatus: { status: 'OK' }, videoDetails: { videoId: OTHER }, streamingData: { adaptiveFormats: [sound('another')] } } }, 'yt-dlp is not installed');
  await told({ visionos: hear(sound('elsewhere', { url: 'https://example.com/a' })) }, 'yt-dlp is not installed');
  const refusing = (err) => ({ plain: { err }, web_embedded: { err } });
  await told({}, AGE, refusing('WARNING: x\nERROR: [youtube] songsongso1: Sign in to confirm your age. This video may be inappropriate for some users.\n'));
  await told({}, WALL, refusing('ERROR: [youtube] songsongso1: Sign in to confirm you’re not a bot.\n'));
  await told({}, 'Could not get audio for this track: This video has been removed', refusing('ERROR: [youtube] songsongso1: This video has been removed\n'));
  await told({ visionos: hear(sound('elsewhere', { url: 'https://example.com/a' })) }, 'Could not get audio for this track: The address was not one of YouTube’s', refusing(''));
  const w = await world();
  await assert.rejects(w.stream.resolveVideo('../../etc/passwd'), (e) => e.status === 400);
  await assert.rejects(w.stream.audioUrl('short', 403), (e) => e.status === 400);
  assert.deepEqual(w.asked, []);
});

test('nothing hangs when YouTube, the player or yt-dlp never answers', { timeout: 30_000 }, async () => {
  const w = await world({ ytdlp: { plain: { hang: true }, web_embedded: { out: `${address('at-last')}\n` } }, say: { tv: hear(sound('tv')), embedded: hear() } });
  w.scripts['1111aaaa'] = 'var _yt_player={};(function(g){var window=this;for(;;){}})(_yt_player); // signatureTimestamp:20444';
  Object.assign(w.stream.LIMITS, { ask: 100, script: 200, solve: 1500, ytdlp: 500 });
  for (const what of ['visitor_id', 'visionos', 'embed page']) w.silent.add(what);
  const from = Date.now();
  assert.equal(nameOf(await w.stream.audioUrl(SONG)), 'at-last');
  assert.ok(Date.now() - from < 8000, `it took ${Date.now() - from} ms`);
  for (const what of ['tv page', 'script', 'probe']) w.silent.add(what);
  await assert.rejects(w.stream.audioUrl(OTHER), { status: 502 });
});
