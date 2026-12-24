// Which song is playing in the room. The app only records; here the sound becomes a fingerprint
// (audio/fingerprint.js) and Shazam's public service is asked whose it is. The recording itself never
// leaves this server and isn't kept.
import { randomUUID } from 'node:crypto'
import { RATE, signatureOf } from '../audio/fingerprint.js'
import { ask } from '../scans/fetch.js'
import { fail } from './errors.ts'

export const LONGEST = 15 * RATE * 2 // bytes: 16-bit samples on one channel

/** Its names as Shazam has them, or null when it doesn't know the song. */
export async function recognize(sound: Int16Array): Promise<{ title: string; artist: string } | null> {
  const signature = signatureOf(sound), now = Date.now(), q = 'sync=true&webv3=true&sampling=true&connected=&shazamapiversion=v3&sharehub=true&video=v3'
  if (!signature.peaks) return null // silence
  // It wants to know where and when, so it gets the same made-up place from everybody.
  const r = await ask(`https://amp.shazam.com/discovery/v5/en/US/android/-/tag/${randomUUID().toUpperCase()}/${randomUUID()}?${q}`, {
    method: 'POST', signal: AbortSignal.timeout(10_000), headers: { 'content-type': 'application/json', 'content-language': 'en_US', 'user-agent': 'Dalvik/2.1.0 (Linux; U; Android 13)' },
    body: JSON.stringify({ geolocation: { altitude: 300, latitude: 45, longitude: 2 }, signature: { samplems: signature.ms, timestamp: now, uri: signature.uri }, timestamp: now, timezone: 'Europe/Paris' }),
  }).catch(() => null)
  if (!r?.ok) throw r?.status === 429 ? fail(503, 'A lot of songs were looked up just now. Try again in a minute.') : fail(502, 'The service that recognises songs can’t be reached')
  const { matches, track } = JSON.parse(r.text) as { matches?: unknown[]; track?: { title?: string; subtitle?: string } }
  return matches?.length && track?.title && track.subtitle ? { title: track.title, artist: track.subtitle } : null
}
