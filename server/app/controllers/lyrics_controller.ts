import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import { fail } from '#services/errors'
import { lyricsFor, translated } from '#services/lyrics'
import { starterSong } from '#services/starter'

const LANGUAGES = 'en es fr de it pt nl sv da no fi pl cs ro hu el uk ru tr he ar fa hi bn id vi th ko ja zh-CN zh-TW'.split(' ') // those the app offers: each is a request to Google
const text = (max: number) => vine.string().trim().maxLength(max)
const wanted = vine.create({
  id: text(40).optional(), title: text(300).minLength(1), artist: text(160).minLength(1), album: text(300).optional(), s: vine.number().min(0).max(36_000).optional(),
  to: vine.enum(LANGUAGES).optional(), say: vine.boolean().optional(),
})

export default class LyricsController {
  // The lyrics of a song: `id` is its upload or file, `s` its length. With `to`, a language, each line has its
  // translation, and with `say` how it sounds in Latin letters. A guest reads those of the starter disc, and
  // what a song is called there is said by the disc itself.
  async show({ request, auth }: HttpContext) {
    const { id = '', title, artist, album = '', s = 0, to = '', say = false } = await wanted.validate(request.qs())
    const song = (await auth.check()) ? { id, title, artist, album, s } : starterSong(id)
    if (!song) throw fail(401, 'Sign in first')
    const lyrics = await lyricsFor(song)
    return to || say ? translated(lyrics, to, say) : lyrics
  }
}
