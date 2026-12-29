// Answers that take long to find are kept in memory for a few minutes, and for as long as nothing they were made from has
// changed. Nobody has to say that something did: the database counts what is written to it, and that count is the mark.
import db from '@adonisjs/lucid/services/db'

/** Is another one after anything was written to the database, by this server or by any other program. Ask for it before you read
 * what you want to keep: what is written meanwhile then makes it another, and the answer is found again. */
export const databaseNow = async () => ((await db.rawQuery(`select total_changes() || ' ' || data_version as mark from pragma_data_version`)) as { mark: string }[])[0].mark

const STAY = 5 * 60_000
/** Keeps the `most` answers asked for last, until nobody has asked for five minutes. One made from what `mark` stands for is only given for that mark. */
export function keeping<T>(most: number) {
  const had = new Map<string, { mark: string; answer: Promise<T> }>()
  let clearing: ReturnType<typeof setTimeout> | undefined
  const ask = (key: string, mark: string, make: () => Promise<T>): Promise<T> => {
    const was = had.get(key), now = was?.mark === mark ? was : { mark, answer: make() }
    had.delete(key); had.set(key, now)
    if (had.size > most) had.delete(had.keys().next().value!)
    clearTimeout(clearing); clearing = setTimeout(() => had.clear(), STAY).unref()
    return now.answer.catch((e) => { if (had.get(key) === now) had.delete(key); throw e })
  }
  return Object.assign(ask, {
    has: (key: string) => had.has(key),
    /** Whether the one that is kept is still right. If not it goes, so that nobody has to look again. */
    still: (key: string, mark: string) => had.get(key)?.mark === mark || (had.delete(key), false),
  })
}
