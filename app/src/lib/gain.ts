// By how much a song is turned up or down, so that different records play about equally loud. Loudness is the
// integrated loudness of ITU-R BS.1770, with the gates of EBU R128, in LUFS; a peak is the highest sample, 1 being full scale.
import type { Level } from './types.ts';

export const TARGET = -14; // LUFS, where the streaming services play, so that nothing here sounds quiet next to them
const MOST_UP = 15, MOST_DOWN = 24; // dB, whatever a tag may say
const ROOM = -1; // dB under full scale: as far up as the highest sample of a song goes

const lufsOf = (square: number) => -0.691 + 10 * Math.log10(square);
const meanOf = (all: number[]) => all.reduce((s, v) => s + v, 0) / all.length;
/** The loudness of the mean squares of 400 ms blocks: without silence, and without what is 10 LU under the rest. */
export function integrated(blocks: number[]) {
  const heard = blocks.filter((b) => lufsOf(b) > -70);
  if (!heard.length) return null;
  const gate = lufsOf(meanOf(heard)) - 10;
  return lufsOf(meanOf(heard.filter((b) => lufsOf(b) > gate)));
}

/** In decibels. Down is always safe. Up only as far as the highest sample leaves room, and not at all when that isn't known. */
export function gainFor(lufs: number, peak?: number) {
  const wanted = TARGET - lufs;
  if (wanted <= 0) return Math.max(wanted, -MOST_DOWN);
  return peak ? Math.max(0, Math.min(wanted, MOST_UP, ROOM - 20 * Math.log10(peak))) : 0;
}

const highest = (levels: (Level | undefined)[]) => (levels.every((l) => l?.peak) ? Math.max(...levels.map((l) => l!.peak!)) : undefined);
/** One gain for a whole record, so that its quiet songs stay as much quieter than its loud ones as it was mastered. It goes by the
 * loudness its tags give the record, or else by the songs that are known, each for as long as it lasts. While some are unknown, the
 * highest sample of the record is unknown too, so it is only ever turned down. */
export function recordGain(songs: { ms: number; level?: Level; record?: Level }[]) {
  const tagged = songs.flatMap((s) => s.record ?? []);
  if (tagged.length) {
    const sorted = tagged.map((r) => r.lufs).sort((a, b) => a - b), peaks = tagged.flatMap((r) => r.peak ?? []);
    return gainFor(sorted[sorted.length >> 1]!, peaks.length ? Math.max(...peaks) : highest(songs.map((s) => s.level)));
  }
  let sum = 0, long = 0;
  for (const s of songs) if (s.level) { const ms = s.ms || 240_000; sum += ms * 10 ** (s.level.lufs / 10); long += ms; }
  return long ? gainFor(10 * Math.log10(sum / long), highest(songs.map((s) => s.level))) : 0;
}
