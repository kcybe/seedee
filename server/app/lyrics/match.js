// Is what a service found the song that was asked for? The words of another song are worse than none.
import { bare, core, fold } from '../services/names.js';

// Letters of a script that isn't Latin, two or more in a row: a song can be called "Δ" and be in English.
export const foreign = (s) => /(?:(?!\p{Script=Latin})\p{L}){2}/u.test(s);
// Whether a text is mostly written so. Some have a translation in other letters between the lines.
export const inOtherLetters = (text) => (text.match(/(?!\p{Script=Latin})\p{L}/gu)?.length ?? 0) > (text.match(/\p{L}/gu)?.length ?? 0) * 0.2;
// Another recording has other words, or the same ones at other times.
const EDITION = /\b(?:live|remix|acoustic|unplugged|instrumental|karaoke|cover|demo|sped[ -]?up|slowed|reverb|nightcore|orchestral|a ?cappella|reprise|session|concert|mashup|rehearsal)\b|现场|現場|伴奏|翻唱|混音|演唱会|演唱會|ライブ|カラオケ|라이브|반주|리믹스|קריוקי/giu;
const BRACKETS = /[([（【「『](.{0,200}?)[)\]）】」』]/g;
const editions = (title) => [...new Set(title.toLowerCase().match(EDITION))].sort().join();
const numbers = (title) => (core(title).match(/(?<!\d)\d{1,3}(?!\d)/g) ?? []).map(Number).sort().join(); // "Pt. 1" isn't "Pt. 2", but a year is only that of a remaster
export const names = (title) => [title, core(title), title.replace(BRACKETS, ' '), title.split(/ [-–—|/] /)[0], ...[...title.matchAll(BRACKETS)].map((m) => m[1])];
const people = (artist) => [artist, ...artist.split(/[,&、/;·()（）]| x | (?:feat|ft)\.? | with | and | и | ו/i)];
const meet = (a, b) => { const has = new Set(a.map(bare).filter(Boolean)); return b.some((s) => has.has(bare(s))); };
const SPARE = 5, CLOSE = 2; // seconds
const LONGEST = 500, MOST = 30; // characters in the name of a song or of all who sing it, and songs to look through

export const lengthFits = (want, got, spare = SPARE) => !want || !got || Math.abs(want - got) <= spare;
export function sameSong(want, got) {
  if (got.title.length > LONGEST || got.artist.length > LONGEST) return false;
  if (!lengthFits(want.s, got.s) || editions(want.title) !== editions(got.title) || numbers(want.title) !== numbers(got.title)) return false;
  const title = meet(names(want.title), names(got.title)), artist = meet(people(want.artist), people(got.artist));
  if (title && artist) return true;
  // "아이유" and "IU", or "夜に駆ける" and "Yoru ni Kakeru": one of the two in other letters is fine if the length is right.
  return !!(want.s && got.s) && lengthFits(want.s, got.s, CLOSE) && ((title && foreign(want.artist) !== foreign(got.artist)) || (artist && foreign(want.title) !== foreign(got.title)));
}
/** Of what a search found, the song itself, and of several the one whose length is nearest. */
export const theSong = (want, found, as) => found.slice(0, MOST).map((x) => ({ x, got: as(x) })).filter(({ got }) => got.title && got.artist && sameSong(want, got))
  .sort((a, b) => (Math.abs((want.s || a.got.s) - a.got.s) || 0) - (Math.abs((want.s || b.got.s) - b.got.s) || 0))[0]?.x;

// What a text is compared by: its scraps of three letters, and whether it is in other letters than Latin ones.
export const traits = (text) => { const s = fold(text).replace(/[^\p{L}\p{N}]+/gu, ''); return { other: inOtherLetters(text), scraps: new Set(Array.from({ length: Math.max(0, s.length - 2) }, (_, n) => s.slice(n, n + 3))) }; };
// How much of the shorter of two texts is in the other, from 0 to 1. Null if they are in different letters.
export function overlap(a, b) {
  if (a.other !== b.other) return null;
  const [few, many] = [a.scraps, b.scraps].sort((x, y) => x.size - y.size);
  return few.size ? [...few].filter((s) => many.has(s)).length / few.size : 0;
}
