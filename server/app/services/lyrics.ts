// The words of a song: from its own file if it has them, or else from the sources in ../lyrics.
import { createHash } from 'node:crypto'
import type { Lyrics } from '../types.ts'
import { find, told } from '../lyrics/find.js'
import { ownLyrics } from '../lyrics/own.ts'
import { translate } from '../lyrics/translate.js'
import { fail } from './errors.ts'
import { fold } from './names.js'
import { kept, saved } from './store.js'

export interface Song { id: string; title: string; artist: string; album: string; s: number }
const DAYS = { words: 180, lines: 30, plain: 14, instrumental: 30, none: 1 } // the better the lyrics, the later we look for better ones
const inTime = (l: { kind: string }) => l.kind === 'words' || l.kind === 'lines'

// What comes with the file is used, unless it has no times and somebody has the same words with them.
export async function lyricsFor(song: Song): Promise<Lyrics> {
  const own = await ownLyrics(song), mine = own && told(own) as Lyrics
  if (mine && inTime(mine)) return mine
  // Everything that decides what is found is in the key: who asks with a wrong upload or name gets that wrong for nobody else.
  const key = `lyrics|${JSON.stringify([song.id, ...[song.artist, song.title, song.album].map(fold), Math.round(song.s)])}`
  // Lyrics that were there once aren't given up because nobody has them now.
  const look = async () => { const l = await find(song, { known: own ? [own] : [] }) as Lyrics; return l.kind === 'none' ? kept(key) ?? l : l }
  const found: Lyrics | null = await saved(key, (l: Lyrics) => DAYS[l.kind], look).catch(() => null)
  if (mine && !(found && inTime(found))) return mine
  if (!found) throw fail(502, 'Lyrics can’t be reached right now')
  return found
}

/** The same lyrics with each line in the language `to` (`in`), and the way it sounds (`say`). */
export async function translated(lyrics: Lyrics, to: string, pronounce: boolean): Promise<Lyrics> {
  const texts = lyrics.lines.map((l) => l.text)
  if (!texts.some((t) => t)) return lyrics
  const lines: { in?: string; say?: string }[] = await saved(`lyrics in|${to}|${createHash('sha256').update(texts.join('\n')).digest('hex').slice(0, 24)}`, 180, () => translate(texts, to))
    .catch(() => { throw fail(502, 'The translation can’t be reached right now') })
  return { ...lyrics, lines: lyrics.lines.map((l, n) => ({ ...l, ...(to && lines[n].in && { in: lines[n].in }), ...(pronounce && lines[n].say && { say: lines[n].say }) })) }
}
