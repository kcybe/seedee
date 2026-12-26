import env from '#start/env'
import { defineConfig } from '@adonisjs/cors'

// The app's own window, which has another address on every system, and pages on this machine while developing.
const APP = /^(tauri:\/\/localhost|https?:\/\/tauri\.localhost)$/
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
const listed = (env.get('SEEDEE_ORIGINS') ?? '').split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean)
export const mayAsk = (origin: string, host?: string) =>
  APP.test(origin) || listed.includes(origin) || (env.get('NODE_ENV') !== 'production' && LOCAL.test(origin)) || (!!host && URL.canParse(origin) && new URL(origin).host === host)

export default defineConfig({
  enabled: true,
  origin: (origin, ctx) => mayAsk(origin, ctx.request.header('host')),
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
  headers: true,
  exposeHeaders: ['content-range', 'accept-ranges', 'retry-after'],
  credentials: false, // who is asking is in a header, not in a cookie
  maxAge: 600,
})
