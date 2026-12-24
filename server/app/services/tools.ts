// yt-dlp is the last of the four ways to find a song (audio/stream.js). It isn't part of the server
// because it needs a new version every few weeks; this fetches it, and again when it is a month old.
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import env from '#start/env'

const FILES: Record<string, string> = { 'linux-x64': 'yt-dlp_linux', 'linux-arm64': 'yt-dlp_linux_aarch64', 'darwin-x64': 'yt-dlp_macos', 'darwin-arm64': 'yt-dlp_macos', 'win32-x64': 'yt-dlp.exe', 'win32-arm64': 'yt-dlp.exe' }
const FROM = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download'

export async function fetchTools() {
  const name = FILES[`${process.platform}-${process.arch}`]
  if (!name || process.env.YTDLP_PATH) return
  const file = path.join(env.get('SEEDEE_HOME'), 'Tools', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp')
  if (await fs.stat(file).then((s) => Date.now() - s.mtimeMs < 30 * 864e5, () => false)) return
  const [sums, body] = await Promise.all([`${FROM}/SHA2-256SUMS`, `${FROM}/${name}`].map(async (u) => {
    const r = await fetch(u, { signal: AbortSignal.timeout(180_000) })
    if (!r.ok) throw new Error(`${r.status} for ${u}`)
    return Buffer.from(await r.arrayBuffer())
  }))
  const want = sums.toString().split('\n').find((l) => l.trim().endsWith(` ${name}`))?.split(/\s+/)[0]
  if (!want || createHash('sha256').update(body).digest('hex') !== want) throw new Error(`${name} is not what its checksum says`)
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(`${file}.new`, body, { mode: 0o755 }); await fs.rename(`${file}.new`, file)
}
