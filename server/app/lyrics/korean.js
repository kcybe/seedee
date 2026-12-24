// Korean the way it sounds, in Latin letters (the Revised Romanization that signs in Korea use). A translation
// service spells it letter by letter: "salanghandaneun mal-ieyo" for what is said as "saranghandaneun marieyo".
const FIRST = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const MIDDLE = 'a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i'.split(' ');
// What ends a syllable: how it sounds by itself, and before a vowel what stays and what goes over to the next one.
const LAST = '||,k||g,k||kk,k|k|s,n||n,n|n|j,n||n,t||d,l||r,k|l|g,m|l|m,l|l|b,l|l|s,l|l|t,p|l|p,l||r,m||m,p||b,p|p|s,t||s,t||ss,ng|ng|,t||j,t||ch,k||k,t||t,p||p,||'.split(',').map((s) => s.split('|'));
const [N, R, M, NONE, H] = [2, 5, 6, 11, 18], NASAL = { k: 'ng', t: 'n', p: 'm' }, HARD = { 0: 'k', 3: 't', 12: 'ch' };

// How the end of one syllable and the beginning of the next change each other: [end, beginning]
function between(last, next, vowel) {
  const [closed, stay, over] = LAST[last], breath = [6, 15, 27].includes(last); // ㄶ ㅀ ㅎ
  if (next === undefined) return [closed];
  if (next === NONE) return [stay, vowel === 20 && last === 7 ? 'j' : vowel === 20 && last === 25 ? 'ch' : over];
  if (breath && HARD[next]) return [closed, HARD[next]];
  if (next === H && NASAL[closed]) return [stay, last === 22 ? 'ch' : closed];
  if (next === N || next === M) return closed === 'l' && next === N ? ['l', 'l'] : [NASAL[closed] ?? (last === 27 ? 'n' : closed), FIRST[next]];
  if (next === R) return closed === 'l' || closed === 'n' ? ['l', 'l'] : [NASAL[closed] ?? closed, closed ? 'n' : 'r'];
  return [closed, FIRST[next]];
}
export const romanised = (text) => text.replace(/[가-힣]+/g, (word) => {
  const all = [...word].map((c) => { const n = c.charCodeAt(0) - 0xac00; return [Math.floor(n / 588), Math.floor((n % 588) / 28), n % 28]; });
  let begin = FIRST[all[0][0]];
  return all.map(([, vowel, last], n) => { const [end, next] = between(last, ...(all[n + 1] ?? [])), s = begin + MIDDLE[vowel] + end; begin = next; return s; }).join('');
});
