// Full-song audio, resolved the way Meiro does it (github.com/elianiva/meiro, commit 9cbc710):
//   1. YouTube's VisionOS player request, which hands out ready-to-use audio URLs.
//   2. YouTube's TV player request. Its URLs carry `sig` and `n` challenges; the player's own
//      JavaScript is prepared once by yt-dlp-ejs and run in a Node VM to answer them.
//   3. The embedded player, asked through InnerTube with the page's own encryptedHostFlags. On
//      shared IPs where YouTube bot-walls the first two and yt-dlp's default clients, this still
//      returns the full song (a 360p MP4, played for its audio).
//   4. yt-dlp (-f bestaudio/best -g), with the embedded player as a second try when bot-walled.
//
// Resolved URLs live in memory for 30 minutes (or until shortly before they expire) and in-flight
// resolves are shared. proxy.js passes the audio on to the page.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { VIDEO_ID } from '../services/ids.js';

const HOME = process.env.SEEDEE_HOME;
const CACHE_DIR = path.join(HOME, 'Tools', 'player');
const MUSIC = 'https://music.youtube.com';
const BROWSER_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const VISIONOS_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const TV_UA = 'Mozilla/5.0 (SMART-TV; Linux; Tizen 2.4.0) AppleWebKit/538.1 (KHTML, like Gecko) Version/2.4.0 TV Safari/538.1';
const EMBED_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.5 Safari/605.1.15,gzip(gfe)';
const MUSIC_VERSION = '1.20250219.01.00';
const CLIENTS = {
  WEB_REMIX: { id: '67', version: MUSIC_VERSION, ua: BROWSER_UA },
  VISIONOS: { id: '101', version: '1.02', ua: VISIONOS_UA, device: { deviceMake: 'Apple', deviceModel: 'RealityDevice17,1', userAgent: VISIONOS_UA, osName: 'visionOS', osVersion: '26.5.23O471' } },
  TVHTML5: { id: '7', version: '5.20260707', ua: TV_UA, device: { deviceMake: 'Samsung', deviceModel: 'UKS9800', userAgent: TV_UA, osName: 'Tizen', osVersion: '2.4.0' } },
};

const seconds = (ms) => (Number(ms) > 0 ? Number(ms) / 1000 : 0);
const isBotWall = (e) => /not a bot|confirm you.?re not|sign in to confirm/i.test(String(e?.message ?? e));

