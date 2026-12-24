// Artists known to be made by AI, by their channel on YouTube. The list is kept by Soul Over AI
// (https://souloverai.com), CC BY 4.0. The newest one is fetched every two weeks once somebody asks to
// leave these artists out. Nobody waits for it: until it is there, the last one or that in resources/ is used.
import fs from 'node:fs'
import app from '@adonisjs/core/services/app'
import { ask } from '../scans/fetch.js'
import { ARTIST_ID } from './ids.js'
import { kept, saved } from './store.js'

const FROM = 'https://raw.githubusercontent.com/xoundbyte/soul-over-ai/main/dist/artists.json', KEY = 'ai-artists:v1', HOUR = 36e5
type Entry = { youtube: string | null; removed?: boolean }

const ours = () => (JSON.parse(fs.readFileSync(app.makePath('resources/ai_artists.json'), 'utf8')) as { artists: string[] }).artists
const theirs = () => saved(KEY, 14, async () => {
  const r = await ask(FROM, { signal: AbortSignal.timeout(15_000) })
  if (!r.ok) throw new Error(`${r.status} from Soul Over AI`)
  const ids = (JSON.parse(r.text) as Entry[]).filter((a) => !a.removed && ARTIST_ID.test(a.youtube ?? '')).map((a) => a.youtube!)
  if (ids.length < 100) throw new Error('That is not the whole list')
  return ids
}) as Promise<string[]>

let looked = 0, list: Set<string>
/** Their ids. Looked at again every hour, so that a server that runs for months gets the new ones. */
export function aiArtists() {
  if (Date.now() - looked > HOUR) {
    looked = Date.now()
    list = new Set<string>(kept(KEY) ?? ours())
    void theirs().then((ids) => { list = new Set(ids) }, () => {})
  }
  return list
}
