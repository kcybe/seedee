// ListenBrainz and Last.fm, as their documentation describes them. Each takes a batch of what was played and
// answers in its own way. Here that becomes one of a few things the sender knows what to do with.
// https://listenbrainz.readthedocs.io/en/latest/users/api/ · https://www.last.fm/api/scrobbling
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import app from '@adonisjs/core/services/app'
import env from '#start/env'
import { ask } from '../scans/fetch.js'
import { fail } from './errors.ts'

export type Service = 'listenbrainz' | 'lastfm'
export interface Scrobble { at: number; title: string; artist: string; album: string | null; ms: number }
// `bad`: there is something in it they will never take. `later`: not now, and `pause` says for how long nobody should try.
export type Answer = { is: 'sent' } | { is: 'bad' } | { is: 'refused' } | { is: 'later'; pause?: number; why: string }

const LISTENBRAINZ = 'https://api.listenbrainz.org/1', LASTFM = 'https://ws.audioscrobbler.com/2.0/'
// ListenBrainz asks to be told who is calling, and where to find them.
const VERSION = (JSON.parse(fs.readFileSync(app.makePath('package.json'), 'utf8')) as { version: string }).version
const AGENT = `Seedee/${VERSION} ( https://github.com/kcybe/seedee )`

// One request after the other to each, a second apart: ListenBrainz allows no more, and Last.fm asks for less than several.
const lane = () => {
  let free: Promise<unknown> = Promise.resolve()
  return <T>(job: () => Promise<T>): Promise<T> => {
    const turn = free.then(job)
    free = turn.catch(() => {}).then(() => new Promise((ok) => setTimeout(ok, 1000).unref()))
    return turn
  }
}
const lanes = { listenbrainz: lane(), lastfm: lane() }
const call = (service: Service, url: string, init: Omit<RequestInit, 'headers'> & { headers?: Record<string, string> } = {}) => lanes[service](async () => {
  const r = await ask(url, { ...init, headers: { 'user-agent': AGENT, ...init.headers }, signal: AbortSignal.timeout(15_000) })
  let data = null
  try { data = JSON.parse(r.text) } catch { /* a page from whatever stands in front of them */ }
  return { ...r, data }
})
const silent = (name: string) => fail(502, `${name} didn’t answer. Try again in a moment.`)

// ---------- ListenBrainz ----------
const token = (secret: string) => ({ authorization: `Token ${secret}` })

export const listenbrainz = {
  /** Whose token this is. */
  async who(secret: string): Promise<string> {
    const r = await call('listenbrainz', `${LISTENBRAINZ}/validate-token`, { headers: token(secret) }).catch(() => null)
    if (r?.data?.valid === true && typeof r.data.user_name === 'string') return r.data.user_name
    if (r?.data?.valid === false || r?.status === 401) throw fail(400, 'ListenBrainz doesn’t know that token')
    throw silent('ListenBrainz')
  },
  async submit(secret: string, plays: Scrobble[]): Promise<Answer> {
    const payload = plays.map((p) => ({
      listened_at: Math.floor(p.at / 1000),
      track_metadata: { artist_name: p.artist, track_name: p.title, ...(p.album && { release_name: p.album }), additional_info: { duration_ms: p.ms, media_player: 'Seedee', submission_client: 'Seedee', submission_client_version: VERSION } },
    }))
    const r = await call('listenbrainz', `${LISTENBRAINZ}/submit-listens`, { method: 'POST', headers: { ...token(secret), 'content-type': 'application/json' }, body: JSON.stringify({ listen_type: plays.length > 1 ? 'import' : 'single', payload }) })
    // It says when to come again, in seconds: in one header when we have to, in two when there is nothing left.
    const wait = Number(r.headers.get('x-ratelimit-reset-in') ?? r.headers.get('retry-after')) * 1000 || 0
    if (r.status === 200 && r.data?.status === 'ok') return { is: 'sent' }
    if (r.status === 401) return { is: 'refused' }
    if (r.status === 400 || r.status === 413) return { is: 'bad' }
    return { is: 'later', why: `${r.status}`, ...(r.status === 429 && { pause: wait || 60_000 }) }
  },
}

// ---------- Last.fm ----------
// It is there once whoever runs the server has a key of their own: https://www.last.fm/api/account/create
const keys = () => {
  const key = env.get('SEEDEE_LASTFM_KEY'), secret = env.get('SEEDEE_LASTFM_SECRET')?.release()
  return key && secret ? { key, secret } : null
}
// Every parameter by name, then name and value one after the other, the secret at the end, and the MD5 of that.
// `format` is not part of it. Array names sort as ASCII, so artist[10] comes before artist[1], as they want it.
const signed = (params: Record<string, string>, secret: string) =>
  new URLSearchParams({ ...params, api_sig: createHash('md5').update(Object.keys(params).sort().map((k) => k + params[k]).join('') + secret, 'utf8').digest('hex'), format: 'json' })

async function lastfmCall(method: string, params: Record<string, string>, how: 'GET' | 'POST') {
  const { key, secret } = keys()!, body = signed({ ...params, method, api_key: key }, secret)
  return how === 'GET' ? call('lastfm', `${LASTFM}?${body}`) : call('lastfm', LASTFM, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: body.toString() })
}
async function auth(method: string, params: Record<string, string> = {}) {
  const r = await lastfmCall(method, params, 'GET').catch(() => null), error = r?.data?.error
  if (r?.data && !error) return r.data
  if (error === 14) throw fail(409, 'Allow Seedee at Last.fm first, then press this again')
  if (error === 4 || error === 15) throw fail(410, 'That took too long. Connect again.')
  if (error === 10 || error === 13 || error === 26) throw fail(502, 'Last.fm doesn’t take this server’s key. Tell whoever runs it.')
  throw silent('Last.fm')
}

export const lastfm = {
  on: () => !!keys(),
  /** The first step of connecting: a token, and the page where somebody says yes to it. */
  async start() {
    const { token: request } = await auth('auth.getToken')
    if (typeof request !== 'string') throw silent('Last.fm')
    return { token: request, url: `https://www.last.fm/api/auth/?${new URLSearchParams({ api_key: keys()!.key, token: request })}` }
  },
  /** The last step, once they have: their name, and a session key that lasts until they take it back. */
  async session(request: string): Promise<{ name: string; secret: string }> {
    const { session } = await auth('auth.getSession', { token: request })
    if (typeof session?.name !== 'string' || typeof session.key !== 'string') throw silent('Last.fm')
    return { name: session.name, secret: session.key }
  },
  async submit(secret: string, plays: Scrobble[]): Promise<Answer> {
    if (!keys()) return { is: 'later', why: 'this server has no key' }
    const params: Record<string, string> = { sk: secret }
    plays.forEach((p, i) => Object.assign(params, {
      [`artist[${i}]`]: p.artist, [`track[${i}]`]: p.title, [`timestamp[${i}]`]: String(Math.floor(p.at / 1000)), [`duration[${i}]`]: String(Math.round(p.ms / 1000)),
      ...(p.album && { [`album[${i}]`]: p.album }),
    }))
    const r = await lastfmCall('track.scrobble', params, 'POST'), error = r.data?.error
    if (r.data?.scrobbles) return { is: 'sent' } // one they leave out for its names or its age is left out for good
    if (error === 9) return { is: 'refused' }
    if (error === 6 || error === 7) return { is: 'bad' }
    // The rest is about them or about the server's key, and the plays can wait until that is put right.
    return { is: 'later', why: `${error ?? r.status}`, ...(error === 29 && { pause: 5 * 60_000 }) }
  },
}
