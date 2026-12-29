import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import { aiArtists } from '#services/ai'
import { burnedFor } from '#services/burned'
import { isWritten } from '#services/cd'
import { catalogue } from '#services/catalogue'
import { fail } from '#services/errors'
import { BURN_ID, LOVED_ID, MIX_ID, VIDEO_ID } from '#services/ids'
import { lovedOf } from '#services/loved'
import { mixOf } from '#services/mixes'
import { namesOf, ownDiscs, ownFound, recordOf, refresh, sameRecord, takeIn } from '#services/music'
import { cased, tile } from '#services/pictures'
import { discsOf, loveDisc, putBack, putOnShelf, takeOffShelf } from '#services/shelf'
import { alsoStarter, isStarter, starter, starterHas } from '#services/starter'
import type { Album } from '../types.ts'

const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const needed = (v: unknown, max: number) => line(v, max) || (() => { throw fail(400, 'Something is missing from that request') })()
const hint = (q: Record<string, unknown>) => ({ title: line(q.title, 300), artist: line(q.artist, 160) })
const love = vine.create({ favourite: vine.boolean({ strict: true }) }), since = vine.create({ gone: vine.number({ strict: true }) })

export default class StoreController {
  async front({ auth }: HttpContext) {
    const shelf = auth.user ? await discsOf(auth.user.id) : starter
    if (auth.user) await refresh(3000).catch(() => {})
    const have = new Set(shelf.filter((a) => !isWritten(a)).flatMap(namesOf)), own = auth.user ? ownDiscs().filter((d) => !namesOf(d).some((n) => have.has(n))).map(tile) : []
    const front = await catalogue.front(shelf, auth.user?.preferences.skipAi ? aiArtists() : undefined).catch((e) => { if (!own.length) throw e; return { yours: false, fresh: [], discs: [], artists: [] } }) // the folder is there without YouTube too
    return { ...front, own }
  }
  async search({ request, auth }: HttpContext) {
    const q = needed(request.input('q'), 80), own = auth.user ? ownFound(q).map(tile) : []
    const found = await catalogue.search(q).catch((e) => { if (!own.length) throw e; return { artists: [], discs: [] } })
    return { ...found, discs: [...own, ...found.discs.filter((d) => d.pick || !own.some((o) => sameRecord(o, d)))] }
  }
  artist = ({ request }: HttpContext) => { const { id, name } = request.qs(); return catalogue.artist(id ? { id: needed(id, 40) } : { name: needed(name, 160) }) }
  album = async ({ request, params, auth }: HttpContext) => {
    if (BURN_ID.test(params.id) && auth.user) return cased(await burnedFor(auth.user.id, params.id))
    if (LOVED_ID.test(params.id) && auth.user) return cased(await lovedOf(auth.user.id, params.id))
    return MIX_ID.test(params.id) && auth.user ? cased(await mixOf(auth.user, params.id)) : catalogue.album(needed(params.id, 60), hint(request.qs()))
  }

  // What comes back is the disc as it is on the shelf; the app has the starter disc already.
  async add({ request, auth }: HttpContext): Promise<{ at: number; album: Album | null }> {
    const id = needed(request.input('id'), 60), user = auth.getUserOrFail()
    if (isStarter(id)) return { at: await putOnShelf(user.id, id), album: null }
    const { radio, ...album } = MIX_ID.test(id) ? await mixOf(user, id) : await catalogue.record(id, hint(request.all())) // a radio that is kept is a disc like any other, and ends
    if (!album.tracks.length) throw fail(422, 'This one has no tracks to play')
    const at = await putOnShelf(user.id, id, album)
    return { at, album: { ...cased(album), at } }
  }
  async remove({ params, auth }: HttpContext) {
    return { ok: true, gone: await takeOffShelf(auth.getUserOrFail().id, needed(params.id, 60)) }
  }
  // `gone` is what remove() gave.
  async back({ request, params, auth }: HttpContext) {
    const { gone } = await request.validateUsing(since)
    return putBack(auth.getUserOrFail().id, needed(params.id, 60), gone)
  }

  // The heart of a disc on the shelf.
  async love({ request, params, auth }: HttpContext) {
    const { favourite } = await request.validateUsing(love)
    if (!(await loveDisc(auth.getUserOrFail().id, needed(params.id, 60), favourite))) throw fail(404, 'That disc isn’t on your shelf any more')
    return { ok: true }
  }

  // A file for the music folder, as the body of the request. What comes back is the record it belongs to.
  async upload({ request, auth }: HttpContext) {
    if (!auth.getUserOrFail().owner) throw fail(403, 'Only the owner of this server can add music files')
    return tile(recordOf(await takeIn(request.request, needed(request.input('name'), 1000))))
  }

  // Other uploads of a song, for when its own won't play.
  async match({ request, auth }: HttpContext) {
    const q = request.qs(), artist = needed(q.artist, 160), title = needed(q.title, 300), open = starterHas(artist, title)
    if (!open && !(await auth.check())) throw fail(401, 'Sign in first')
    const not = line(q.not, 400).split(',').filter((v) => VIDEO_ID.test(v)).slice(0, 16)
    const ids = await catalogue.match({ artist, title, s: Number(q.s) || 0, explicit: q.x === '1' }, not)
    if (open) alsoStarter(ids)
    return { ids }
  }
}
