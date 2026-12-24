// Lyrics that came with a song in the music folder: an .lrc file next to it, or what its tags say.
import { isUtf8 } from 'node:buffer'
import fs from 'node:fs/promises'
import { parseFile } from 'music-metadata'
import { fileFor } from '#services/music'
import { read } from './find.js'
import { lrc } from './formats.js'

// How a text file is written: its first two bytes can say it, and what isn't UTF-8 is most likely from an older Windows.
const coding = (b: Buffer) => (b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : isUtf8(b) ? 'utf-8' : 'windows-1252')

export async function ownLyrics(song: { id: string; title: string; artist: string; s: number }) {
  const file = await fileFor(song.id)
  if (!file) return null
  const beside = await fs.readFile(file.path.replace(/\.[^.]+$/, '.lrc')).then((b) => new TextDecoder(coding(b)).decode(b), () => ''), as = (lines: object[]) => read(song, { source: 'the music folder', exact: true, lines })
  if (beside) return as(lrc(beside))
  const { common, native } = await parseFile(file.path, { skipCovers: true }).catch(() => ({ common: null, native: {} }))
  // as they are written in the tag, because that has the times of the words too
  const text = Object.values(native).flat().filter((t) => /lyrics|USLT|^ULT$|©lyr/i.test(t.id)).map((t) => (t.value as { text?: string })?.text ?? t.value).find((t) => typeof t === 'string' && t.trim())
  if (text) return as(lrc(text as string))
  const inTime = common?.lyrics?.find((l) => l.syncText.length > 1)?.syncText
  return inTime ? as(inTime.map((l) => ({ text: l.text, ...(l.timestamp !== undefined && { start: l.timestamp / 1000 }) }))) : null
}