// ---------- InnerTube identity ----------
let visitorData = '';
let visitorPromise = null;
async function visitor() {
  if (visitorData) return visitorData;
  if (!visitorPromise) visitorPromise = (async () => {
    const r = await fetch(`${MUSIC}/youtubei/v1/visitor_id?prettyPrint=false`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': BROWSER_UA, origin: MUSIC, referer: `${MUSIC}/`, 'x-youtube-client-name': '67', 'x-youtube-client-version': MUSIC_VERSION },
      body: JSON.stringify({ context: { client: { hl: 'en', gl: 'US', clientName: 'WEB_REMIX', clientVersion: MUSIC_VERSION } } }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) throw new Error(`YouTube visitor request answered HTTP ${r.status}`);
    const d = await r.json();
    visitorData = d.responseContext?.visitorData ?? '';
    return visitorData;
  })().catch((e) => { visitorPromise = null; throw e; }).finally(() => { visitorPromise = null; });
  return visitorPromise;
}

async function playerRequest(clientName, videoId, payload = {}) {
  const c = CLIENTS[clientName];
  const v = await visitor().catch(() => '');
  const context = {
    client: {
      hl: 'en', gl: 'US', clientName, clientVersion: c.version,
      ...(v && { visitorData: v }),
      ...(c.device ?? {}),
    },
  };
  const r = await fetch(`${MUSIC}/youtubei/v1/player?prettyPrint=false`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json', accept: 'application/json', 'user-agent': c.ua,
      origin: MUSIC, referer: `${MUSIC}/`,
      'x-youtube-client-name': c.id, 'x-youtube-client-version': c.version,
      ...(v && { 'x-goog-visitor-id': v }),
    },
    body: JSON.stringify({ ...payload, videoId, contentCheckOk: true, racyCheckOk: true, context }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!r.ok) {
    const e = new Error(`YouTube ${clientName} answered HTTP ${r.status}`);
    e.http = r.status;
    throw e;
  }
  return r.json();
}

function playability(d) {
  const s = d?.playabilityStatus;
  if (s?.status === 'OK') return;
  const e = new Error(`YouTube player says ${s?.status ?? 'UNKNOWN'}${s?.reason ? `: ${s.reason}` : ''}`);
  e.playability = s?.status ?? 'UNKNOWN';
  e.bot = isBotWall(s?.reason ?? '');
  throw e;
}

// ---------- choosing an audio format (same order as Meiro) ----------
// xtags protobuf: {1: "acont", 2: "original"} marks the original-language track.
const ORIGINAL_TRACK = Buffer.from('0a0561636f6e7412086f726967696e616c', 'hex');
const isOriginal = (xtags) => {
  if (!xtags) return false;
  try { return Buffer.from(xtags, 'base64url').includes(ORIGINAL_TRACK); } catch { return false; }
};
const isOpus = (f) => String(f.mimeType ?? '').startsWith('audio/webm');
const betterAudio = (a, b) => (isOpus(a) !== isOpus(b) ? isOpus(a) : (a.bitrate ?? 0) > (b.bitrate ?? 0) || (a.bitrate === b.bitrate && (a.audioBitrate ?? 0) > (b.audioBitrate ?? 0)));

async function audioFromPlayer(d, solver, { allowMuxed = false } = {}) {
  playability(d);
  const formats = d.streamingData?.adaptiveFormats ?? [];
  const usableOf = (list) => list.filter((f) => {
    if (f.isDrc) return false;
    return !!f.url || (!!solver && !!f.signatureCipher);
  });
  let usable = usableOf(formats.filter((f) => String(f.mimeType ?? '').startsWith('audio/')));
  // The embedded player only gives direct URLs for muxed (video+audio) formats; <audio> plays the sound.
  if (!usable.length && allowMuxed) usable = usableOf(d.streamingData?.formats ?? []).filter((f) => /mp4a|opus|audio\//i.test(String(f.mimeType ?? '')));
  if (!usable.length) throw new Error('YouTube listed no playable audio for this track');
  const original = usable.filter((f) => isOriginal(f.xtags));
  const byDefault = usable.filter((f) => f.audioTrack?.audioIsDefault);
  const pool = original.length ? original : byDefault.length ? byDefault : usable;
  pool.sort((a, b) => (betterAudio(a, b) ? -1 : betterAudio(b, a) ? 1 : 0));
  const best = pool[0];

  let raw = best.url, extra = null;
  if (!raw && best.signatureCipher) {
    const cipher = new URLSearchParams(best.signatureCipher);
    const target = cipher.get('url'), s = cipher.get('s');
    if (!target || !s) throw new Error('YouTube gave an unreadable signature cipher');
    const sig = await solver.sig(s);
    raw = target;
    extra = [cipher.get('sp') || 'signature', sig];
  }
  if (!raw) throw new Error('YouTube listed no audio with a direct URL');
  const u = new URL(raw);
  if (extra) u.searchParams.set(extra[0], extra[1]);
  // VisionOS URLs are meant to need no challenge; Meiro leaves them untouched. Signed TV URLs do.
  const n = u.searchParams.get('n');
  if (n && solver) u.searchParams.set('n', await solver.n(n));
  return { url: u.toString(), seconds: seconds(best.approxDurationMs) };
}

async function probe(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12_000);
  try {
    const r = await fetch(url, { headers: { range: 'bytes=0-0', 'user-agent': BROWSER_UA }, redirect: 'follow', signal: ctrl.signal });
    try { await r.body?.cancel(); } catch {}
    if (r.status !== 200 && r.status !== 206) {
      const e = new Error(`audio stream answers HTTP ${r.status}`);
      e.http = r.status;
      throw e;
    }
    const dur = Number(new URL(url).searchParams.get('dur'));
    return Number.isFinite(dur) && dur > 0 ? dur : 0;
  } catch (e) {
    if (e.name === 'AbortError' || e.name === 'TimeoutError') throw new Error('audio stream probe timed out');
    throw e;
  } finally { clearTimeout(timer); }
}

// ---------- YouTube's player JavaScript (yt-dlp-ejs, prepared once per player) ----------
const EJS_DIR = path.join(import.meta.dirname, 'ejs');
const EJS_LIB = fs.readFileSync(path.join(EJS_DIR, 'lib.min.js'), 'utf8');
const EJS_CORE = fs.readFileSync(path.join(EJS_DIR, 'core.min.js'), 'utf8');
const PLAYER_PATH = 'tv-player-ias.vflset/tv-player-ias.js';
const HASH_CHECK_MS = 60 * 60_000;
let solver = null, solverJob = null, hashCheckedAt = 0, currentHash = '';

async function download(url, limit = 16 << 20) {
  const r = await fetch(url, { headers: { 'user-agent': BROWSER_UA }, signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const len = Number(r.headers.get('content-length') ?? 0);
  if (len && len > limit) throw new Error('response too large');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > limit) throw new Error('response too large');
  return buf.toString('utf8');
}

async function playerHash() {
  if (currentHash && Date.now() - hashCheckedAt < HASH_CHECK_MS) return currentHash;
  const api = await download('https://www.youtube.com/iframe_api', 1 << 20);
  const hash = /player\\?\/([0-9a-fA-F]{8})\\?\//.exec(api)?.[1]?.toLowerCase();
  if (!hash) throw new Error('iframe API names no player version');
  currentHash = hash;
  hashCheckedAt = Date.now();
  return hash;
}

// yt-dlp-ejs takes the player source and returns a rewritten player plus `n`/`sig` helpers.
function rewritePlayer(playerJs) {
  let logged = '';
  const input = JSON.stringify({ type: 'player', player: playerJs, requests: [], output_preprocessed: true });
  const script = `${EJS_LIB}\nfunction require(name) { return lib.lib[name]; }\n` +
    `globalThis.structuredClone ??= (value) => JSON.parse(JSON.stringify(value));\n${EJS_CORE}\n` +
    `console.log(JSON.stringify(jsc.default(${input})));\n`;
  vm.runInNewContext(script, { console: { log: (s) => { logged += String(s); } }, setTimeout, clearTimeout, URL, TextEncoder, TextDecoder, structuredClone }, { timeout: 30_000 });
  const out = JSON.parse(logged);
  if (out.type !== 'result' || !out.preprocessed_player) throw new Error(`player rewrite failed: ${out.error ?? out.type}`);
  return out.preprocessed_player;
}

function compilePlayer(hash, sts, preprocessed) {
  const ctx = vm.createContext({ _result: {}, _meiro: () => {} });
  vm.runInContext(`(function (_result, _meiro) {\n${preprocessed}\n})(_result, _meiro)`, ctx, { timeout: 15_000 });
  if (typeof ctx._result.n !== 'function' && typeof ctx._result.sig !== 'function') throw new Error('player exposes no challenge functions');
  const solve = (kind, input) => {
    if (typeof ctx._result[kind] !== 'function') throw new Error(`player has no ${kind} function`);
    const out = vm.runInContext(`_result[${JSON.stringify(kind)}](${JSON.stringify(String(input))})`, ctx, { timeout: 4000 });
    if (typeof out !== 'string' || !out) throw new Error(`player's ${kind} function returned no answer`);
    return out;
  };
  return { hash, sts, n: (s) => solve('n', s), sig: (s) => solve('sig', s) };
}

async function prepareSolver(forceCheck = false) {
  if (!forceCheck && solver) return solver;
  if (solverJob) return solverJob;
  solverJob = (async () => {
    let hash;
    try { hash = await playerHash(); } catch (e) { if (solver) return solver; throw e; }
    if (solver?.hash === hash) return solver;
    const file = path.join(CACHE_DIR, `${hash}.js`);
    try {
      const saved = JSON.parse(await fsp.readFile(file, 'utf8'));
      const p = compilePlayer(hash, saved.sts, saved.script);
      solver = p;
      return p;
    } catch { /* not prepared yet, or unreadable */ }
    try {
      const source = await download(`https://www.youtube.com/s/player/${hash}/${PLAYER_PATH}`);
      const sts = Number(/(?:signatureTimestamp|sts)\s*:\s*([0-9]{5})/.exec(source)?.[1]);
      if (!sts) throw new Error(`player ${hash} has no signature timestamp`);
      const started = Date.now();
      const preprocessed = rewritePlayer(source);
      const p = compilePlayer(hash, sts, preprocessed);
      await fsp.mkdir(CACHE_DIR, { recursive: true });
      await fsp.writeFile(file, JSON.stringify({ sts, script: preprocessed })).catch(() => {});
      console.log(`[stream] prepared player ${hash} (sts ${sts}) in ${Date.now() - started}ms`);
      solver = p;
      return p;
    } catch (e) {
      if (solver) { console.warn(`[stream] keeping previous player ${solver.hash}: ${e.message}`); return solver; }
      throw e;
    }
  })().finally(() => { solverJob = null; });
  return solverJob;
}

// ---------- the resolvers ----------
async function visionOS(videoId) {
  const d = await playerRequest('VISIONOS', videoId);
  const a = await audioFromPlayer(d, null);
  const dur = await probe(a.url);
  return { ...a, seconds: dur || a.seconds, source: 'visionos' };
}

async function tv(videoId) {
  const p = await prepareSolver(true);
  const d = await playerRequest('TVHTML5', videoId, {
    playbackContext: { contentPlaybackContext: { html5Preference: 'HTML5_PREF_WANTS', signatureTimestamp: p.sts } },
  });
  const a = await audioFromPlayer(d, p);
  const dur = await probe(a.url);
  return { ...a, seconds: dur || a.seconds, source: 'tv' };
}

// The embed page's ytcfg carries the API key, client version and encryptedHostFlags the
// WEB_EMBEDDED_PLAYER request needs. Read the last complete ytcfg.set({...}) object.
function embedConfig(html) {
  const marker = 'ytcfg.set(';
  let best = null;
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
      if (cfg.INNERTUBE_CONTEXT) best = cfg;
    } catch { /* keep looking */ }
  }
  return best;
}

