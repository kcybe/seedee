import './empty_home.js';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { after, before } from 'node:test';
import { deflateSync } from 'node:zlib';
import { find, languageOf, read } from '../app/lyrics/find.js';
import { krc, lrc, plain, qrc, tidy, ttml, yrc } from '../app/lyrics/formats.js';
import { romanised } from '../app/lyrics/korean.js';
import { sameSong, theSong } from '../app/lyrics/match.js';
import { unscrambled } from '../app/lyrics/sources.js';
import { bare, baseTitle, core, fold, plain as plainName, words as inWordsOf } from '../app/services/names.js';
import { lrclib, services } from './lyrics.js';
import { stack } from './stack.js';
import { songFile } from './youtube.js';

const SONG = { id: '', title: 'Harbour', artist: 'The Ferries', album: 'Tide', s: 200 };
const texts = (lines) => lines.map((l) => l.text), starts = (lines) => lines.map((l) => l.start), words = (l) => l.words?.map((w) => [w.text, w.start, w.end]);

// ---------- formats ----------
test('LRC: times, a line that comes twice, an offset, and where a line ends', () => {
  const lines = tidy(lrc('[ti:Harbour]\n[offset:+500]\n[00:01.50][01:00.5]Paper boats\r\n[00:04]Cups of rain\n[00:09.500]\n[00:20.250]The Ferries - Harbour?'), SONG);
  assert.deepEqual(lines, [{ text: 'Paper boats', start: 1, end: 3.5 }, { text: 'Cups of rain', start: 3.5, end: 9 }, { text: 'The Ferries - Harbour?', start: 19.75, end: 31.75 }, { text: 'Paper boats', start: 60, end: 72 }]);
  assert.deepEqual(tidy(lrc('[00:00.00]Paper boats\n[00:00.00]Cups of rain'), SONG), [{ text: 'Paper boats' }, { text: 'Cups of rain' }], 'times that are all the same are none');
  assert.deepEqual(texts(tidy(lrc('[Verse 1]\nPaper boats\n\n\nCups of rain\n'), SONG)), ['Paper boats', '', 'Cups of rain'], 'and without any it is plain text');
});
test('enhanced LRC: words, two singers and voices behind them', () => {
  const [a, back, b] = tidy(lrc('[00:01.00]v1: <00:01.00>Paper <00:01.40>bo<00:01.60>ats<00:02.20>\n[bg: <00:02.30>(all <00:02.60>night)<00:03.00>]\n[00:04.00]v2: <00:04.00>Cups <00:04.90>of <00:05.00>rain'), SONG);
  assert.deepEqual(words(a), [['Paper ', 1, 1.4], ['bo', 1.4, 1.6], ['ats', 1.6, 2.2]]);
  assert.deepEqual([a.text, a.who, b.text, b.who, b.words.at(-1).end], ['Paper boats', 0, 'Cups of rain', 1, b.end]);
  assert.deepEqual([back.text, back.back, back.start, back.end], ['all night', true, 2.3, 3]);
});
const TTML = `<tt xmlns:ttm="x" itunes:timing="Word" xml:lang="en"><head><ttm:agent type="person" xml:id="v1"/><ttm:agent type="person" xml:id="v2"/><ttm:agent type="group" xml:id="v3"/><translations><text for="L1">Barcos</text></translations></head><body dur="3:20.000"><div>
  <p begin="0:01.000" end="0:03.000" ttm:agent="v1"><span begin="0:01.000" end="0:01.400">Pa</span><span begin="0:01.400" end="0:01.700">per</span> <span begin="0:01.700" end="0:02.500">boats &amp; rain</span> <span ttm:role="x-bg"><span begin="0:02.600" end="0:02.800">(all</span> <span begin="0:02.800" end="0:03.000">night)</span></span><span ttm:role="x-translation" xml:lang="es">Barcos</span></p>
  <p begin="4.5" end="6s" ttm:agent="v2">Cups of rain</p><p begin="1:02:03.5" end="1:02:04" ttm:agent="v3"><span begin="1:02:03.5" end="1:02:04">Us</span></p></div></body></tt>`;
