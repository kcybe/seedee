// Finds an address on googlevideo.com that plays the whole sound of a song. Four ways, the cheapest first: YouTube's player
// request as a client whose addresses need no JavaScript answered; as a television, whose addresses YouTube's own player
// script has to answer; as the embedded player; and last the yt-dlp program.
// The clients with their versions and user agents, which script of a player to take, how the solver is asked and the words
// that tell one refusal from another come from yt-dlp (github.com/yt-dlp/yt-dlp, yt_dlp/extractor/youtube/, Unlicense).
// The solver is yt-dlp-ejs, in ejs/.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { VIDEO_ID } from '../services/ids.js';
import { keepLoudness } from '../services/store.js';
import { UA } from './open.js';

export const LIMITS = { ask: 8_000, script: 20_000, solve: 30_000, ytdlp: 45_000 }; // ms, on everything that could hang
const SPARE = 10 * 60_000, UNDATED = 30 * 60_000, MOST = 48; // an address is let go of well before it ends: the song has to finish
const AWAY = 5 * 60_000; // how long what refused is left alone
const LOOK = 30 * 60_000, STILL = 3 * 864e5; // how often the newest player is looked for, and how long the one before will do

const HOME = process.env.SEEDEE_HOME, PLAYERS = path.join(HOME, 'Tools', 'player'), EJS = path.join(import.meta.dirname, 'ejs');
const YT = 'https://www.youtube.com', ELSEWHERE = 'https://www.reddit.com/'; // the embedded player has to be on some other site
const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.5 Safari/605.1.15,gzip(gfe)';
const VISIONOS = { number: '101', client: { clientName: 'VISIONOS', clientVersion: '1.02', deviceMake: 'Apple', deviceModel: 'RealityDevice17,1', osName: 'visionOS', osVersion: '26.5.23O471', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15' } };
const TV = { number: '7', client: { clientName: 'TVHTML5', clientVersion: '5.20260707', deviceMake: 'Samsung', deviceModel: 'UKS9800', osName: 'Tizen', osVersion: '2.4.0', userAgent: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 2.4.0) AppleWebKit/538.1 (KHTML, like Gecko) Version/2.4.0 TV Safari/538.1' } };

// ---------- why not ----------
const SHOWN = {
  age: 'YouTube only plays this track for adults who are signed in.',
  region: 'YouTube doesn’t play this track in this country.',
  wall: 'YouTube wants somebody to sign in first.',
  missing: 'yt-dlp is not installed',
};
const TELLING = ['missing', 'said', 'wall', 'region', 'age']; // the later, the more it says; what has no kind says least
const trouble = (message, kind) => Object.assign(new Error(message), { kind });
const kindOf = (words) => (/confirm your age|age[- ]restricted|inappropriate|age_(verification|check)_required/i.test(words) ? 'age'
  : /your (country|region|location)|not made this video available/i.test(words) ? 'region'
    : /not a bot|sign in to confirm|please sign in/i.test(words) && !/private/i.test(words) ? 'wall' : 'said');

// ---------- asking YouTube ----------
async function get(url, { ms = LIMITS.ask, ...init } = {}) {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
    if (r.ok) return r;
    await r.body?.cancel();
    throw trouble(`YouTube answered ${r.status}`);
  } catch (e) { throw e.name === 'TimeoutError' ? trouble('YouTube took too long to answer') : e; }
}
const page = async (url, headers) => (await get(url, { headers })).text();

const innertube = async (endpoint, number, client, body) => (await get(`${YT}/youtubei/v1/${endpoint}?prettyPrint=false`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'user-agent': client.userAgent ?? UA, origin: YT, 'x-youtube-client-name': number, 'x-youtube-client-version': client.clientVersion, ...(client.visitorData && { 'x-goog-visitor-id': client.visitorData }) },
  body: JSON.stringify(body),
})).json();

// YouTube is kinder to those it has met, so it is asked once for a visitor id.
let visitorId;
function visitor() {
  const client = { clientName: 'WEB', clientVersion: '2.20260708.00.00', hl: 'en' };
  return (visitorId ??= innertube('visitor_id', '1', client, { context: { client } }).then((d) => d.responseContext?.visitorData ?? '', () => { visitorId = undefined; return ''; }));
}

