// Lyrics in another language, and how they sound in Latin letters. Google Translate gives both at once and
// without a key, the way its button in a browser does.
import { ask } from '../scans/fetch.js';
import { romanised } from './korean.js';
import { foreign } from './match.js';

const MARK = '♪', LONGEST = 1400, AGAIN = 6; // characters in one request, and how many more a song can take
const parts = (text) => (text ?? '').split(MARK).map((s) => s.trim().replace(/^[-–]\s*/, '')); // a leading "-" is Google's, for a word it takes to belong to the mark

// What each text means and how it sounds, or null if they ran together.
async function meaning(texts, to) {
  const r = await ask(`https://translate.googleapis.com/translate_a/single?${new URLSearchParams([['client', 'gtx'], ['sl', 'auto'], ['tl', to], ['dt', 't'], ['dt', 'rm']])}`, {
    method: 'POST', body: new URLSearchParams({ q: texts.join(`\n${MARK}\n`) }), signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw new Error(`Google Translate answered ${r.status}`);
  const [pieces] = JSON.parse(r.text), meant = parts(pieces.map((p) => p[0] ?? '').join('')), said = parts(pieces.at(-1)?.[3]), fits = (a) => a.length === texts.length;
  return fits(meant) || texts.length === 1 ? texts.map((_, n) => ({ in: meant[n], say: fits(said) ? said[n] : '' })) : null;
}

const same = (a, b) => a.toLowerCase().replace(/[^\p{L}]/gu, '') === b.toLowerCase().replace(/[^\p{L}]/gu, '');
const asLine = (s) => s.replace(/^\P{L}*\p{Ll}/u, (c) => c.toUpperCase());
/** For each line `in`, what it means in the language `to`, and `say`, how it sounds, where that helps. */
export async function translate(texts, to) {
  const korean = new Map(texts.map((t) => [t, romanised(t)]).filter(([t, r]) => r !== t && !foreign(r))), by = new Map(), rounds = [];
  for (const text of new Set(texts)) {
    if (!/\p{L}/u.test(text) || (!to && (korean.has(text) || !foreign(text)))) continue;
    const t = { text, clean: text.replaceAll(MARK, ' ').replace(/\s+/g, ' ') }, last = rounds.at(-1);
    if (last && last.reduce((sum, x) => sum + x.clean.length + 3, t.clean.length) < LONGEST) last.push(t); else rounds.push([t]);
  }
  // Lines that ran together are asked for again in two halves, a few times and one after the other. What even
  // then can't be told apart stays without a translation.
  const put = async (round) => {
    const got = await meaning(round.map((t) => t.clean), to || 'en'), half = Math.ceil(round.length / 2);
    got?.forEach((m, n) => by.set(round[n].text, m));
    return got ? [] : [round.slice(0, half), round.slice(half)];
  };
  const again = (await Promise.all(rounds.map(put))).flat();
  for (let n = 0; n < AGAIN && again.length; n++) again.push(...await put(again.shift()));
  return texts.map((t) => {
    const means = by.get(t)?.in, sounds = foreign(t) && (korean.get(t) ?? by.get(t)?.say);
    return { ...(means && !same(means, t) && { in: asLine(means) }), ...(sounds && !same(sounds, t) && { say: asLine(sounds) }) };
  });
}
