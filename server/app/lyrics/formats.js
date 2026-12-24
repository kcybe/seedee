// Reads lyrics as the services write them down. Everything comes out as lines in the order they are sung:
// { text, start, end, words: [{ text, start, end }], who, back }, with times in seconds. What a format
// doesn't say is left out. The texts of the words together are the text of the line, spaces included.
// Anybody may have written what is read here, and the whole server waits while it is. So each pattern goes
// through a text once, whatever is in it, and what is longer than any song isn't read at all.
import { bare, lead } from '../services/names.js';
import { names } from './match.js';

const LARGEST = 200_000; // characters. The wordiest song we know of, "Rap God", has 90,000 with a time for every word
const SUNG = 30_000; // characters of all its lines together, where that one has 8,000
const reader = (read, nothing = []) => (text) => (text.length > LARGEST ? nothing : read(text));
const ms = (n) => Math.round(n) / 1000;
const joined = (words) => words.map((w) => w.text).join('');
const timed = (words, more) => ({ ...more, text: joined(words), ...(words.length && { start: words[0].start, end: words.at(-1).end, words }) });

// ---------- plain text ----------
// An empty line stays, once, between two verses. "[Chorus]" is a note about the song and not sung.
export const plain = reader((text) => text.split(/\r\n?|\n/).map((t) => ({ text: t.trim() })).filter((l) => !/^\[[^\]]*\]$/.test(l.text))
  .filter((l, n, all) => l.text || all[n - 1]?.text).filter((l, n, all) => l.text || n < all.length - 1));