// What the answer says of how loud the upload is, in LUFS: `perceptualLoudnessDb`, or else `loudnessDb`, which is
// how far above -14 it is. It comes along with the address, and no more is asked for.
function loudnessOf({ perceptualLoudnessDb: heard, loudnessDb: above } = {}) {
  const lufs = Number.isFinite(heard) ? heard : Number.isFinite(above) ? above - 14 : NaN;
  return lufs > -70 && lufs < 5 ? lufs : null;
}

async function player(videoId, { number, client }, { context, playback } = {}) {
  const met = client.visitorData ?? await visitor(), as = { ...client, hl: 'en', ...(met && { visitorData: met }) }; // `en`, so that the original track is called that
  const d = await innertube('player', number, as, { context: { client: as, ...context }, videoId, playbackContext: { contentPlaybackContext: { html5Preference: 'HTML5_PREF_WANTS', ...playback } }, contentCheckOk: true, racyCheckOk: true });
  const s = d.playabilityStatus, more = s?.errorScreen?.playerErrorMessageRenderer?.subreason;
  if (s?.status !== 'OK') {
    const reason = s?.reason ?? s?.messages?.[0] ?? s?.status ?? 'YouTube said nothing about it';
    throw trouble(reason, kindOf([reason, s?.status, s?.desktopLegacyAgeGateReason && 'age-restricted', more?.simpleText, ...(more?.runs ?? []).map((r) => r.text)].join(' ')));
  }
  if (d.videoDetails && d.videoDetails.videoId !== videoId) throw trouble('YouTube answered about another video'); // it has been known to
  const lufs = loudnessOf(d.playerConfig?.audioConfig);
  if (lufs !== null) keepLoudness(videoId, lufs);
  return d;
}

// ---------- YouTube's player script ----------
// The solver as yt-dlp runs it: the libraries, a `require` that finds them, then the core. A player is two megabytes
// of JavaScript and takes seconds to read, so that happens on a thread of its own and the music goes on meanwhile.
const THREAD = `
const { workerData: { ejs, input }, parentPort } = require('node:worker_threads');
const { readFileSync } = require('node:fs'), vm = require('node:vm'), context = vm.createContext({ input, structuredClone }); // which the solver needs and a bare vm lacks
const run = (code) => vm.runInContext(code, context);
run(readFileSync(ejs + '/lib.min.js', 'utf8'));
run('function require(name) { return lib.lib[name]; }');
run(readFileSync(ejs + '/core.min.js', 'utf8'));
parentPort.postMessage(run('JSON.stringify(jsc.default(JSON.parse(input)))'));
`;
const inThread = (input) => new Promise((ok, no) => {
  const thread = new Worker(THREAD, { eval: true, execArgv: [], workerData: { ejs: EJS, input: JSON.stringify(input) } });
  const done = (settle, value) => { clearTimeout(timer); void thread.terminate(); settle(value); };
  const timer = setTimeout(() => done(no, trouble('YouTube’s player took too long')), LIMITS.solve);
  thread.on('message', (m) => done(ok, JSON.parse(m)));
  thread.on('error', (e) => done(no, trouble(`YouTube’s player could not be run: ${e?.message ?? e}`)));
  thread.on('exit', () => done(no, trouble('YouTube’s player stopped without a word')));
});

// The answers to a signature and an n, either of which may be missing.
async function solve(input, { sig, n }) {
  const asked = [['sig', sig], ['n', n]].filter(([, challenge]) => challenge);
  const out = await inThread({ ...input, requests: asked.map(([type, challenge]) => ({ type, challenges: [challenge] })) });
  const answers = asked.map(([type, challenge], i) => {
    const a = out.responses?.[i];
    if (a?.type !== 'result' || !a.data[challenge]) throw trouble(`YouTube’s player gave no answer to the ${type}`);
    return [type, a.data[challenge]];
  });
  return { ...Object.fromEntries(answers), code: out.preprocessed_player };
}

// Where the script of a page's player is. Whichever one the page names, yt-dlp takes the television's, or its `tcl` kind.
function playerOf(html) {
  const text = html.replaceAll('\\/', '/'), named = /"(?:PLAYER_JS_URL|jsUrl)":"([^"]+)"/.exec(text)?.[1] ?? text;
  const [, id, file] = /\/s\/player\/([\da-f]{8,})\/([\w./-]+?\.js)/i.exec(named) ?? [];
  if (!id) throw trouble('YouTube’s page names no player');
  const [kind, script] = file.includes('tcl') ? ['tcl', 'player_ias_tcl.vflset/en_US/base.js'] : ['tv', 'tv-player-ias.vflset/tv-player-ias.js'];
  return { name: `${id}-${kind}`, url: `${YT}/s/player/${id}/${script}` };
}

