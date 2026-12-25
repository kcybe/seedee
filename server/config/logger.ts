import env from '#start/env'
import { defineConfig, destination, syncDestination } from '@adonisjs/core/logger'

const loggerConfig = defineConfig({
  /**
   * Default logger name used by ctx.logger and app logger calls.
   */
  default: 'app',

  loggers: {
    app: {
      /**
       * Toggle this logger on/off.
       */
      enabled: true,

      /**
       * Logger name shown in log records.
       */
      name: env.get('APP_NAME'),

      /**
       * Minimum level to output (trace, debug, info, warn, error, fatal).
       */
      level: env.get('LOG_LEVEL'),

      /**
       * Written straight to the output. A transport would do it from a thread of its own, which takes longer to
       * start than all the writing there is, and has to find its files beside it. Line by line, since what is kept
       * for later is tried again for ever at the end when the disk is full. A log that can’t be written is no
       * reason to stop, though a pipe that nobody reads holds the server up until somebody does; the app has it in a
       * file. `app.inProduction` isn’t known yet here (bin/server.ts).
       */
      destination: env.get('NODE_ENV') === 'production' ? destination({ dest: 1, sync: true, maxLength: 1 << 20 }).on('error', () => {}) : await syncDestination(),
    },
  },
})

export default loggerConfig

/**
 * Inferring types for the list of loggers you have configured
 * in your application.
 */
declare module '@adonisjs/core/types' {
  export interface LoggersList extends InferLoggers<typeof loggerConfig> {}
}
