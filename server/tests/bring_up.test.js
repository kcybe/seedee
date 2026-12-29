import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { stack } from './stack.js';

// The database of a home, opened while no server runs on it.
const at = (home, job) => { const db = new DatabaseSync(path.join(home, 'seedee.sqlite')); try { return job(db); } finally { db.close(); } };
const LAST = 'database/migrations/0017_put_back';
// As the version before the last change to the tables left it.
const makeOlder = (home) => at(home, (db) => { db.exec('drop table taken_off; alter table collection drop column heard_at; drop index plays_user_id_disc_at_heard_index; create index plays_user_id_disc_heard_index on plays (user_id, disc, heard)'); db.prepare('delete from adonis_schema where name = ?').run(LAST); });
const copiesIn = async (home) => (await fs.readdir(home)).filter((f) => f.startsWith('seedee-before')).sort();
const names = (home) => at(home, (db) => db.prepare('select name from users').all().map((u) => u.name));

// A home somebody has used, on which `change` was done after its server stopped. Its folder stays until the end of the test.
async function used(t, change) {
  const s = await stack();
  t.after(() => fs.rm(s.home, { recursive: true, force: true, maxRetries: 10 }));
  const ada = await s.member('Ada');
  s.process.kill(); await s.gone; s.yt.close();
  await change(s.home);
  return { home: s.home, ada };
}
const again = (home) => stack({ SEEDEE_HOME: home });
const refused = (home, what) => assert.rejects(() => again(home), (e) => { assert.match(e.message, what); assert.doesNotMatch(e.message, /\n\s+at /, 'and no trace of the code'); return true; });

test('a database is copied before a newer version changes it, and only then', async (t) => {
  const { home, ada } = await used(t, makeOlder);
  const s = await again(home);
  assert.equal((await s.call.as(ada)('/api/home')).data.user.name, 'Ada');
  assert.deepEqual(await copiesIn(home), ['seedee-before-0017_put_back.sqlite']);
  const copy = new DatabaseSync(path.join(home, 'seedee-before-0017_put_back.sqlite'), { readOnly: true });
  assert.equal(copy.prepare('select name from users').get().name, 'Ada', 'with what was in it');
  assert.equal(copy.prepare("select count(*) n from sqlite_master where name = 'taken_off'").get().n, 0, 'as it was before');
  copy.close();
  if (process.platform !== 'win32') assert.equal((await fs.stat(path.join(home, 'seedee-before-0017_put_back.sqlite'))).mode & 0o777, 0o600);
  await s.close();
  const was = (await fs.stat(path.join(home, 'seedee-before-0017_put_back.sqlite'))).mtimeMs, next = await again(home);
  await next.close();
  assert.equal((await fs.stat(path.join(home, 'seedee-before-0017_put_back.sqlite'))).mtimeMs, was, 'the next start has nothing to change');
});

test('an empty home gets no copy', async () => { const s = await stack(); assert.deepEqual(await copiesIn(s.home), []); await s.close(); });

test('old copies don’t pile up', async (t) => {
  const { home } = await used(t, async (home) => {
    makeOlder(home);
    for (const [i, n] of ['0002_a', '0011_b', '0012_c'].entries()) { const f = path.join(home, `seedee-before-${n}.sqlite`); await fs.writeFile(f, ''); await fs.utimes(f, i + 1, i + 1); }
    await fs.writeFile(path.join(home, 'seedee-before.txt'), 'somebody’s own');
  });
  await (await again(home)).close();
  assert.deepEqual(await copiesIn(home), ['seedee-before-0012_c.sqlite', 'seedee-before-0017_put_back.sqlite', 'seedee-before.txt']);
});

test('a change that fails leaves the database as it was', async (t) => {
  const { home, ada } = await used(t, (home) => { makeOlder(home); at(home, (db) => db.exec('create index plays_user_id_disc_at_heard_index on plays (at)')); }); // in the way of the new one
  await refused(home, /could not bring your collection up to date, so it was left as it was/);
  assert.deepEqual(names(home), ['Ada']);
  assert.equal(at(home, (db) => db.prepare("select count(*) n from sqlite_master where name = 'taken_off'").get().n), 0);
  assert.deepEqual(await copiesIn(home), [], 'the copy is the database again');
  await refused(home, /left as it was/);
  at(home, (db) => db.exec('drop index plays_user_id_disc_at_heard_index'));
  const s = await again(home);
  assert.equal((await s.call.as(ada)('/api/home')).data.user.name, 'Ada');
  await s.close();
});

test('nothing is changed without a copy', { skip: process.platform === 'win32' && 'Windows has no folders of this kind' }, async (t) => {
  const { home } = await used(t, async (home) => { makeOlder(home); await fs.mkdir(path.join(home, 'seedee-before-0017_put_back.sqlite.part', 'x'), { recursive: true }); });
  await refused(home, /could not make a copy of it first .*Nothing was changed/);
  assert.equal(at(home, (db) => db.prepare('select count(*) n from adonis_schema where name = ?').get(LAST).n), 0);
});

test('a database from a newer version is left alone', async (t) => {
  const { home } = await used(t, async (home) => {
    at(home, (db) => db.exec("insert into adonis_schema (name, batch) values ('database/migrations/0099_tomorrow', 9)"));
    await fs.writeFile(path.join(home, 'seedee-before-0099_tomorrow.sqlite'), '');
  });
  const was = await fs.readFile(path.join(home, 'seedee.sqlite'));
  await refused(home, /A newer version of Seedee has changed this collection.*seedee-before-0099_tomorrow\.sqlite/);
  assert.ok(was.equals(await fs.readFile(path.join(home, 'seedee.sqlite'))));
});