// Prepared players are kept, marked with the solver that made them: { sts, code }.
const MADE_BY = createHash('sha256').update(fs.readFileSync(path.join(EJS, 'core.min.js'))).digest('hex').slice(0, 8);
const fileOf = (name) => path.join(PLAYERS, `${name}.${MADE_BY}.json`);
const readPlayer = (file) => { try { const p = JSON.parse(fs.readFileSync(file, 'utf8')); return p.sts && p.code ? p : null; } catch { return null; } };
function onDisk() { // the latest seen first
  try {
    return fs.readdirSync(PLAYERS).filter((f) => f.endsWith('.json')).map((f) => path.join(PLAYERS, f))
      .map((file) => ({ file, seen: fs.statSync(file).mtimeMs })).sort((a, b) => b.seen - a.seen);
  } catch { return []; }
}

async function makePlayer({ name, url }) {
  const kept = readPlayer(fileOf(name));
  if (kept) return kept;
  const js = await (await get(url, { ms: LIMITS.script, headers: { 'user-agent': TV.client.userAgent } })).text();
  const sts = Number(/(?:signatureTimestamp|sts)\s*:\s*(\d{5,8})/.exec(js)?.[1]);
  if (!sts) throw trouble('YouTube’s player could not be read');
  // tried at once on a signature and an n of the usual lengths: a player the solver can't follow is no use
  const { code } = await solve({ type: 'player', player: js, output_preprocessed: true }, { sig: 'AOq0QJ8wRgIhAL'.repeat(8), n: 'ZdZIqFPQK-Ty8wId' });
  try {
    fs.mkdirSync(PLAYERS, { recursive: true });
    fs.writeFileSync(`${fileOf(name)}.new`, JSON.stringify({ sts, code }));
    fs.renameSync(`${fileOf(name)}.new`, fileOf(name));
    for (const { file } of onDisk().slice(2)) fs.rmSync(file, { force: true });
  } catch (e) { console.warn(`[stream] the prepared player was not kept: ${e.message}`); }
  return { sts, code };
}

const players = new Map(); // by name: a promise of one that is prepared
function prepare(where) {
  let job = players.get(where.name);
  if (job) return job;
  players.set(where.name, job = makePlayer(where));
  job.catch(() => setTimeout(() => players.delete(where.name), AWAY).unref()); // not all over again for the next song
  if (players.size > 2) players.delete(players.keys().next().value);
  return job;
}

// The player that `locate` finds, ready to answer; or, when that can't be had, the one from before.
async function playerFor(locate) {
  try {
    const where = await locate(), ready = await prepare(where);
    try { fs.utimesSync(fileOf(where.name), new Date(), new Date()); } catch { /* it is only in memory */ }
    return ready;
  } catch (e) {
    const last = onDisk().find(({ file }) => file.endsWith(`.${MADE_BY}.json`)), kept = last && Date.now() - last.seen < STILL && readPlayer(last.file);
    if (!kept) throw e;
    console.warn(`[stream] the newest player is no use (${e.message}), so the one before it answers`);
    return kept;
  }
}

let television; // where the television's player was last seen
async function televisionPlayer() {
  if (!television || Date.now() - television.at > LOOK) television = { ...playerOf(await page(`${YT}/tv`, { 'user-agent': TV.client.userAgent })), at: Date.now() };
  return television;
}

// ---------- choosing the sound ----------
const language = ({ audioTrack: t }) => (!t ? 2 : /descriptive/i.test(t.displayName) ? -1 : /original/i.test(t.displayName) ? 3 : t.audioIsDefault ? 1 : 0);
const opus = (f) => Number(/opus/.test(f.mimeType)), bits = (f) => f.averageBitrate || f.bitrate || 0;
// The original before a dub, never the flattened loudness (DRC), Opus before AAC, then the most bits.
const best = (formats) => formats.filter((f) => !f.isDrc && !f.drmFamilies && !f.targetDurationSec && f.type !== 'FORMAT_STREAM_TYPE_OTF')
  .sort((a, b) => language(b) - language(a) || opus(b) - opus(a) || bits(b) - bits(a))[0];
const soundOnly = (d) => (d.streamingData?.adaptiveFormats ?? []).filter((f) => f.mimeType?.startsWith('audio/'));

