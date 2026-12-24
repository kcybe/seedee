// Looks into the files of an installed app, and into the server packed in it, before anyone else does:
// the right version, the licences that have to travel, nothing of the computer that built it, nothing left from tests.
//   node inside.mjs <folder the app was installed to or unpacked in> <what the app’s binary is called there>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [app, binary] = process.argv.slice(2), root = path.resolve(import.meta.dirname, '../..');
const version = JSON.parse(fs.readFileSync(path.join(root, 'app/package.json'))).version;
let bad = 0;
const is = (what, good, found = '') => { console.log(`${good ? 'ok  ' : 'FAIL'} ${what}${good || !found ? '' : `: ${found}`}`); bad ||= !good; };
const under = (dir) => fs.readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));

const packed = under(app).find((f) => path.basename(f) === 'server.tar.gz');
if (!packed) { console.error(`FAIL there is no server in ${app}`); process.exit(1); }
const at = fs.mkdtempSync(path.join(os.tmpdir(), 'seedee-inside-'));
fs.copyFileSync(packed, path.join(at, 'server.tar.gz')); // by a relative name: a tar on Windows takes “C:” for a computer
execFileSync('tar', ['-xzf', 'server.tar.gz'], { cwd: at });
fs.rmSync(path.join(at, 'server.tar.gz'));

const server = under(at), rel = (f) => path.relative(at, f).replaceAll('\\', '/');
is(`the server says ${version}`, JSON.parse(fs.readFileSync(path.join(at, 'package.json'))).version === version);
is('Node’s licence is with it', server.some((f) => rel(f) === 'NODE-LICENSE' && fs.statSync(f).size > 10_000));
const libvips = server.map(rel).filter((f) => /@img\/sharp-libvips-[^/]+\/package\.json$/.test(f)).map(path.posix.dirname);
is('what libvips is made of is written beside it', libvips.every((d) => fs.existsSync(path.join(at, d, 'README.md'))), libvips.join(', '));
is('packages keep their licences', server.filter((f) => /node_modules\/.*\/licen[cs]e[^/]*$/i.test(rel(f))).length > 100);
// an AppImage carries libraries of the system it was built on: each has to be named, with where its source is
const carried = under(app).filter((f) => /\.so(\.\d+)*$/.test(f)).map((f) => path.basename(f));
if (carried.length) {
  const file = under(app).find((f) => path.basename(f) === 'system-libraries.txt'), named = file ? fs.readFileSync(file, 'utf8') : '';
  const unnamed = carried.filter((n) => !named.includes(n));
  is('every library it carries is named, with its source', named.includes('https://launchpad.net/') && !unnamed.length, unnamed.join(', '));
}
const licence = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8'), ours = (f) => fs.existsSync(f) && fs.readFileSync(f, 'utf8') === licence;
is('the licence is in the app', under(app).some((f) => path.basename(f) === 'LICENSE' && ours(f)));
is('and in the server', ours(path.join(at, 'LICENSE')));
const notices = under(app).find((f) => path.basename(f) === 'NOTICES.txt'), said = notices ? fs.readFileSync(notices, 'utf8') : '';
is('what else the app is made of is written in it', ['gsap ', 'react ', 'tauri ', 'Licence texts'].every((w) => said.includes(w)), notices ? 'something is missing from NOTICES.txt' : 'there is no NOTICES.txt');

// Ours, as opposed to what came ready-made from others, who have build computers of their own.
const theirs = (f) => /^(node_modules\/|NODE-LICENSE$|node(\.exe)?$)/.test(rel(f));
const own = [...server.filter((f) => !theirs(f)), ...under(path.join(root, 'app/dist'))], program = under(app).find((f) => path.basename(f) === binary);
is(`the app’s binary is there`, !!program);
const spellings = (p) => [...new Set([p, p.replaceAll('\\', '/'), p.replaceAll('/', '\\')])];
// with what stands around it, to say where it comes from
const around = (body, at) => body.subarray(Math.max(0, at - 80), at + 160).toString('latin1').replace(/[^\x20-\x7e]+/g, ' ');
const found = (files, needles, passes = () => false) => files.flatMap((f) => {
  const body = fs.readFileSync(f);
  for (const n of needles) {
    for (let at = body.indexOf(n); at >= 0; at = body.indexOf(n, at + 1)) {
      const after = at + Buffer.byteLength(n);
      if (!passes(body.toString('latin1', after, after + 40))) return [`${path.basename(f)} has ${n} (…${around(body, at)}…)`];
    }
  }
  return [];
});
const list = (all) => all.slice(0, 8).join('; ');
const workspace = found([...under(app), ...server], spellings(root));
is('no file names the folder it was built in', !workspace.length, list(workspace));
// A C compiler writes the names of its source files into what it builds, and Rust’s path remapping doesn’t reach it
// (on Windows, aws-lc’s assertions). So other people’s sources in Cargo’s registry pass, though they lie under the
// building computer’s home: GitHub’s, for a release. Nothing else there does.
const registry = (after) => /^[\\/]\.cargo[\\/]registry[\\/]src[\\/]/.test(after);
const home = found([...own, ...(program ? [program] : [])], spellings(os.homedir()), registry);
is('nothing of ours names the builder’s home', !home.length, list(home));
// Other people's addresses are left out of this one: the binary, as the crates built into it carry who wrote them; the
// notices, which are their copyright lines; and in the window's code the comments that say whose a piece is.
const mail = own.filter((f) => path.basename(f) !== 'notices.txt').flatMap((f) => (fs.readFileSync(f, 'latin1').replace(/\/\*![\s\S]*?\*\//g, '').match(/[\w.+-]{2,}@[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|net|org|io|dev|me|il)\b/gi) ?? []).filter((m) => !/@example\./.test(m)).map((m) => `${path.basename(f)}: ${m}`));
is('nothing of ours has an e-mail address in it', !mail.length, list(mail));
const left = server.map(rel).filter((f) => !f.startsWith('node_modules/') && /(^|\/)(\.env[^/]*|[^/]*\.(log|sqlite3?|db|test\.\w+)|key)$|^(tests?|tmp|coverage)\//i.test(f));
is('nothing is left from developing or testing', !left.length, list(left));

fs.rmSync(at, { recursive: true, force: true });
process.exitCode = bad ? 1 : 0;
