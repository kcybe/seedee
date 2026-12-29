import fs from 'node:fs'
import os from 'node:os'
import app from '@adonisjs/core/services/app'
import { isFresh, letsOthersIn } from '#services/owner'
import type { ServerInfo } from '../types.ts'

const VERSION = String(app.info.get('version') ?? '') || (JSON.parse(fs.readFileSync(app.makePath('package.json'), 'utf8')) as { version: string }).version

export async function about(): Promise<ServerInfo> {
  const fresh = await isFresh()
  return { seedee: VERSION, name: os.hostname(), fresh, signups: fresh || (await letsOthersIn()) }
}

export default class ServerController {
  // What an app asks to see whether there is a Seedee server at an address. It is the first thing asked of one that starts, and the
  // app waits for it, so nothing is imported here that has to do with songs.
  about = () => about()
}
