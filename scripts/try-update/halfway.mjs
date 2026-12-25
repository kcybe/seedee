// What must not break Seedee as a new version goes in: being cut off in the middle, a full disk, a file changed since
// it was fetched, two starts at once. Each begins with the old version, which walk.mjs or mac.sh left an account in,
// and the new one lying ready. Looks at files, programs and the server only, so it is the same on every system.
//   node halfway.mjs <old package> <new package> <offers> <old> <new> [a folder with too little room] [one that can’t be written to]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { until, wait } from '../try-download/window.mjs';
import { at, comesUp, cutOff, data, folder, goingIn, leftovers, made, programs, put, ready, runs, shut, start, tidy } from './app.mjs';

const [before, after, offers, old, fresh, small, locked] = process.argv.slice(2), here = at.place, home = path.join(data, 'home');
const ok = (what) => console.log(`ok   ${what}`), must = (good, what) => { if (!good) throw new Error(`Not so: ${what}`); ok(what); };
const failed = () => { try { return JSON.parse(fs.readFileSync(path.join(folder, 'failed.json'), 'utf8')).why; } catch { return null; } };
/** The note is there for a moment only: the page takes it away once it has it, which may be after the server answers. */
async function why(job) { let said = null; const watch = setInterval(() => { said = failed() ?? said; }, 5); try { await job(); await until('the page to take the note', () => failed() === null); await wait(1500); } finally { clearInterval(watch); } return said; }
/** The account and the disc, asked of the server that runs. */
async function kept() {
  const post = await fetch('http://127.0.0.1:5190/api/sign-in', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'ada@example.com', password: 'a tone for testing' }) });
  const { token } = await post.json(), shelf = await (await fetch('http://127.0.0.1:5190/api/home', { headers: { authorization: `Bearer ${token}` } })).json();
  must(shelf.own.added.some((d) => d.title === 'Test tones'), 'the account and its disc are there');
}
/** The old version opens as ever, says once why, and the next start knows nothing of it. */
async function staysOld(was, words) {
  const said = await why(async () => { start(); await comesUp(old); });
  must(words.test(said ?? ''), `it says why: “${said}”`);
  must(made() === was, 'the old version is whole');
  must(await tidy(), `nothing is left over${leftovers().length ? ` (${leftovers()})` : ''}`);
  await shut();
  const twice = await why(async () => { start(); await comesUp(old); });
  must(twice === null && made() === was, 'and the start after that is like any other');
  await shut();
}
const TRIES = {
  async 'it goes in when Seedee is next opened, onto a collection from before the last change to its tables'() {
    const db = new DatabaseSync(path.join(home, 'seedee.sqlite'));
    db.exec('drop table scrobbles; drop table scrobblers'); db.prepare('delete from adonis_schema where name = ?').run('database/migrations/0015_scrobbling'); db.close();
    ready(offers); start(); await comesUp(fresh); await wait(1500);
    must(await tidy() && !failed(), 'it went in, and nothing is left over');
    await kept();
    must(fs.existsSync(path.join(home, 'seedee-before-0015_scrobbling.sqlite')), 'the collection was copied before it was changed');
    await shut();
    const now = made();
    ready(offers); start(); await comesUp(fresh); await wait(1500);
    must(await tidy() && made() === now && !failed(), 'what isn’t newer any more is thrown away without a word');
    await shut();
  },
  async 'the computer goes off as it goes in'() {
    const was = made();
    ready(offers); start();
    for (const end = Date.now() + 60_000; !goingIn() && Date.now() < end;) await wait(1); // it may take no more than a moment
    cutOff();
    must(goingIn() && made() === was, 'it was cut off halfway');
    await until('everything to be gone', () => { const p = programs(); return !p.app.length && !p.installer.length; });
    await staysOld(was, /stopped halfway/);
    start(); await comesUp(old); await kept(); await shut();
  },
  async 'what was fetched has changed since'() {
    const was = made();
    ready(offers, (bytes) => { bytes[bytes.length - 100] ^= 1; });
    await staysOld(was, /isn’t what Seedee signed/);
    ready(offers); fs.writeFileSync(path.join(folder, 'ready/about.json'), '{"version":"');
    await staysOld(was, /damaged/);
  },
  async 'somebody opens it three times at once'() {
    ready(offers); start(); await wait(60); start(); await wait(300); start();
    await comesUp(fresh); await wait(4000);
    must(await tidy() && runs() === fresh, `one server, of ${fresh}`);
    await shut();
  },
  // A real Mac may refuse this to an app that has no account at Apple behind it. The one of a try doesn’t, so it is told to.
  ...(process.platform === 'darwin' && { async 'macOS doesn’t allow it'() {
    const was = made();
    execFileSync('chmod', ['+a', 'everyone deny delete', at.place]);
    try { ready(offers); await staysOld(was, /macOS doesn’t let Seedee replace itself/); } finally { execFileSync('chmod', ['-N', at.place]); }
  } }),
  ...(small && { async 'there is no room for it'() {
    at.place = path.join(small, path.basename(here)); put(before);
    const was = made(); ready(offers);
    await staysOld(was, /disk full/);
    at.place = here;
  } }),
  ...(locked && { async 'it may not write to the folder it is in'() {
    at.place = path.join(locked, path.basename(here));
    const was = made(); ready(offers);
    await staysOld(was, /may not write/);
    at.place = here;
  } }),
};
try {
  for (const [name, job] of Object.entries(TRIES)) { console.log(`When ${name}:`); put(before); await job(); }
  put(after); start(); await comesUp(fresh); await kept(); await shut();
} catch (e) {
  console.error(`FAIL ${e.message}`); console.error(programs(), 'left over:', leftovers(), 'said:', failed());
  const log = path.join(home, 'server.log');
  if (fs.existsSync(log)) console.error(fs.readFileSync(log, 'utf8').split('\n').filter((l) => !l.includes('"level":30')).slice(-20).join('\n'));
  cutOff(); process.exit(1);
}