test('TTML: words in parts, spaces between them, singers, the background, and no translation', () => {
  const [a, back, b, all] = tidy(ttml(TTML), { ...SONG, s: 0 });
  assert.deepEqual(words(a), [['Pa', 1, 1.4], ['per ', 1.4, 1.7], ['boats & rain', 1.7, 2.5]]);
  assert.deepEqual([a.text, a.who, back.text, back.back, back.who, back.end], ['Paper boats & rain', 0, 'all night', true, 0, 3]);
  assert.deepEqual(b, { text: 'Cups of rain', start: 4.5, end: 6, who: 1 });
  assert.deepEqual([all.start, all.who], [3723.5, undefined], 'everybody together is nobody in particular');
});
test('KuGou, NetEase and QQ Music: the same words, counted in three ways', () => {
  const want = [{ text: 'Paper boats', start: 1, end: 3, words: [{ text: 'Paper ', start: 1, end: 1.5 }, { text: 'boats', start: 1.5, end: 2.8 }] }];
  assert.deepEqual(krc('[ti:Harbour]\n[1000,2000]<0,500,0>Paper <500,1300,0>boats'), want);
  assert.deepEqual(yrc('{"t":0,"c":[]}\n[1000,2000](1000,500,0)Paper (1500,1300,0)boats'), want);
  assert.deepEqual(qrc('[ti:Harbour]\n[1000,2000]Paper (1000,500)boats(1500,1300)'), want);
  assert.equal(yrc('[0,900](0,300,0)ooh (300,300,0)(hey)')[0].text, 'ooh (hey)');
});
test('what is not sung is left out, and words whose times are made up', () => {
  assert.deepEqual(texts(tidy(lrc('[00:00.10]Harbour - The Ferries\n[00:00.50]作词 : 某人\n[00:01.00]Lyrics by: Somebody\n[00:02.00]Paper boats\n[00:04.00]♪\n[00:06.00]Time: it goes\n[00:07.00]The Ferries：'), SONG)), ['Paper boats', 'Time: it goes']);
  assert.deepEqual(texts(tidy([{ text: 'Ada Lovelace', start: 0.1, end: 0.14 }, ...lrc('[00:01.00]Paper boats\n[00:04.00]Cups of rain')], SONG)), ['Paper boats', 'Cups of rain'], 'nobody sings that fast');
  const even = Array.from({ length: 4 }, (_, n) => `[${n}000,900]<0,200,0>a <200,200,0>b <400,200,0>c <600,200,0>d <800,100,0>e`).join('\n');
  assert.deepEqual(tidy(krc(even), SONG).map((l) => [l.text, l.words]), Array(4).fill(['a b c d e', undefined]));
  assert.equal(tidy(plain('⼆⼈'), SONG)[0].text, '二人', 'signs for radicals become the letters they look like');
});
// Anybody can publish lyrics, and nobody else gets an answer while they are read.
// The slowest of these takes 70 ms on a desktop computer and up to 120 when that is busy, and other machines can be three
// times as slow. What this is after takes more than a second there: a pattern that begins again at every letter.
const AT_ONCE = 400;
const quickly = (what, name) => { const took = Math.min(...[1, 2, 3].map(() => { const before = process.threadCpuUsage(); what(); return process.threadCpuUsage(before).user / 1000; })); assert.ok(took < AT_ONCE, `${name}: ${Math.round(took)} ms`); };
const filled = (size) => (before, again, after = '') => before + again.repeat((size - before.length - after.length) / again.length) + after;
test('hostile texts are read at once, whatever they are made of, and what is longer than any song isn’t', () => {
  const full = filled(200_000), half = filled(100_000), body = '<tt><body><p begin="1">', readers = { lrc, ttml, krc, yrc, qrc, plain };
  const hostile = [
    full('[00:01.00]a', ' ', 'b'), full('', '\n', '[00:01.00]a'), full('', ' \n'), full('[00:01.00]a', '\u2028', 'b'), full('', '[0:1]'), full('', '[0:1]', 'Paper boats'), half('', '[0:1]') + half('', '<0:1>a'), full('', '[0:1]a\n'), full('', '[0:1][0:2]\n'),
    full('', '[offset:'), full('', '[offset:\n'), full('', '[bg:'), full('', '[bg:<0:1>a]\n'), full('[bg:', '] ', 'a'), full('[00:01.00]', '<'), full('[00:01.00]v', '1'), full('[00:01.00]', 'music and '),
    full('<body>', '<a'), full('', '<body '), full('', '<body dur="'), full('<body>', '<p '), full('<body><p ', 'a', '>x</p>'), full('<body><p ', 'a ', '>x</p>'), full('<body><p a', ' ', '>x</p>'), full('<body><p ', 'a="', '>x</p>'), full('<', 'a'), full('', '<ttm:agent type="group"'), full('', '<ttm:agent type="group" xml:id="v1">'),
    full(body, '<span begin="1">a'), full(body, '<span ttm:role="x-bg">a'), full(body, '<span ttm:role="x-translation">a'), full(body, '<p begin="1">a'), half(`${body}<span begin="`, '0', '1">') + half('', 'a<b/>'), full(body, '&'), full(body, '&a'), full(body, '&#1'),
    full('[1,2]', 'a'), full('[1,2]', '('), full('[1,2](1,1,1)', '(1111111111'), full('[1,2]', '(1,1'), full('[1,2]', '(1,1)'), full('[1,2]', 'a(1,1)'), full('[1,2]', 'a(1,1,1)'), full('[1,2]', '<1,1,1>a'), full('', '[1,2]\n'), full('', '[1'), full('', '('), full('', '作'),
  ];
  for (const [name, reads] of Object.entries(readers)) for (const text of hostile) {
    assert.ok(text.length <= 200_000);
    quickly(() => read(SONG, { source: 'x', title: SONG.title, artist: SONG.artist, lines: reads(text) }), `${name} of ${JSON.stringify(text.slice(0, 40))}`);
  }
  for (const reads of Object.values(readers)) assert.deepEqual(reads(`${full('Paper boats\n', ' ')} a`), []);
  assert.equal(read(SONG, { source: 'x', title: SONG.title, artist: SONG.artist, lines: lrc(`[0:1][0:2][0:3]${'Paper boats '.repeat(1000)}`) }), null, 'nor what becomes that long because it comes again and again');
  const words = Array.from({ length: 1700 }, (_, n) => `<span begin="${n / 5}" end="${(n + 1) / 5}">rain${n % 10 ? '' : 's'}</span>`), real = `${body.replace('<p begin="1">', '')}${Array.from({ length: 170 }, (_, n) => `<p begin="${n * 2}" end="${n * 2 + 2}">${words.slice(n * 10, n * 10 + 10).join(' ')}</p>`).join('')}</body></tt>`;
  assert.equal(tidy(ttml(real), { ...SONG, s: 0 }).length, 170, 'the longest ones there are fit');
});

