// Comparing the names of songs, records and people across services. They come from anywhere, so each pattern
// goes through a name once: `(?<!\s)\s*` doesn't begin again at every blank of a row.
export const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\$/g, 's').replace(/[’'`.]/g, '').replace(/&/g, ' and ').replace(/\s+/g, ' ');
// letters and digits only; a name without any stays as it is
export const bare = (s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || fold(s).trim();
// a censored word (F**k) says nothing about the title, so it is left out
export const words = (s) => fold(s).replace(/(?<!\S)\S*\*\S*/g, ' ').match(/[\p{L}\p{N}]+/gu) ?? [];
// "Song (feat. X) [Remastered 2011]" -> "Song"
export const core = (s) => s.replace(/(?<!\s)\s*[([](?:feat|ft|with|prod|explicit|clean|album version|bonus|intro|interlude|insert|skit|(?:\d{4} )?(?:digital )?remaster)[^)\]]{0,200}[)\]]/gi, '').replace(/(?<!\s)\s+(?:feat|ft)\.? [^]*$/i, '').trim() || s;

// How a record is known when only its artist and title are: "daft punk|discovery"
const unbracketed = (s) => s.replace(/(?<!\s)\s*[([].{0,200}?[)\]]/g, '');
export const plain = (s) => fold(unbracketed(s)).trim() || fold(s).trim();
export const lead = (artist) => artist.split(/,|&/)[0].trim();
export const keyFor = (artist, title) => `${plain(lead(artist))}|${plain(title)}`;

// How a song is known wherever it is: "daft punk|one more time". On a single, an album and its deluxe edition it is one song.
export const songKey = (by, title) => `${bare(lead(by))}|${bare(core(title))}`;
/** Whether two are one song to somebody who loves it: they share an upload, or go by the same artist and title. @param {{ by: string, title: string, yt: string[] }} a @param {{ by: string, title: string, yt: string[] }} b */
export const sameSong = (a, b) => a.yt.some((id) => b.yt.includes(id)) || songKey(a.by, a.title) === songKey(b.by, b.title);

// Release titles carry edition names ("COLLECTORS EDITION.", "Deluxe", "Remastered 2011") that
// MusicBrainz keeps on the release and often not on the release group. Compare without them.
const EDITION_WORDS = /\b(deluxe|expanded|collector'?s?|edition|anniversary|special|remaster(?:ed)?|bonus(?: tracks?)?|explicit|clean|version|international|int'?l|complete)\b/gi;
export const baseTitle = (s) => plain(unbracketed(s).replace(EDITION_WORDS, ' ').trim() || s);

// words an upload adds to a title without being another recording, and words that mean it is one
export const NOISE = new Set('official music video audio lyric lyrics visualizer visualiser hd hq 4k mv explicit dirty the a and remastered remaster version album topic vevo color coded'.split(' '));
const OTHER = 'live cover remix slowed reverb instrumental karaoke sped nightcore 8d acapella reaction tutorial mashup edit bass boosted clean demo parody loop hour drumless type extended chopped screwed trailer teaser snippet concert performance'.split(' ');
export const COPY = /karaoke|tribute|originally|made famous|in the style of|workout|ringtone|sped up|slowed|type beat|parody|remake|cover version/i;

// How surely an upload is the recording we want; 0 when it is not.
export function likeness(want, got) {
  const full = new Set(words(want.title)), title = words(core(want.title)), artist = words(want.artist.split(/,|&/)[0]);
  const have = words(got.title), joined = have.join(''), by = words(got.artist);
  const inTitle = (w) => have.includes(w) || joined.includes(w);
  if (OTHER.some((w) => have.includes(w) && !full.has(w))) return 0;
  if (!title.length || title.filter(inTitle).length / title.length < 0.75) return 0;
  // the artist's own channel, or a title that names them ("Drake - 9" on a label's channel)
  if (!artist.every((w) => by.includes(w)) && !by.join('').startsWith(artist.join('')) && !artist.every(inTitle)) return 0;
  const off = want.s && got.s ? Math.abs(want.s - got.s) : 6;
  if (off > 45) return 0;
  const extra = have.filter((w) => !full.has(w) && !artist.includes(w) && !NOISE.has(w)).length;
  return Math.max(0, 16 + (off <= 3 ? 5 : off <= 10 ? 2 : 0) - extra + (want.explicit && got.explicit ? 1 : 0) + (got.song ? 2 : 0));
}
