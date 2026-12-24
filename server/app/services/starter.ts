// The disc a new shelf begins with. Anybody may play it, also before they have an account.
import fs from 'node:fs'
import app from '@adonisjs/core/services/app'
import type { Album } from '../types.ts'
import { fold } from './names.js'

export const starter = JSON.parse(fs.readFileSync(app.makePath('resources/starter.json'), 'utf8')) as Album[]
export const isStarter = (id: string) => starter.some((a) => a.slug === id)
const songs = new Set(starter.flatMap((a) => a.tracks.flatMap((t) => t.yt)))
/** Uploads that turned up for a starter song when its own didn't play. */
export const alsoStarter = (ids: string[]) => ids.forEach((id) => songs.add(id))
export const isStarterSong = (id: string) => songs.has(id)
/** What the disc says about the song an upload is of. */
export const starterSong = (id: string) => starter.flatMap((a) => a.tracks.filter((t) => t.yt.includes(id)).map((t) => ({ id: t.yt[0], title: t.title, artist: a.artist, album: a.title, s: Math.round(t.ms / 1000) })))[0]
export const starterHas = (artist: string, title: string) => starter.some((a) => fold(a.artist) === fold(artist) && a.tracks.some((t) => fold(t.title) === fold(title)))
export const isStarterRecord = (artist: string, title: string) => starter.some((a) => fold(a.artist) === fold(artist) && fold(a.title) === fold(title))