// ---------- which song it is ----------
test('the same song under other names, and other songs under the same', () => {
  const is = (title, artist = 'The Ferries', s = 201) => sameSong(SONG, { title, artist, s });
  for (const got of [['HARBOUR (Remastered 2011)'], ['Harbour (feat. Ada)'], ['Harbour - 2009 Remaster'], ['Harbour', 'Ada, The Ferries'], ['Harbour', 'the ferries & Ada']]) assert.ok(is(...got), got.join());
  for (const got of [['Harbour (Live)'], ['Harbour (Remix)'], ['Harbour Pt. 2'], ['Harbour', 'The Fairies'], ['Harbour Lights'], ['Harbour', 'The Ferries', 214]]) assert.ok(!is(...got), got.join());
  const korean = { title: '밤편지', artist: 'IU', s: 254 };
  assert.ok(sameSong(korean, { title: 'Through the Night (밤편지)', artist: 'IU', s: 250 }));
  assert.ok(sameSong(korean, { title: '밤편지', artist: '아이유', s: 253 }) && sameSong(korean, { title: 'Through the Night', artist: 'IU', s: 254 }), 'one name in other letters is fine if the length is right');
  assert.ok(!sameSong(korean, { title: 'Through the Night', artist: 'IU', s: 250 }) && !sameSong(korean, { title: 'Through the Night', artist: '아이유', s: 254 }));
  assert.equal(theSong(SONG, [{ t: 'Harbour', s: 204 }, { t: 'Harbour', s: 200 }, { t: 'Harbour (Live)', s: 200 }], (x) => ({ title: x.t, artist: 'The Ferries', s: x.s })).s, 200);
});
test('hostile names are compared at once', () => {
  const full = filled(50_000), hostile = [' ', '(', '(feat', '(feat ', '(ft', ' feat', 'a', 'a ', '&', ' &', '[(', '1', '1 ', '*', '작', ' - ', '\n', ' feat\n'].flatMap((x) => [full('', x), full('Harbour', x, 'b')]);
  for (const text of hostile) {
    const name = JSON.stringify(text.slice(0, 20));
    for (const by of [bare, baseTitle, core, fold, inWordsOf, plainName]) quickly(() => by(text), `${by.name} of ${name}`);
    quickly(() => theSong(SONG, Array.from({ length: 200 }, () => ({ title: text, artist: text, s: 200 })), (x) => x), `the song called ${name}`);
  }
});

