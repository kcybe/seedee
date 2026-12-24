// Where lyrics come from. Each source is a function by itself: it gets the song ({ id, title, artist, album, s })
// and gives what it found, or nothing. `lines` are as in formats.js. With `title` and `artist` (and `s`, the length)
// it says which song it found, and find.js sees whether that is the right one. Who wasn't asked, or can't say,
// throws: only "I don't have it" is an answer. To drop a source, take its function out, and its name out of ROUNDS.
import { inflateSync } from 'node:zlib';
import { lead, core } from '../services/names.js';
import { ask } from '../scans/fetch.js';
import { VIDEO_ID } from '../services/ids.js';
import { youtube } from '../services/youtube.js';
import { about, krc, lrc, plain, qrc, ttml, unescaped, yrc } from './formats.js';
import { theSong } from './match.js';

const patience = (signal) => AbortSignal.any([signal, AbortSignal.timeout(6000)]);
async function get(url, signal, init) {
  const r = await ask(url, { ...init, signal: patience(signal) });
  if (!r.ok && r.status !== 404) throw new Error(`${r.status} from ${new URL(url).host}`); // also when it wants a key for this song
  return r.ok ? r.text : '';
}
const json = async (...question) => JSON.parse(await get(...question) || 'null');
const query = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v));
const words = (o) => Object.values(o).filter(Boolean).join(' ');
const sec = (ms) => Number(ms) / 1000;
const fromTtml = (xml) => ({ lines: ttml(xml), ...about(xml) });
const tag = (text, name) => new RegExp(`^[ \\t]*\\[${name}:(.*)\\]`, 'm').exec(text)?.[1].trim() || undefined;

async function betterLyrics(song, signal) {
  const d = await json(`https://api.betterlyrics.org/getLyrics?${query({ s: song.title, a: song.artist, d: song.s, al: song.album })}`, signal);
  return d?.ttml && { source: 'Better Lyrics', ...fromTtml(d.ttml) };
}

async function lyricsPlus(song, signal) {
  const d = await json(`https://lyricsplus.binimum.org/v2/lyrics/get?${query({ title: song.title, artist: song.artist, duration: song.s, album: song.album })}`, signal);
  if (!d?.lyrics?.length) return null;
  const { title, artist, language, agents } = d.metadata ?? {}, who = (l) => l.element?.singer && { who: agents?.[l.element.singer]?.type === 'group' ? 'all' : l.element.singer };
  const lines = d.lyrics.flatMap((l) => {
    const line = (parts, more) => { const all = parts.map((p) => ({ text: p.text, start: sec(p.time), end: sec(p.time + p.duration) })); return { text: all.map((w) => w.text).join(''), start: all[0].start, end: all.at(-1).end, words: all, ...who(l), ...more }; };
    const front = l.syllabus?.filter((p) => !p.isBackground) ?? [], back = l.syllabus?.filter((p) => p.isBackground) ?? [];
    if (!front.length && !back.length) return [{ text: l.text, ...(d.type !== 'None' && { start: sec(l.time), end: sec(l.time + l.duration) }), ...who(l) }];
    return [...(front.length ? [line(front)] : []), ...(back.length ? [line(back, { back: true })] : [])];
  });
  return { source: 'LyricsPlus', lines, ...(title && artist && { title, artist }), lang: language };
}

async function lrclib(song, signal) {
  const found = await json(`https://lrclib.net/api/search?${query({ track_name: core(song.title), artist_name: lead(song.artist) })}`, signal) ?? [], as = (x) => ({ title: x.trackName, artist: x.artistName, s: x.duration });
  const x = theSong(song, found.filter((f) => f.syncedLyrics), as) ?? theSong(song, found, as);
  return x && { source: 'LRCLIB', ...as(x), lines: lrc(x.syncedLyrics || x.plainLyrics || ''), instrumental: x.instrumental };
}

// YouTube Music's own, which it has for the very upload that plays.
async function youtubeMusic(song, signal) {
  if (!VIDEO_ID.test(song.id)) throw new Error('Not an upload');
  const found = await youtube.lyrics(song.id, patience(signal));
  const lines = found?.lines?.map((l) => ({ text: l.lyricLine ?? '', ...(l.cueRange && { start: sec(l.cueRange.startTimeMilliseconds), end: sec(l.cueRange.endTimeMilliseconds) }) })) ?? plain(found?.text ?? '');
  return lines.length ? { source: 'YouTube Music', lines, exact: true } : null;
}

