// Bringing the database up to date. A copy is put beside it first, because a newer version can change it for good, and
// a database that a newer version has already changed is left alone: writing to tables one doesn't know spoils them.
import fs from 'node:fs'
import path from 'node:path'
// @ts-expect-error it comes without types
import Database from 'better-sqlite3'

/** Something the person can do something about, said in one line and without a trace of the code behind it. */
export class Refusal extends Error { name = 'Refusal' }

const COPY = /^seedee-before-.+\.sqlite$/, KEPT = 2
const number = (name: string) => parseInt(name, 10) || 0
const why = (e: unknown) => (e as Error).message.split('\n')[0]

const copies = (home: string) => fs.readdirSync(home).filter((f) => COPY.test(f)).map((f) => path.join(home, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)

/** `known`: the names of the changes this version has, oldest first, as they are numbered. `change` makes the ones that are missing and throws if it can't. */
export async function bringUp(file: string, known: string[], change: () => Promise<void>, close: () => Promise<void>) {
  const home = path.dirname(file), done = made(file).map((name) => path.basename(name))
  const newest = Math.max(...known.map(number)), missing = known.find((name) => !done.includes(name))
  if (done.some((name) => number(name) > newest)) {
    const [copy] = copies(home)
    throw new Refusal(`A newer version of Seedee has changed this collection, so this one leaves it alone. Install the newer version again.${copy ? ` The collection as it was before is in ${copy}` : ''}`)
  }
  if (!missing) return
  if (!done.length) return change()

  const copy = path.join(home, `seedee-before-${missing}.sqlite`)
  try { save(file, copy) }
  catch (e) { throw new Refusal(`This version of Seedee has to change your collection, and could not make a copy of it first (${why(e)}). Nothing was changed. Make sure there is room on the disk, and start Seedee again.`) }
  for (const old of copies(home).filter((f) => f !== copy).slice(KEPT - 1)) fs.rmSync(old, { force: true })
  try { await change() }
  catch (e) {
    try {
      await close()
      for (const rest of ['-wal', '-shm']) fs.rmSync(file + rest, { force: true }) // they belong to what is replaced now
      fs.renameSync(copy, file)
    } catch (worse) { throw new Refusal(`This version of Seedee could not bring your collection up to date (${why(e)}), nor put it back (${why(worse)}). As it was before, it is in ${copy}`) }
    throw new Refusal(`This version of Seedee could not bring your collection up to date, so it was left as it was. Install the version you had before. (${why(e)})`)
  }
}

// What was already done to the database; nothing if there is none.
function made(file: string): string[] {
  if (!fs.existsSync(file)) return []
  const db = new Database(file, { readonly: true })
  try {
    if (!db.prepare("select 1 from sqlite_master where name = 'adonis_schema'").get()) return []
    return db.prepare('select name from adonis_schema').pluck().all() as string[]
  } finally { db.close() }
}

// One whole file, whatever still lies in the log beside the database. It has its name only once it is complete.
function save(file: string, copy: string) {
  const part = `${copy}.part`
  fs.rmSync(part, { force: true })
  const db = new Database(file, { readonly: true })
  try { db.prepare('vacuum into ?').run(part) }
  catch (e) { fs.rmSync(part, { force: true }); throw e }
  finally { db.close() }
  fs.chmodSync(part, 0o600)
  const f = fs.openSync(part, 'r+')
  try { fs.fsyncSync(f) } finally { fs.closeSync(f) }
  fs.renameSync(part, copy)
}