// ---------- choosing ----------
const VERSES = ['Paper boats are going under', 'Cups of rain and cups of thunder', 'Every ferry has a number'], OTHER = ['Nobody has ever seen this one', 'It belongs to something else', 'Goodbye goodbye goodbye'];
const inLines = (t, from = 1) => t.map((text, n) => ({ text, start: from + n * 5, end: from + 4 + n * 5 })), inWords = (t) => inLines(t).map((l) => ({ ...l, words: [{ text: l.text.slice(0, 6), start: l.start, end: l.start + 1 }, { text: l.text.slice(6), start: l.start + 1, end: l.end }] }));
const named = { title: SONG.title, artist: SONG.artist, s: SONG.s };
const says = (source, got, ms = 0) => () => new Promise((ok, no) => setTimeout(() => (got instanceof Error ? no(got) : ok(got && { source, ...got })), ms).unref()), quick = { headStart: 300, lastCall: 400, forWords: 400 };
test('words win over lines and lines over text, and a slow source holds nobody up', async () => {
  const choose = async (...rounds) => { const l = await find(SONG, { rounds, ...quick }); return `${l.kind} ${l.source}`; };
  const text = says('Text', { ...named, lines: plain(VERSES.join('\n')) }), line = says('Lines', { ...named, lines: inLines(VERSES) }), word = says('Words', { ...named, lines: inWords(VERSES) }, 20), never = says('Never', { ...named, lines: inWords(VERSES) }, 60_000), broken = says('Broken', new Error('500')), nothing = says('Nothing', null);
  assert.equal(await choose([text, line, word]), 'words Words');
  assert.equal(await choose([line, broken], [word]), 'words Words', 'the next round is asked for words');
  assert.equal(await choose([text, broken], [line]), 'lines Lines');
  const began = performance.now();
  assert.equal(await choose([never, text], [nothing]), 'plain Text');
  assert.equal(await choose([never], [word]), 'words Words');
  assert.ok(performance.now() - began < 10_000);
  assert.equal(await choose([nothing, broken]), 'none undefined');
  for (const few of [[broken, broken], [nothing, broken, broken], [nothing, broken, never]]) await assert.rejects(choose(few), /can be reached/, 'too few to believe that there is nothing');
});
test('an answer that doesn’t say which song it is about has to agree with one that does', async () => {
  const choose = async (...round) => { const l = await find(SONG, { rounds: [round], ...quick }); return `${l.kind} ${l.source}`; };
  const vague = (t) => says('Vague', { lines: inWords(t) }), sure = says('Sure', { ...named, lines: inLines(VERSES) }, 20);
  assert.equal(await choose(vague(VERSES), sure), 'words Vague');
  assert.equal(await choose(vague(OTHER), sure), 'lines Sure');
  assert.equal(await choose(vague(OTHER)), 'words Vague', 'nobody to ask');
  assert.equal(await choose(says('Sure', { ...named, lines: inWords(OTHER) }, 20), says('YouTube', { exact: true, lines: plain(VERSES.join('\n')) })), 'plain YouTube', 'what belongs to this very upload decides');
  assert.equal(read(SONG, { source: 'x', lines: inWords(VERSES), s: 230 }), null, 'as long as another song');
  assert.equal(read({ ...SONG, title: 'נמל' }, { source: 'x', title: 'נמל', artist: 'The Ferries', lines: inWords(VERSES) }), null, 'Hebrew in Latin letters');
  assert.equal(read(SONG, { source: 'x', ...named, instrumental: true }).kind, 'instrumental');
  assert.equal(read(SONG, { source: 'x', ...named, lines: inLines(VERSES, 198) }), null, 'it goes on after the end');
});
test('the song in its own letters, and in step with this very recording', async () => {
  const choose = (...round) => find(SONG, { rounds: [round], ...quick }), arabic = ['قوارب من ورق تغرق', 'أكواب من مطر ورعد', 'لكل عبارة رقمها'];
  assert.equal((await choose(says('Latin', { ...named, lines: inWords(['Qawarib min waraq taghraq', 'Akwab min matar wa raad', 'Likull abbara raqamuha']) }), says('Arabic', { ...named, lines: inLines(arabic) }, 20))).source, 'Arabic');
  const eight = Array.from({ length: 8 }, (_, n) => `${VERSES[n % 3]} ${n}`), late = says('YouTube', { exact: true, lines: inLines(eight, 1.8) });
  const { source, lines } = await choose(says('Words', { ...named, lines: inWords(eight) }, 20), late);
  assert.deepEqual([source, lines[0].start, lines[1].words[1].start, lines[7].end], ['Words', 1.8, 7.8, 40.8]);
  const uneven = inLines(eight, 1.8).map((l, n) => ({ ...l, start: l.start + n % 3 }));
  for (const t of [inLines(eight, 1.3), uneven]) assert.equal((await choose(says('Words', { ...named, lines: inWords(eight) }, 20), says('YouTube', { exact: true, lines: t }))).lines[0].start, 1, 'not when it is hardly off, or not all of it');
});
test('the language, and Korean the way it sounds', () => {
  assert.deepEqual([languageOf('שלום לך עולם, סירת נייר על המים', 'en'), languageOf('قوارب من ورق', 'en'), languageOf('قوارب من ورق', 'ar'), languageOf('Barcos de papel', 'es-ES')], ['he', undefined, 'ar', 'es']);
  assert.deepEqual(['I left the light on in the kitchen so you would know the way', 'J’ai laissé la lumière dans la cuisine', '港に朝がやってくる 紙の舟と雨のコップ 台所の灯りをつけたままで 帰り道がわかるように', 'Утро приходит в гавань'].map((t) => languageOf(t)), ['en', undefined, 'ja', undefined]);
  assert.deepEqual(['사랑한다는 말이에요', '어떻게 나에게', '독립 신라 같이', '괜찮아 I love you'].map(romanised), ['saranghandaneun marieyo', 'eotteoke naege', 'dongnip silla gachi', 'gwaenchana I love you']);
});