// The address of the best of these, with its signature and n answered by `ready`. Without one, only plain addresses will do.
async function addressOf(formats, ready) {
  const f = best(formats.filter((x) => x.url || (ready && x.signatureCipher)));
  if (!f) throw trouble('YouTube offered no sound that can be played');
  const cipher = new URLSearchParams(f.signatureCipher), url = new URL(f.url ?? cipher.get('url'));
  const sig = f.url ? null : cipher.get('s'), n = url.searchParams.get('n');
  if (!ready || !(sig || n)) return url.href;
  const answer = await solve({ type: 'preprocessed', preprocessed_player: ready.code }, { sig, n });
  if (sig) url.searchParams.set(cipher.get('sp') || 'signature', answer.sig);
  if (n) url.searchParams.set('n', answer.n);
  return url.href;
}

// ---------- the embedded player ----------
// The embed page's ytcfg carries the client version and encryptedHostFlags the
// WEB_EMBEDDED_PLAYER request needs. Read the last complete ytcfg.set({...}) object.
function embedConfig(html) {
  const marker = 'ytcfg.set(';
  let found = null;
  for (let at = html.indexOf(marker); at >= 0; at = html.indexOf(marker, at + 1)) {
    let i = at + marker.length;
    while (i < html.length && /\s/.test(html[i])) i++;
    if (html[i] !== '{') continue;
    const start = i;
    let depth = 0, quote = '', escaped = false;
    for (; i < html.length; i++) {
      const ch = html[i];
      if (quote) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === quote) quote = '';
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '{') depth++;
      else if (ch === '}' && --depth === 0) break;
    }
    if (depth !== 0) continue;
    try {
      const cfg = JSON.parse(html.slice(start, i + 1));
      if (cfg.INNERTUBE_CONTEXT) found = cfg;
    } catch { /* keep looking */ }
  }
  return found;
}

// Only the plain 360p file, picture and sound in one (`formats`): the rest it offers breaks off without a token.
async function embedded(videoId) {
  const html = await page(`${YT}/embed/${videoId}?html5=1`, { 'user-agent': SAFARI, referer: ELSEWHERE });
  const cfg = embedConfig(html);
  if (!cfg) throw trouble('YouTube’s embed page could not be read');
  const ready = await playerFor(async () => playerOf(html));
  const d = await player(videoId, { number: '56', client: { ...cfg.INNERTUBE_CONTEXT.client, userAgent: SAFARI } }, {
    context: { thirdParty: { embedUrl: ELSEWHERE } },
    playback: { signatureTimestamp: ready.sts, encryptedHostFlags: cfg.WEB_PLAYER_CONTEXT_CONFIGS?.WEB_PLAYER_CONTEXT_CONFIG_ID_EMBEDDED_PLAYER?.encryptedHostFlags },
  });
  return addressOf(d.streamingData?.formats ?? [], ready);
}

