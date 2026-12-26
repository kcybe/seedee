import { defineConfig } from '@adonisjs/core/http'

// A comma in an address is a comma. AdonisJS would make a list of whatever has one, and something else again of a list of more than 20.
export const http = defineConfig({ generateRequestId: false, allowMethodSpoofing: false, useAsyncLocalStorage: false, qs: { parse: { comma: false } } })