// ---------- LRC ----------
// "[01:02.34]A line", with "<01:02.34>" before each word if it is the enhanced kind, "v2:" for another
// singer and "[bg: …]" for the voices behind the line above it.
const STAMP = String.raw`(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?`, STAMPS = new RegExp(String.raw`^((?:\[${STAMP}\]\s*)+)([^]*)`), BEFORE = new RegExp(`\\[${STAMP}\\]`, 'g'), WITHIN = new RegExp(`<${STAMP}>`, 'g');
const seconds = ([, m, s, part = '0']) => Number(m) * 60 + Number(s) + Number(`0.${part}`);
export const lrc = reader((text) => {
  const early = Number(/^[ \t]*\[offset:[ \t]*([+-]?\d+)/im.exec(text)?.[1] ?? 0) / 1000, lines = [], times = (text, stamp) => [...text.matchAll(stamp)].map((m) => ms(Math.max(0, seconds(m) - early) * 1000));
  for (const row of text.split(/\r\n?|\n/).map((r) => r.trim())) {
    const behind = /^\[bg:([^]*)\]$/i.exec(row)?.[1], [, stamps = '', , , , rest = ''] = STAMPS.exec(row) ?? [];
    if (!stamps && !behind) continue;
    const [, voice, said] = /^(?:v(\d+):)?\s*([^]*)/i.exec((behind ?? rest).trim()), who = voice && { who: `v${voice}` }, marks = times(said, WITHIN), pieces = said.split(WITHIN).filter((_, n) => n % 4 === 0), line = pieces.join('');
    const words = marks.map((start, n) => ({ text: pieces[n + 1], start, ...(n + 1 < marks.length && { end: marks[n + 1] }) })).filter((w) => w.text.trim());
    if (behind) { if (words.length) lines.push(timed(words, { back: true, ...who })); continue; }
    for (const start of times(stamps, BEFORE)) lines.push({ text: line, start, ...who, ...(words.length && { words }) });
  }
  return lines.length ? lines : plain(text);
});

// ---------- TTML ----------
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const unescaped = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => (name ? NAMED[name] ?? all : String.fromCodePoint(parseInt(hex ?? dec, hex ? 16 : 10))));
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/(?<![\w:.-])([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(([, key, a, b]) => [key, unescaped(a ?? b)]));
const tags = (xml, name) => [...xml.matchAll(new RegExp(`<${name}\\b([^<>]*)>`, 'g'))].map(([, a]) => attributes(a));
const clock = (s) => (s ? ms(s.replace(/s$/, '').split(':').reduce((sum, part) => sum * 60 + Number(part), 0) * 1000) : undefined); // "1:02.345", "62.345s"

// A <p> is a line and a <span> with times a word, or a part of one: only what is between them is a space.
// A span can also hold the voices in the background, or a translation, which we don't want from here.
export const ttml = reader((xml) => {
  const lines = [], open = [], everybody = new Set(tags(xml, 'ttm:agent').filter((a) => a.type === 'group').map((a) => a['xml:id']));
  let line = null, behind = null;
  const begin = (more) => { const l = { text: '', words: [], ...more }; lines.push(l); return l; };
  for (const [piece, close, name, rest = ''] of xml.slice(Math.max(0, xml.search(/<body\b/))).matchAll(/<(\/?)([\w:]+)(?![\w:])([^<>]*)>|[^<]+/g)) {
    const to = behind ?? line, now = open.at(-1);
    if (name === 'p') { const a = attributes(rest), agent = a['ttm:agent']; line = close ? null : begin({ start: clock(a.begin), end: clock(a.end), ...(agent && { who: everybody.has(agent) ? 'all' : agent }) }); }
    else if (!to || rest.endsWith('/')) continue;
    else if (name === 'span' && close) { if (open.pop()?.role === 'x-bg') behind = null; }
    else if (name === 'span') {
      const a = attributes(rest), role = a['ttm:role'] ?? '';
      open.push({ role, start: clock(a.begin), end: clock(a.end), aside: now?.aside || /^x-(?!bg)/.test(role) });
      if (role === 'x-bg') behind = begin({ start: line.start, end: line.end, back: true, ...(line.who && { who: line.who }) });
    } else if (!name && !now?.aside) {
      const text = unescaped(piece).replace(/\s+/g, ' ');
      if (now?.start !== undefined && text.trim()) to.words.push({ text, start: now.start, end: now.end });
      else if (to.words.length) to.words.at(-1).text += text;
      else to.text += text;
    }
  }
  return lines.map(({ words, ...l }) => (words.length ? timed(words, l) : l));
});
/** What a TTML file says about its song: how long it is, and its language. */
export const about = reader((xml) => ({ s: clock(tags(xml, 'body')[0]?.dur), lang: tags(xml, 'tt')[0]?.['xml:lang'] }), {});

// ---------- the Chinese services ----------
// A line is "[start,length]" and its words, each with its own start and length: before it at KuGou, where
// the start counts from that of the line, and at NetEase, and behind it at QQ Music.
const byWord = (mark, { inside = false, behind = false } = {}) => reader((text) => text.split(/\r?\n/).flatMap((row) => {
  const [, from, long, rest] = /^\[(\d+),(\d+)\](.*)$/.exec(row) ?? [], words = [];
  if (!from) return [];
  const pieces = rest.split(mark); // a text, and then a start, a length and a text again and again
  for (let n = 1; n < pieces.length; n += 3) { const start = Number(pieces[n]) + (inside ? Number(from) : 0); words.push({ text: pieces[behind ? n - 1 : n + 2], start: ms(start), end: ms(start + Number(pieces[n + 1])) }); }
  return [{ ...timed(words.filter((w) => w.text)), start: ms(from), end: ms(Number(from) + Number(long)) }];
}));
export const krc = byWord(/<(\d+),(\d+),\d+>/, { inside: true });
export const yrc = byWord(/\((\d+),(\d+),\d+\)/);
export const qrc = byWord(/\((\d+),(\d+)\)/, { behind: true });

// ---------- putting them in order ----------
const CREDIT = /^(?:(?!男|女|合)\p{Script=Han}[\p{Script=Han}\s/]{0,9}|(?:lyrics?|music|words|composed|written|produced|arranged|mixed|mastered|composer|lyricist|producer|arranger|artist|title|album)(?: (?:and|&) \w+)?(?: by)?)\s*[:：]|^.{1,40}：$/iu; // and "Lady Gaga：" above what she sings
const card = (text, song) => { const has = bare(text); return / [-–] /.test(text) && has.includes(bare(lead(song.artist))) && names(song.title).some((n) => bare(n) && has.includes(bare(n))); };
const flash = (l) => l.end > l.start && l.end - l.start < l.text.length * 0.012; // nobody sings that fast: it is a credit again
const MUTE = /^[\s♪♫♩♬.…·*-]*$/;
const LONGEST = 12; // seconds that a line stays when nobody says how long it is sung

// Some tools share the time of a line out among its words, and that is worse than no words.
const madeUp = (lines) => { const long = lines.filter((l) => l.words?.length > 3); return long.length > 2 && long.filter(({ words: [first, ...rest] }) => rest.slice(0, -1).every((w) => Math.abs((w.end - w.start) - (first.end - first.start)) < 0.012)).length > long.length * 0.7; };

/** The lines as the app wants them: without who made the song, each with an end, and words only if they make sense. */
export function tidy(raw, song) {
  if (raw.reduce((sum, l) => sum + l.text.length + 1, 0) > SUNG) return []; // a line with many stamps comes out many times
  const inTime = raw.filter((l) => Number.isFinite(l.start)), stamped = inTime.length > raw.length / 2 && new Set(inTime.map((l) => l.start)).size > 1;
  const clean = (text) => text.replace(/[\u2e80-\u2fdf]/g, (c) => c.normalize('NFKC')).replace(/\s+/g, ' '); // some write 二 as the sign for its radical
  const kept = (stamped ? inTime.sort((a, b) => a.start - b.start) : raw).map((l) => ({ ...l, text: clean(l.text).trim() })).filter((l, n) => !CREDIT.test(l.text) && !flash(l) && !(n < 3 && card(l.text, song)));
  if (!stamped) return plain(kept.map((l) => l.text).join('\n'));
  const fake = madeUp(kept), last = kept.at(-1)?.start ?? 0, front = kept.filter((l) => !l.back);
  let ahead = 0;
  const lines = kept.map((l) => {
    while (front[ahead]?.start <= l.start) ahead++;
    const next = front[ahead]?.start ?? Math.max(last + 5, Math.min(song.s || Infinity, last + LONGEST)), end = l.end > l.start ? l.end : Math.min(next, l.start + LONGEST);
    const words = !fake && l.words?.map((w, i, all) => ({ text: clean(w.text), start: w.start, end: w.end ?? all[i + 1]?.start ?? end }));
    const sound = words && words.every((w, i) => w.end >= w.start && w.start >= (words[i - 1]?.start ?? l.start - 0.5)) && words.at(-1).start <= end + 0.5;
    return { ...l, end: sound ? Math.max(end, words.at(-1).end) : end, words: sound ? words : undefined };
  }).filter((l) => !MUTE.test(l.text));
  return voices(lines).map(({ text, start, end, words, who, back }) => {
    const bracketed = back && /^\(.*\)$/.test(text); // it's small already
    if (words) { words[0].text = words[0].text.trimStart(); words.at(-1).text = words.at(-1).text.trimEnd(); if (bracketed) { words[0].text = words[0].text.slice(1); words.at(-1).text = words.at(-1).text.slice(0, -1); } }
    return { text: words ? joined(words) : bracketed ? text.slice(1, -1) : text, start, end, ...(words && { words }), ...(who !== undefined && { who }), ...(back && { back }) };
  });
}
// Singers by number, in the order they come in, and only when there are two or more. Everybody together has none.
function voices(lines) {
  const numbers = new Map([...new Set(lines.map((l) => l.who).filter((w) => w && w !== 'all'))].map((who, n) => [who, n]));
  return lines.map((l) => ({ ...l, who: numbers.size > 1 ? numbers.get(l.who) : undefined }));
}