// ---------- yt-dlp ----------
function ytdlpPath() {
  if (process.env.YTDLP_PATH) return process.env.YTDLP_PATH;
  const local = path.join(HOME, 'Tools', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
  if (fs.existsSync(local)) return local;
  return 'yt-dlp';
}
function cookiesFile() {
  for (const p of [process.env.YT_COOKIES_FILE, path.join(HOME, 'cookies.txt')]) if (p && fs.existsSync(p)) return p;
  return null;
}

function ytdlp(videoId, client) {
  return new Promise((resolve, reject) => {
    const args = ['-f', 'bestaudio[format_id!*=drc]/best', '-g', '--no-playlist', '--no-warnings',
      '--js-runtimes', `node:${process.execPath}`,
      '--extractor-args', `youtube:skip=hls,dash${client ? `;player_client=${client}` : ''}`];
    const cookies = cookiesFile();
    if (cookies) args.push('--cookies', cookies);
    args.push(`${YT}/watch?v=${videoId}`);
    let out = '', err = '';
    const child = spawn(ytdlpPath(), args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); // no console window on Windows
    const fail = (message, kind) => { clearTimeout(timer); reject(trouble(message, kind)); }; // only the first word counts
    const timer = setTimeout(() => { child.kill('SIGKILL'); fail('yt-dlp took too long'); }, LIMITS.ytdlp);
    child.on('error', (e) => (e.code === 'ENOENT' ? fail(SHOWN.missing, 'missing') : fail(`could not start yt-dlp: ${e.message}`)));
    child.stdout.on('data', (b) => { out += b; if (out.length > 1 << 20) child.kill('SIGKILL'); });
    child.stderr.on('data', (b) => { err = (err + b).slice(-1 << 20); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        const line = out.split('\n').map((s) => s.trim()).find((s) => /^https?:\/\//.test(s));
        return line ? resolve(line) : fail('yt-dlp returned no address');
      }
      const lines = err.split('\n').map((s) => s.trim()).filter(Boolean);
      const reason = (lines.findLast((s) => s.startsWith('ERROR:')) ?? lines.at(-1) ?? '').replace(/^ERROR:\s*/, '').replace(/^\[youtube\]\s*[\w-]+:\s*/, '') || `yt-dlp exited with ${code}`;
      fail(reason, lines.length ? kindOf(reason) : undefined);
    });
  });
}

// ---------- the four ways ----------
const WAYS = [
  ['visionos', async (id) => addressOf(soundOnly(await player(id, VISIONOS)))],
  ['tv', async (id) => {
    const ready = await playerFor(televisionPlayer);
    return addressOf(soundOnly(await player(id, TV, { playback: { signatureTimestamp: ready.sts } })), ready);
  }],
  ['embedded', embedded],
  ['yt-dlp', (id) => ytdlp(id)],
  ['yt-dlp web_embedded', (id) => ytdlp(id, 'web_embedded')], // refused less often
];

// Until when an address may be handed out, after trying it with a request for its first byte.
async function tried(url) {
  const at = new URL(url), ends = Number(at.searchParams.get('expire')) * 1000;
  if (!at.hostname.endsWith('.googlevideo.com')) throw trouble('The address was not one of YouTube’s');
  const until = ends ? ends - SPARE : Date.now() + UNDATED;
  if (until <= Date.now()) throw trouble('The address was about to run out');
  await (await get(url, { headers: { 'user-agent': UA, range: 'bytes=0-0' } })).body?.cancel();
  return until;
}

const found = new Map(); // by video: { url, way, until }
const looking = new Map(); // by video: the search that is under way
const spurned = new Map(); // by video: the ways whose address was refused for it, and until when
const walled = new Map(); // by way: until when YouTube is taken to still want a sign-in from it
function keep(map, key, value) {
  map.delete(key);
  map.set(key, value);
  if (map.size > MOST) map.delete(map.keys().next().value);
}

async function search(videoId) {
  const last = (way) => Number(spurned.get(videoId)?.get(way) > Date.now());
  let told, missing = false;
  const note = (e) => { if (!told || TELLING.indexOf(e.kind) > TELLING.indexOf(told.kind)) told = e; };
  for (const [way, find] of [...WAYS].sort(([a], [b]) => last(a) - last(b))) {
    if (missing && way.startsWith('yt-dlp')) continue;
    if (walled.get(way) > Date.now()) { note(trouble(SHOWN.wall, 'wall')); continue; }
    const from = Date.now();
    try {
      const url = await find(videoId), until = await tried(url);
      console.log(`[stream] ${videoId} ${way}: found in ${Date.now() - from} ms`);
      return { url, way, until };
    } catch (e) {
      console.log(`[stream] ${videoId} ${way}: ${e.message} (${Date.now() - from} ms)`);
      if (e.kind === 'wall') { walled.set(way, Date.now() + AWAY); visitorId = undefined; } // and come back as somebody new
      missing ||= e.kind === 'missing';
      note(e);
    }
  }
  throw Object.assign(new Error(SHOWN[told.kind] ?? `Could not get audio for this track: ${told.message}`), { status: 502 });
}

/** The address of a song, or the one found earlier; `force` looks again. */
export async function resolveVideo(videoId, { force = false } = {}) {
  if (!VIDEO_ID.test(videoId)) throw Object.assign(new Error('That is not a song'), { status: 400 });
  const have = found.get(videoId);
  if (!force && have?.until > Date.now()) { keep(found, videoId, have); return have.url; }
  let job = looking.get(videoId); // whoever asks meanwhile waits for the same answer
  if (!job) {
    found.delete(videoId);
    looking.set(videoId, job = search(videoId).then((hit) => { keep(found, videoId, hit); return hit; }).finally(() => looking.delete(videoId)));
  }
  return (await job).url;
}

/** What openAudio asks. `refused` is what the last address answered, when it didn't work (0 or null for no answer). */
export async function audioUrl(videoId, refused) {
  const have = found.get(videoId);
  // 403 is about this song and this way: the same again would be refused again, so the others go first
  if (refused === 403 && have) keep(spurned, videoId, new Map(spurned.get(videoId)).set(have.way, Date.now() + AWAY));
  return resolveVideo(videoId, { force: refused !== undefined });
}
