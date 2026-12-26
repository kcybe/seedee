import { defineConfig } from '@adonisjs/core/bodyparser'

export default defineConfig({
  allowedMethods: ['POST', 'PUT', 'PATCH', 'DELETE'],
  form: { types: [] },
  json: { convertEmptyStringsToNull: false, limit: '64kb', types: ['application/json'] },
  multipart: { autoProcess: false, processManually: [], types: ['multipart/form-data'] },
})
