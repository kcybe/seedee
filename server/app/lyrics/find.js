// Asks the sources for the lyrics of a song and chooses between what they say. Words with their own times are
// better than lines with times, and those are better than plain text.
import { tidy } from './formats.js';
import { bare } from '../services/names.js';
import { foreign, inOtherLetters, lengthFits, overlap, sameSong, traits } from './match.js';
import { ROUNDS } from './sources.js';

const HEAD_START = 1200; // milliseconds a round has to itself before the next is asked too
const LAST_CALL = 5000, FOR_WORDS = 2000; // to wait after the last round: for anything, or for something better than lines
const RANK = { words: 3, lines: 2, plain: 1, instrumental: 0 };
const ENGLISH = new Set('the and you i to a me my it in of is on that your im dont be for we all but with just know no so this what can its youre'.split(' '));
const SCRIPTS = { ja: /[\p{Script=Hiragana}\p{Script=Katakana}]/gu, ko: /\p{Script=Hangul}/gu, zh: /\p{Script=Han}/gu, he: /\p{Script=Hebrew}/gu, hi: /\p{Script=Devanagari}/gu, th: /\p{Script=Thai}/gu, el: /\p{Script=Greek}/gu };
// The language of a text, as far as its letters or the commonest words of English give it away. `said` is what
// the source thinks, which can be "English" for anything.
export function languageOf(text, said) {
  const [lang] = Object.entries(SCRIPTS).find(([, letters]) => (text.match(letters)?.length ?? 0) > 20) ?? [], other = inOtherLetters(text);
  if (lang || said && !(other && said.startsWith('en'))) return lang ?? said.split('-')[0].toLowerCase();
  const all = text.toLowerCase().replace(/['’]/g, '').match(/\p{L}+/gu) ?? [];
  return !other && all.filter((w) => ENGLISH.has(w)).length > all.length * 0.2 ? 'en' : undefined;
}

const textOf = (lines) => lines.map((l) => l.text).join('\n');
/** What a source said, if it is about this song and makes sense. `sure`: it told us which song it is. */
export function read(song, got) {
  if (!got || (got.title ? !sameSong(song, got) : !lengthFits(song.s, got.s))) return null;
  const { source, exact } = got, sure = !!got.title || !!exact, lines = tidy(got.lines ?? [], song), text = textOf(lines);
  if (got.instrumental || /纯音乐|純音樂/.test(text)) return { kind: 'instrumental', source, sure, lines: [] };
  if (lines.filter((l) => l.text).length < 2 || (foreign(song.title) && !foreign(text))) return null; // written the way it sounds, for people who can't read it
  const last = lines.at(-1).start;
  if (song.s && last > song.s + 5) return null;
  const kind = last === undefined ? 'plain' : lines.filter((l) => l.words).length > lines.length / 2 ? 'words' : 'lines';
  return { kind, source, sure, exact, lines, text, ...traits(text), s: got.s, lang: languageOf(text, got.lang) };
}

// An answer that doesn't say which song it is about has to agree with one that does. What is known to be of
// this very recording (`exact`) decides over all. And if one has a song in its own letters, another that has
// it in Latin ones only writes down how it sounds.
const agrees = (a, b) => a !== b && b.sure && !!b.text && overlap(a, b) > 0.5;
const denies = (a, b) => a !== b && b.sure && !!b.text && ((!a.other && b.other) || (!a.exact && (b.exact || !a.sure) && (overlap(a, b) ?? 1) < 0.35));
export const best = (answers) => answers.filter((a) => !a.text || !answers.some((b) => denies(a, b))).sort((a, b) => RANK[b.kind] - RANK[a.kind])[0];

// Some releases of a song begin a little sooner than others. If all lines are as much off from those of an
// answer that is about this one, they are moved by that. Below that it is only how people press a key.
const NOTICED = 0.4;
export function inStep(a, answers, song) {
  const by = answers.find((b) => b.exact && b.lines[0]?.start !== undefined) ?? answers.find((b) => b.kind === 'lines' && b.sure && b.s && lengthFits(b.s, song.s, 1.5));
  if (!by || by === a || a.exact || a.lines[0]?.start === undefined) return a.lines;
  const first = (lines) => new Map(lines.map((l) => [bare(l.text), l.start]).reverse()), theirs = first(by.lines);
  const off = [...first(a.lines)].filter(([text]) => theirs.has(text)).map(([text, start]) => theirs.get(text) - start).sort((x, y) => x - y), much = off[off.length >> 1];
  if (off.length < 4 || Math.abs(much) < NOTICED || off.filter((o) => Math.abs(o - much) < NOTICED).length < off.length * 0.7) return a.lines;
  const move = (t) => ({ ...t, start: Math.max(0, Math.round((t.start + much) * 1000) / 1000), end: Math.max(0, Math.round((t.end + much) * 1000) / 1000) });
  return a.lines.map((l) => ({ ...move(l), ...(l.words && { words: l.words.map(move) }) }));
}

/** What the app gets of an answer. */
export const told = ({ kind, source, lang = '', lines }) => ({ kind, source, ...(lang && { lang }), lines });
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** The best lyrics there are, or `kind: 'none'`. `known` is what we have already, from the song's own file. */
export async function find(song, { known = /** @type {object[]} */ ([]), rounds = ROUNDS, headStart = HEAD_START, lastCall = LAST_CALL, forWords = FOR_WORDS } = {}) {
  const answers = [...known], asked = [], stop = new AbortController();
  let answered = 0, enough;
  const done = new Promise((ok) => { enough = ok; });
  const ask = async (source) => {
    try { const a = read(song, await source(song, stop.signal)); answered++; if (a) answers.push(a); } catch { /* the others may do better */ }
    const a = best(answers);
    if (a?.kind === 'words' && answers.some((b) => b.kind !== 'plain' && agrees(a, b))) enough(true);
  };
  const wait = (ms) => Promise.race([done, Promise.all(asked).then(() => false), pause(ms).then(() => false)]);
  let over = false;
  for (const round of rounds) if (!over) {
    asked.push(...round.map(ask));
    over = await wait(best(answers)?.kind === 'lines' ? 0 : headStart);
    const a = best(answers);
    if (a?.kind === 'words' && a.sure) over = true; // with nobody to compare it with, but it says it is the one
  }
  if (!over) await wait(best(answers)?.kind === 'lines' ? forWords : lastCall);
  stop.abort();
  // That there is nothing is believed when at least half of those who were asked say so.
  if (answers.length === known.length && answered * 2 < asked.length) throw new Error('Too few sources of lyrics can be reached');
  const a = best(answers);
  return a ? told({ ...a, lines: inStep(a, answers, song) }) : { kind: 'none', lines: [] };
}
