// The lyrics of the song that plays, and where in them it is.
import { useEffect, useState } from 'react';
import { getLyrics } from './api';
import type { Album, LyricLine, Lyrics } from './types';

// Asked once for as long as the app is open; a question that failed is asked again.
const asked = new Map<string, Promise<Lyrics>>(), known = new Map<string, Lyrics>(); // and what came of it, for whoever can't wait
const keyOf = (a: Album, n: number, to = '', say = false) => { const t = a.tracks[n]; return JSON.stringify([t.title, t.by ?? a.artist, t.ms, to, say]); };
function lyricsOf(a: Album, n: number, to = '', say = false) {
  const key = keyOf(a, n, to, say);
  if (!asked.has(key)) asked.set(key, getLyrics(a, n, { to, say }).then((l) => { known.set(key, l); return l; }, (e) => { asked.delete(key); throw e; }));
  return asked.get(key)!;
}

/** Letters that aren't Latin, so that it can be of use to read how they sound. */
export const foreign = (lyrics: Lyrics) => lyrics.lines.some((l) => /(?:(?!\p{Script=Latin})\p{L}){2}/u.test(l.text));
/** What there is to ask for besides the lyrics themselves: no translation into their own language, and no pronunciation of Latin letters. */
export const extrasOf = (lyrics: Lyrics, to: string, say: boolean) => (lyrics.lines.length ? { to: to.split('-')[0] === lyrics.lang ? '' : to, say: say && foreign(lyrics) } : { to: '', say: false });

// They come by themselves first, because translating takes longer and can fail. `trouble` is about either.
export function useLyrics(album: Album, n: number, to: string, say: boolean, tries: number) {
  const track = album.tracks[n], [bare, setBare] = useState<{ of?: object; lyrics?: Lyrics; trouble?: string }>(() => { const lyrics = known.get(keyOf(album, n)); return lyrics ? { of: track, lyrics } : {}; }), [full, setFull] = useState<{ of?: Lyrics; lyrics?: Lyrics; trouble?: string }>({});
  const now = bare.of === track ? bare : {}, { lyrics } = now, wanted = lyrics ? extrasOf(lyrics, to, say) : { to: '', say: false };
  useEffect(() => {
    let on = true;
    setBare((b) => (b.of === track && b.lyrics ? b : {})); // these stay if it is their translation that is asked for again
    lyricsOf(album, n).then((lyrics) => { if (on) setBare({ of: track, lyrics }); if (album.tracks[n + 1]) lyricsOf(album, n + 1).catch(() => {}); }, (e: Error) => { if (on) setBare({ of: track, trouble: e.message }); });
    return () => { on = false; };
  }, [album, n, track, tries]);
  useEffect(() => {
    if (!lyrics || !(wanted.to || wanted.say)) return setFull({});
    let on = true;
    lyricsOf(album, n, wanted.to, wanted.say).then((l) => { if (on) setFull({ of: lyrics, lyrics: l }); }, (e: Error) => { if (on) setFull({ of: lyrics, trouble: e.message }); });
    return () => { on = false; };
  }, [album, n, lyrics, wanted.to, wanted.say, tries]);
  return { ...now, ...(lyrics && full.of === lyrics && full) };
}

// A line stays lit until the next one begins, unless that takes long.
const LINGER = 4;
export const litUntil = (lines: LyricLine[]) => lines.map((l, n) => (l.back ? l.end! : Math.max(l.end!, Math.min(l.end! + LINGER, lines.slice(n + 1).find((o) => !o.back)?.start ?? 0))));
