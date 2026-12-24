// Which record is this? Finds it, and its CD pressings, in MusicBrainz.
import { baseTitle, keyFor, lead, plain } from '../services/names.js';
import { musicbrainz } from './fetch.js';
import { saved } from '../services/store.js';

const lucene = (s) => s.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ').replace(/\s+/g, ' ').trim();

// { group, cds: [release ids] }
export const record = (artist, title) => saved(`mb:v2:${keyFor(artist, title)}`, 90, async () => {
  const name = title.replace(/\s*[([].*?[)\]]/g, '').trim() || title;
  const base = baseTitle(title);
  const ask = async (text) => {
    const q = `release:"${lucene(text)}" AND artist:"${lucene(lead(artist))}"`;
    return (await musicbrainz(`https://musicbrainz.org/ws/2/release?query=${encodeURIComponent(q)}&fmt=json&limit=40`)).releases ?? [];
  };
  let raw = await ask(name);
  const good = (r) => r.score >= 75 && r['release-group'] && baseTitle(r.title) === base;
  if (!raw.some(good) && base !== plain(name)) raw = raw.concat(await ask(base));
  // exact title first, then editions of the same base title
  const list = raw.filter(good).sort((a, b) => (plain(a.title) === plain(title) ? 0 : 1) - (plain(b.title) === plain(title) ? 0 : 1));
  const type = (r) => ({ Album: 0, EP: 1, Single: 2 }[r['release-group']['primary-type']] ?? 3) + (r['release-group']['secondary-types']?.length ? 4 : 0);
  list.sort((a, b) => type(a) - type(b));
  const group = list[0]?.['release-group'].id ?? null;
  return { group, cds: list.filter((r) => r['release-group'].id === group && r.media?.some((m) => m.format?.includes('CD'))).map((r) => r.id).slice(0, 9) };
});