async function unison(song, signal) {
  const x = (await json(`https://unison.boidu.dev/lyrics?${query({ song: song.title, artist: song.artist, album: song.album, duration: song.s })}`, signal))?.data;
  return x?.lyrics && { source: 'Unison', title: x.song, artist: x.artist, lang: x.language, ...(x.format === 'ttml' ? fromTtml(x.lyrics) : { lines: lrc(x.lyrics) }) };
}

// QQ Music, by way of Better Lyrics
async function qqMusic(song, signal) {
  const d = await json(`https://api.betterlyrics.org/qq/getLyrics?${query({ s: song.title, a: song.artist, d: song.s, al: song.album })}`, signal), text = unescaped(/LyricContent="([^"]*)"/.exec(d?.lyrics ?? '')?.[1] ?? '');
  const title = tag(text, 'ti'), artist = tag(text, 'ar');
  return text && { source: 'QQ Music', lines: qrc(text), ...(title && artist && { title, artist }) };
}

async function bini(song, signal) {
  const found = (await json(`https://lrc.red/api/v1?${query({ track: song.title, artist: lead(song.artist), duration: song.s })}`, signal))?.results ?? [], as = (x) => ({ title: x.track_name, artist: x.artist_name, s: x.duration });
  const x = theSong(song, found.filter((f) => f.timing_type === 'word'), as) ?? theSong(song, found, as), file = x?.lyricsUrl?.startsWith('https://lrc.red/') && await get(x.lyricsUrl, signal); // we go nowhere else it may send us
  return file && { source: 'Bini Lyrics', ...fromTtml(file), ...as(x) };
}

async function netEase(song, signal) {
  const there = (path, o) => json(`https://music.163.com/api/${path}?${query(o)}`, signal, { headers: { referer: 'https://music.163.com/' } });
  const found = (await there('search/get', { s: words({ a: lead(song.artist), t: core(song.title) }), type: 1, limit: 10 }))?.result?.songs ?? [];
  const as = (x) => ({ title: [x.name, ...(x.alias ?? []), ...(x.transNames ?? [])].map((n, i) => (i ? `(${n})` : n)).join(' '), artist: x.artists.flatMap((a) => [a.name, ...(a.alias ?? [])]).join(', '), s: sec(x.duration) });
  const x = theSong(song, found, as), d = x && await there('song/lyric', { id: x.id, lv: 1, kv: 1, yv: 1, tv: -1 });
  return d && { source: 'NetEase', ...as(x), lines: d.yrc?.lyric ? yrc(d.yrc.lyric) : lrc(d.lrc?.lyric ?? ''), instrumental: d.nolyric };
}

// KuGou's files are scrambled with these sixteen bytes and packed. A small one can unpack to hundreds of megabytes, so it stops at one.
const KUGOU = [64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105];
export const unscrambled = (file) => inflateSync(file.subarray(4).map((b, n) => b ^ KUGOU[n % 16]), { maxOutputLength: 1 << 20 }).toString().replace(/^\ufeff/, '');
async function kuGou(song, signal) {
  const there = (path, o) => json(`https://lyrics.kugou.com/${path}?${query({ ver: 1, client: 'pc', ...o })}`, signal);
  const found = (await there('search', { man: 'yes', keyword: `${lead(song.artist)} - ${core(song.title)}`, duration: Math.round(song.s * 1000) }))?.candidates ?? [], as = (x) => ({ title: x.song, artist: x.singer, s: sec(x.duration) });
  const x = theSong(song, found, as), d = x && await there('download', { fmt: 'krc', charset: 'utf8', id: x.id, accesskey: x.accesskey });
  if (!d?.content) return null;
  const text = unscrambled(Buffer.from(d.content, 'base64'));
  return { source: 'KuGou', ...as(x), title: tag(text, 'ti') ?? x.song, lines: krc(text) }; // only the file itself says when it is a live recording
}

async function lyricsOvh(song, signal) {
  const d = await json(`https://api.lyrics.ovh/v1/${encodeURIComponent(lead(song.artist))}/${encodeURIComponent(core(song.title))}`, signal);
  return d?.lyrics && { source: 'Lyrics.ovh', lines: plain(d.lyrics.replace(/^Paroles de la chanson .*\r?\n/, '')) };
}

// Asked together, one round after the other: first the quick ones that have most, last those that only have plain text.
export const ROUNDS = [[lyricsPlus, betterLyrics, youtubeMusic, lrclib], [unison, qqMusic, bini], [netEase, kuGou], [lyricsOvh]];