// ---------- the endpoint ----------
let made, s, owner, ada;
before(async () => { made = await services(); s = await stack({ FAKE_LYRICS: made.url }); owner = await s.member(); ada = s.call.as(owner); });
after(async () => { await s.close(); made.close(); });
const about = (o = {}) => `/api/lyrics?${new URLSearchParams({ title: SONG.title, artist: SONG.artist, album: SONG.album, s: SONG.s, ...o })}`;

const KEY = [64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105], scrambled = (text) => Buffer.concat([Buffer.from('krc1'), deflateSync(text).map((b, n) => b ^ KEY[n % 16])]);
test('each source is understood, and named', async () => {
  const line = '[1000,2000]', file = (title) => scrambled(`[ti:${title}]\r\n${line}<0,500,0>Paper <500,1300,0>boats\r\n[4000,900]<0,400,0>Cups <400,500,0>of rain\r\n`).toString('base64');
  const ncm = { songs: [{ id: 7, name: '', artists: [{ name: SONG.artist }], duration: 200_400 }] };
  const SHORT = TTML.replaceAll('1:02:03.5', '7').replaceAll('1:02:04', '8');
  const known = {
    LyricsPlus: (t) => ({ 'lyricsplus.binimum.org/v2/lyrics/get': { type: 'Word', metadata: { title: t, artist: SONG.artist }, lyrics: [['Paper ', 'boats'], ['Cups ', 'of rain']].map((w, n) => ({ time: 1000 + n * 3000, duration: 1000, text: w.join(''), syllabus: w.map((text, i) => ({ time: 1000 + n * 3000 + i * 500, duration: 400, text })) })) } }),
    'Better Lyrics': () => ({ 'api.betterlyrics.org/getLyrics': { ttml: SHORT } }),
    LRCLIB: (t) => ({ 'lrclib.net/api/search': [{ trackName: `${t} (Live)`, artistName: SONG.artist, duration: 200, syncedLyrics: '[00:01.00]No\n[00:02.00]No' }, { trackName: t, artistName: SONG.artist, duration: 201.2, syncedLyrics: '[00:01.00]Paper boats\n[00:04.00]Cups of rain' }] }),
    Unison: (t) => ({ 'unison.boidu.dev/lyrics': { success: true, data: { song: t, artist: SONG.artist, format: 'lrc', lyrics: '[00:01.00]<00:01.00>Paper <00:01.50>boats\n[00:04.00]<00:04.00>Cups <00:04.40>of rain' } } }),
    'QQ Music': (t) => ({ 'api.betterlyrics.org/qq/getLyrics': { lyrics: `<QrcInfos><Lyric_1 LyricContent="[ti:${t}]&#10;[ar:${SONG.artist}]&#10;${line}Paper (1000,500)boats(1500,1300)&#10;[4000,900]Cups (4000,400)of rain(4400,500)"/></QrcInfos>` } }),
    'Bini Lyrics': (t) => ({ 'lrc.red/api/v1': { results: [{ track_name: t, artist_name: SONG.artist, duration: 200, timing_type: 'word', lyricsUrl: 'https://lrc.red/s/1.ttml' }] }, 'lrc.red/s/1.ttml': SHORT }),
    NetEase: (t) => ({ 'music.163.com/api/search/get': { result: { songs: ncm.songs.map((x) => ({ ...x, name: t })) } }, 'music.163.com/api/song/lyric': ({ id }) => ({ lrc: { lyric: '[00:01.00]No' }, yrc: { lyric: id === '7' ? `${line}(1000,500,0)Paper (1500,1300,0)boats\n[4000,900](4000,400,0)Cups (4400,500,0)of rain` : '' } }) }),
    KuGou: (t) => ({ 'lyrics.kugou.com/search': { candidates: [{ id: 3, accesskey: 'k', singer: SONG.artist, song: t, duration: 200_000 }] }, 'lyrics.kugou.com/download': ({ id, accesskey }) => (id === '3' && accesskey === 'k' ? { content: file(t) } : 404) }),
    'Lyrics.ovh': (t) => ({ [`api.lyrics.ovh/v1/${SONG.artist}/${t}`]: { lyrics: 'Paper boats\n\nCups of rain' } }),
  };
  for (const [name, answers] of Object.entries(known)) {
    const title = `Harbour by ${name}`; made.answers = answers(title);
    const { status, data } = await ada(about({ title }));
    assert.deepEqual([status, data.source, data.kind], [200, name, { LRCLIB: 'lines', 'Lyrics.ovh': 'plain' }[name] ?? 'words'], name);
    assert.match(texts(data.lines).join(' '), /^Paper boats.*Cups of rain/, name);
    if (data.kind !== 'plain') assert.deepEqual(starts(data.lines).slice(0, 1), [1], name);
  }
  // a live recording says so only in the file itself
  made.answers = known.KuGou('Harbour at Home'); made.answers['lyrics.kugou.com/download'] = { content: file('Harbour at Home (Live)') };
  assert.equal((await ada(about({ title: 'Harbour at Home' }))).data.kind, 'none');
});
test('a service that sends too much, or sends us elsewhere, is left', async () => {
  const good = lrclib(200, { syncedLyrics: '[00:01.00]Paper boats\n[00:04.00]Cups of rain' }), kind = async (title) => (await ada(about({ title }))).data.kind;
  made.answers = { 'lrclib.net/api/search': (q) => [...good(q), 'x'.repeat(3e6)] };
  assert.equal(await kind('A lot'), 'lines', 'what LRCLIB says about a wordy song can be 2 MB');
  made.answers = { 'lrclib.net/api/search': (q) => [...good(q), 'x'.repeat(5e6)] };
  assert.equal(await kind('Too much'), 'none');
  made.answers = { 'lrclib.net/api/search': new URL(`${made.url}/inside`), inside: good({ track_name: 'Elsewhere', artist_name: SONG.artist }) };
  assert.equal(await kind('Elsewhere'), 'none'); assert.ok(!made.asked.includes('inside'));
  assert.throws(() => unscrambled(scrambled(Buffer.alloc(20e6))), { code: 'ERR_BUFFER_TOO_LARGE' });
});
test('YouTube Music has them for the upload itself', async () => {
  made.answers = {};
  const line = (lyricLine, from, to) => ({ lyricLine, cueRange: { startTimeMilliseconds: String(from), endTimeMilliseconds: String(to) } });
  Object.assign(s.yt.lyrics, { upload00001: { tab: { browseEndpoint: { browseId: 'MPLYt_words' } } }, MPLYt_words: { a: { timedLyricsData: [line('Paper boats', 1000, 2000), line('♪', 2000, 4000), line('Cups of rain', 4000, 5000)] } } });
  assert.deepEqual((await ada(about({ title: 'Harbour at Night', id: 'upload00001' }))).data, { kind: 'lines', source: 'YouTube Music', lines: [{ text: 'Paper boats', start: 1, end: 2 }, { text: 'Cups of rain', start: 4, end: 5 }] });
  Object.assign(s.yt.lyrics, { upload00002: s.yt.lyrics.upload00001, MPLYt_words: { a: { musicDescriptionShelfRenderer: { description: { runs: [{ text: 'Paper boats\r\nCups of rain' }] } } } } });
  assert.equal((await ada(about({ title: 'Harbour at Noon', id: 'upload00002' }))).data.kind, 'plain');
});
test('what was found is kept, and so is that there is nothing; when nobody answers it says so', async () => {
  made.answers = { 'lrclib.net/api/search': lrclib(200, { syncedLyrics: '[00:01.00]Paper boats\n[00:04.00]Cups of rain' }) };
  const first = await ada(about({ title: 'Kept' })), asked = made.asked.length;
  assert.deepEqual((await ada(about({ title: 'Kept' }))).data, first.data); assert.equal(made.asked.length, asked);
  made.answers = {};
  assert.deepEqual((await ada(about({ title: 'Nothing' }))).data, { kind: 'none', lines: [] });
  made.answers = { 'lrclib.net/api/search': lrclib(200, { instrumental: true }) };
  assert.equal((await ada(about({ title: 'Nothing' }))).data.kind, 'none', 'for a day');
  assert.deepEqual((await ada(about({ title: 'Tune' }))).data, { kind: 'instrumental', source: 'LRCLIB', lines: [] });
  made.answers = Object.fromEntries(['lrclib.net/api/search', 'lyricsplus.binimum.org/v2/lyrics/get', 'api.betterlyrics.org/getLyrics', 'api.betterlyrics.org/qq/getLyrics', 'unison.boidu.dev/lyrics', 'lrc.red/api/v1', 'music.163.com/api/search/get', 'lyrics.kugou.com/search', 'api.lyrics.ovh/v1/The Ferries/Storm'].map((at) => [at, 503]));
  s.yt.down = true;
  const { status, data } = await ada(about({ title: 'Storm', id: 'upload00003' }));
  assert.deepEqual([status, data.error], [502, 'Lyrics can’t be reached right now']);
  s.yt.down = false; made.answers = { 'lrclib.net/api/search': lrclib(200, { plainLyrics: 'Paper boats\nCups of rain' }) };
  assert.equal((await ada(about({ title: 'Storm', id: 'upload00003' }))).data.kind, 'plain', 'trouble isn’t kept');
  // and once there were some, they aren't given up when nobody has them any more
  const db = new DatabaseSync(path.join(s.home, 'fetched.sqlite'));
  db.exec(`PRAGMA busy_timeout = 5000; UPDATE answers SET at = 1 WHERE key LIKE '%storm%'`); db.close();
  made.answers = {};
  assert.equal((await ada(about({ title: 'Storm', id: 'upload00003' }))).data.kind, 'plain');
});
test('who asks for a song with a wrong upload or another record gets something wrong for nobody else', async () => {
  Object.assign(s.yt.lyrics, { upload00004: { tab: { browseEndpoint: { browseId: 'MPLYt_other' } } }, MPLYt_other: { musicDescriptionShelfRenderer: { description: { runs: [{ text: OTHER.join('\n') }] } } } });
  const by = (album) => ({ type: 'Line', metadata: { title: 'Pier', artist: SONG.artist }, lyrics: [...VERSES, `This is on ${album}`].map((text, n) => ({ text, time: 1000 + n * 3000, duration: 1000 })) });
  made.answers = { 'lyricsplus.binimum.org/v2/lyrics/get': ({ album }) => by(album) };
  const last = async (o) => (await ada(about({ title: 'Pier', ...o }))).data.lines.at(-1).text;
  assert.equal(await last({ id: 'upload00004' }), OTHER[2]);
  assert.equal(await last({ id: 'upload00005' }), 'This is on Tide');
  assert.equal(await last({ id: 'upload00005', album: 'Ebb' }), 'This is on Ebb');
});
test('guests read what they may play: the starter disc', async () => {
  made.answers = { 'lrclib.net/api/search': lrclib(251, { syncedLyrics: '[00:01.00]Paper boats\n[00:04.00]Cups of rain' }) };
  const kidA = { title: 'Everything In Its Right Place', artist: 'Radiohead', s: 251, id: 'NUnXxh5U25Y' };
  assert.equal((await s.call(about(kidA))).data.kind, 'lines');
  for (const o of [{}, { ...kidA, id: 'humble00000' }]) assert.equal((await s.call(about(o))).status, 401);
  // what the song is called is said by the disc, so a guest can't make us ask for anything else
  const asked = made.asked.length;
  for (const o of [{ title: 'Airbag' }, { artist: 'Somebody' }, { album: 'x' }, { s: 1 }]) assert.equal((await s.call(about({ ...kidA, ...o }))).data.kind, 'lines');
  assert.equal(made.asked.length, asked);
  assert.equal((await ada('/api/lyrics?title=Harbour')).status, 422);
  for (const to of ['en&tl=xx', 'xx', 'EN', 'en-GB']) assert.equal((await ada(about({ to }))).status, 422, to);
});
test('translation and pronunciation, line by line', async () => {
  made.answers = { 'lrclib.net/api/search': lrclib(200, { syncedLyrics: '[00:01.00]港に朝がやってくる\n[00:04.00]OK go\n[00:08.00]紙の舟 ♪ 雨\n[00:12.00]港に朝がやってくる' }) };
  const get = async (o) => (await ada(about({ title: 'Minato', ...o }))).data.lines.map((l) => [l.in, l.say]);
  assert.deepEqual(await get({}), Array(4).fill([undefined, undefined]));
  assert.deepEqual(await get({ to: 'he' }), [['He: 港に朝がやってくる', undefined], ['He: OK go', undefined], ['He: 紙の舟 雨', undefined], ['He: 港に朝がやってくる', undefined]]);
  assert.deepEqual(await get({ say: 1 }), [[undefined, 'Sound 1'], [undefined, undefined], [undefined, 'Sound 2'], [undefined, 'Sound 1']]);
  const asked = made.asked.length;
  assert.deepEqual((await get({ to: 'he' }))[1], ['He: OK go', undefined]); assert.equal(made.asked.length, asked, 'kept as well');
  // lines that ran together are asked for again, fewer at a time
  let times = 0;
  made.answers['translate.googleapis.com/translate_a/single'] = (_, body) => { times++; const l = new URLSearchParams(body).get('q').split('\n♪\n'); return [[...(l.length > 2 ? [['all in one']] : l.map((x, n) => [`${n ? '♪' : ''}meaning of ${x}`])), [null, null, null, '']], null, 'ja']; };
  assert.deepEqual((await get({ to: 'fr' })).map(([t]) => t), ['Meaning of 港に朝がやってくる', 'Meaning of OK go', 'Meaning of 紙の舟 雨', 'Meaning of 港に朝がやってくる']); assert.equal(times, 3);
  // but only a few times for a song, and one after the other
  let now = 0, most = 0; times = 0;
  made.answers['lrclib.net/api/search'] = lrclib(200, { plainLyrics: Array.from({ length: 100 }, (_, n) => `港に朝が${n}`).join('\n') });
  made.answers['translate.googleapis.com/translate_a/single'] = async () => { times++; most = Math.max(most, ++now); await new Promise((ok) => setTimeout(ok, 20)); now--; return [[['all in one']], null, 'ja']; };
  const long = await get({ title: 'Nagai', to: 'fr' });
  assert.deepEqual([long.length, long[50], times, most], [100, [undefined, undefined], 7, 1]);
  made.answers['translate.googleapis.com/translate_a/single'] = 429;
  const { status, data } = await ada(about({ title: 'Minato', to: 'es' }));
  assert.deepEqual([status, data.error], [502, 'The translation can’t be reached right now']);
  // Korean needs nobody for the way it sounds
  made.answers['lrclib.net/api/search'] = lrclib(200, { plainLyrics: '항구 위로\n아침이 와요' });
  assert.deepEqual((await ada(about({ title: 'Hanggu', say: 1 }))).data.lines.map((l) => l.say), ['Hanggu wiro', 'Achimi wayo']);
});
test('lyrics that came with a song in the music folder', async () => {
  const dir = path.join(s.home, 'Music', 'The Ferries', 'Tide'), id = {};
  for (const [title, tags] of [['Beside', {}], ['Inside', { lyrics: [{ text: '[00:01.00]Paper boats\n[00:04.00]Cups of rain', contentType: 1, timeStampFormat: 0, syncText: [] }] }]]) {
    const r = await fetch(`${s.url}/api/music?name=${title}.wav`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', authorization: `Bearer ${owner.token}` }, body: await songFile({ title, artist: SONG.artist, album: 'Tide', ...tags }) }), { tracks } = (await ada(`/api/store/album/${(await r.json()).id}`)).data;
    id[title] = tracks.find((t) => t.title === title).yt[0];
  }
  await fs.writeFile(path.join(dir, 'Beside.lrc'), '[00:01.00]<00:01.00>Paper <00:01.40>boats\n[00:04.00]<00:04.00>Cups <00:04.60>of rain');
  made.answers = {};
  const beside = (await ada(about({ title: 'Beside', id: id.Beside, s: 8 }))).data, inside = (await ada(about({ title: 'Inside', id: id.Inside, s: 8 }))).data;
  assert.deepEqual([beside.kind, beside.source, beside.lines[0].words.length], ['words', 'the music folder', 2]);
  assert.deepEqual([inside.kind, texts(inside.lines)], ['lines', ['Paper boats', 'Cups of rain']]);
  // as an editor of today writes it, and those of before
  const umlauts = '[00:01.00]Müde am Meer\r\n[00:04.00]Es wird schon hell', marked = Buffer.from(`\ufeff${umlauts}`, 'utf16le');
  for (const b of [Buffer.from(umlauts), Buffer.from(`\ufeff${umlauts}`), marked, Buffer.from(marked).swap16(), Buffer.from(umlauts, 'latin1')]) {
    await fs.writeFile(path.join(dir, 'Beside.lrc'), b);
    assert.deepEqual(texts((await ada(about({ title: 'Beside', id: id.Beside, s: 8 }))).data.lines), ['Müde am Meer', 'Es wird schon hell']);
  }
  // plain text gives way to the same words with times, and not to others
  await fs.writeFile(path.join(dir, 'Beside.lrc'), 'Paper boats\nCups of rain');
  made.answers = { 'lrclib.net/api/search': lrclib(8, { syncedLyrics: '[00:01.00]Nobody knows this one\n[00:04.00]It is something else' }) };
  assert.equal((await ada(about({ title: 'Beside', id: id.Beside, s: 8 }))).data.kind, 'plain');
  made.answers = { 'lrclib.net/api/search': lrclib(9, { syncedLyrics: '[00:01.00]Paper boats\n[00:04.00]Cups of rain' }) };
  assert.equal((await ada(about({ title: 'Beside', id: id.Beside, s: 9 }))).data.source, 'LRCLIB');
});