async function embedded(videoId) {
  const p = await prepareSolver(true);
  const page = await fetch(`https://www.youtube.com/embed/${videoId}?html5=1`, {
    headers: { 'user-agent': EMBED_UA, referer: 'https://www.reddit.com/' }, signal: AbortSignal.timeout(12_000),
  });
  if (!page.ok) throw new Error(`YouTube embed page answered HTTP ${page.status}`);
  const cfg = embedConfig(await page.text());
  if (!cfg) throw new Error('YouTube embed page had no player configuration');
  const ehf = cfg.WEB_PLAYER_CONTEXT_CONFIGS?.WEB_PLAYER_CONTEXT_CONFIG_ID_EMBEDDED_PLAYER?.encryptedHostFlags;
  if (!cfg.INNERTUBE_API_KEY || !ehf) throw new Error('YouTube embed page had no host flags');
  const visitor = cfg.VISITOR_DATA || cfg.INNERTUBE_CONTEXT.client?.visitorData || '';
  const version = cfg.INNERTUBE_CLIENT_VERSION || cfg.INNERTUBE_CONTEXT.client?.clientVersion;
  const context = { ...cfg.INNERTUBE_CONTEXT, thirdParty: { embedUrl: 'https://www.reddit.com/' } };
  if (visitor) context.client = { ...context.client, visitorData: visitor };
  const r = await fetch(`https://www.youtube.com/youtubei/v1/player?key=${encodeURIComponent(cfg.INNERTUBE_API_KEY)}&prettyPrint=false`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json', 'user-agent': EMBED_UA, origin: 'https://www.youtube.com', referer: 'https://www.reddit.com/',
      'x-youtube-client-name': '56', 'x-youtube-client-version': version, ...(visitor && { 'x-goog-visitor-id': visitor }),
    },
    body: JSON.stringify({
      context, videoId, contentCheckOk: true, racyCheckOk: true,
      playbackContext: { contentPlaybackContext: { html5Preference: 'HTML5_PREF_WANTS', signatureTimestamp: p.sts, encryptedHostFlags: ehf } },
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!r.ok) { const e = new Error(`YouTube embedded player answered HTTP ${r.status}`); e.http = r.status; throw e; }
  const a = await audioFromPlayer(await r.json(), p, { allowMuxed: true });
  const dur = await probe(a.url);
  return { ...a, seconds: dur || a.seconds, source: 'embedded' };
}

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

function runYtdlp(videoId, client) {
  return new Promise((resolve, reject) => {
    const args = ['-f', 'bestaudio/best', '-g', '--no-playlist', '--no-warnings',
      '--js-runtimes', `node:${process.execPath}`,
      '--extractor-args', `youtube:skip=hls,dash${client ? `;player_client=${client}` : ''}`];
    const cookies = cookiesFile();
    if (cookies) args.push('--cookies', cookies);
    args.push(`https://www.youtube.com/watch?v=${videoId}`);
    let out = '', err = '', done = false;
    const child = spawn(ytdlpPath(), args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => { if (!done) { child.kill('SIGKILL'); fail('yt-dlp took too long'); } }, 45_000);
    const finish = () => { if (!done) { done = true; clearTimeout(timer); } };
    function fail(message, code) {
      finish();
      const e = new Error(message);
      if (code) e.code = code;
      reject(e);
    }
    child.on('error', (e) => fail(e.code === 'ENOENT' ? 'yt-dlp is not installed ' : `could not start yt-dlp: ${e.message}`, 'ENOENT'));
    child.stdout.on('data', (b) => { out += b; if (out.length > 1 << 20) child.kill('SIGKILL'); });
    child.stderr.on('data', (b) => { err += b; if (err.length > 1 << 20) err = err.slice(-1 << 20); });
    child.on('close', (code) => {
      if (done) return;
      finish();
      if (code === 0) {
        const line = out.split('\n').map((s) => s.trim()).find((s) => /^https?:\/\//.test(s));
        return line ? resolve(line) : fail('yt-dlp returned no stream URL');
      }
      const last = err.split('\n').map((s) => s.trim()).filter((s) => /^ERROR:/.test(s)).at(-1) ?? err.trim().split('\n').at(-1) ?? '';
      const reason = last.replace(/^ERROR:\s*/, '').replace(/^\[youtube\]\s*[\w-]+:\s*/, '') || `yt-dlp exited with ${code}`;
      const bot = isBotWall(reason);
      fail(reason, bot ? 'BOT' : /age/i.test(reason) ? 'AGE' : /not available in your country|not made this video available/i.test(reason) ? 'REGION' : 'YTDLP');
    });
  });
}

let defaultBlockedUntil = 0; // once YouTube bot-walls yt-dlp's default clients, go straight to web_embedded for a while
const DEFAULT_BLOCK_MS = 10 * 60_000;

async function ytdlp(videoId) {
  const errors = [];
  if (cookiesFile() || Date.now() >= defaultBlockedUntil) {
    try {
      const url = await runYtdlp(videoId, null);
      const dur = await probe(url);
      return { url, seconds: dur, source: 'yt-dlp' };
    } catch (e) {
      errors.push(e);
      if (e.code === 'BOT') defaultBlockedUntil = Date.now() + DEFAULT_BLOCK_MS;
      else if (e.code === 'ENOENT') throw e;
    }
  }
  try {
    // The embedded player is far more tolerant of shared IPs; it yields a full-length 360p MP4.
    const url = await runYtdlp(videoId, 'web_embedded');
    const dur = await probe(url);
    return { url, seconds: dur, source: 'yt-dlp-embedded' };
  } catch (e) {
    errors.push(e);
    throw errors.find((x) => x.code === 'BOT') ?? errors.at(-1);
  }
}

// ---------- cache + orchestration ----------
const URL_TTL = 30 * 60_000, EXPIRY_MARGIN = 10 * 60_000, URL_LIMIT = 64;
const BAN_MS = 2 * 60_000, COOLDOWN_MS = 5 * 60_000;
const entries = new Map();      // videoId -> { url, seconds, source, at, expires }
const inflight = new Map();
const banned = new Map();       // videoId -> until (VisionOS gave a URL googlevideo later refused)
let visionBlockedUntil = 0, tvBlockedUntil = 0;

const expiryOf = (url) => {
  try { const n = Number(new URL(url).searchParams.get('expire')); return n > 0 ? n * 1000 : 0; } catch { return 0; }
};
const stale = (e) => !e || Date.now() - e.at > URL_TTL || (e.expires > 0 && Date.now() > e.expires - EXPIRY_MARGIN);
function trimCache() {
  for (const [id, e] of entries) if (stale(e)) entries.delete(id);
  while (entries.size > URL_LIMIT) entries.delete(entries.keys().next().value);
}

const banVision = (videoId) => banned.set(videoId, Date.now() + BAN_MS);

async function resolveUncached(videoId) {
  const errors = [];
  const tryOne = async (name, fn) => {
    const t = Date.now();
    try {
      const r = await fn();
      console.log(`[stream] ${videoId}: ${r.source} in ${Date.now() - t}ms (${Math.round(r.seconds)}s)`);
      return r;
    } catch (e) {
      errors.push([name, e]);
      console.warn(`[stream] ${videoId}: ${name} failed in ${Date.now() - t}ms: ${e.message}`);
      return null;
    }
  };
  // 1. VisionOS direct URL
  if (Date.now() >= visionBlockedUntil && !(banned.get(videoId) > Date.now())) {
    const r = await tryOne('visionos', () => visionOS(videoId));
    if (r) return r;
    const e = errors.at(-1)[1];
    if (e.bot || e.playability === 'LOGIN_REQUIRED') visionBlockedUntil = Date.now() + COOLDOWN_MS;
    if (e.http === 403) banVision(videoId);
  }
  // 2. TV player with the JS challenges solved locally
  if (Date.now() >= tvBlockedUntil) {
    const r = await tryOne('tv', () => tv(videoId));
    if (r) return r;
    const e = errors.at(-1)[1];
    if (e.bot || e.playability === 'LOGIN_REQUIRED') tvBlockedUntil = Date.now() + COOLDOWN_MS;
  }
  // 3. The embedded player, when VisionOS/TV are bot-walled
  const emb = await tryOne('embedded', () => embedded(videoId));
  if (emb) return emb;
  // 4. yt-dlp
  const r = await tryOne('yt-dlp', () => ytdlp(videoId));
  if (r) return r;
  const flat = errors.map(([, e]) => e);
  const best = flat.find((e) => e.code === 'AGE') ?? flat.find((e) => e.code === 'REGION') ?? flat.find((e) => e.code === 'BOT' || isBotWall(e)) ?? flat.at(-1);
  const err = new Error(best?.code === 'ENOENT' ? best.message
    : best?.code === 'AGE' ? 'This track is age-restricted and needs a signed-in YouTube session.'
    : best?.code === 'REGION' ? 'This track is not available in this region.'
    : best?.code === 'BOT' || isBotWall(best) ? 'YouTube wants a sign-in before it plays this track.'
    : `Could not get audio for this track: ${best?.message ?? 'unknown error'}`);
  err.cause = flat;
  throw err;
}

export async function resolveVideo(videoId, { force = false } = {}) {
  if (!VIDEO_ID.test(videoId)) throw Object.assign(new Error('Bad video id'), { status: 400 });
  const cur = entries.get(videoId);
  if (!force && !stale(cur)) { entries.delete(videoId); entries.set(videoId, cur); return cur; }
  if (inflight.has(videoId)) return inflight.get(videoId);
  const p = resolveUncached(videoId).then((r) => {
    const e = { ...r, at: Date.now(), expires: expiryOf(r.url) };
    entries.set(videoId, e); trimCache();
    return e;
  }).finally(() => inflight.delete(videoId));
  inflight.set(videoId, p);
  return p;
}

// The address to play for a video. `refused` is the status its last address answered with.
export async function audioUrl(videoId, refused) {
  const dead = refused !== undefined;
  if (dead && refused && entries.get(videoId)?.source === 'visionos') banVision(videoId);
  return (await resolveVideo(videoId, { force: dead })).url;
}
