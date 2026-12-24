// Fills the draft of a release on GitHub with what .github/workflows/release.yml built, and release-apple-silicon.yml
// beside it. It never publishes: that is a button somebody presses after looking. It needs `gh`, signed in, and the
// commit that was built, in COMMIT or else in GITHUB_SHA.
//   node scripts/release.mjs version          the version the four files agree on
//   node scripts/release.mjs draft            one draft for that version, emptied and marked as not ready; `go=false`
//                                             for the workflow when the version is published already, or when BEFORE
//                                             (the commit a push started from) already had it
//   node scripts/release.mjs wanted           `go=false` once there is no draft of this version for this commit
//   node scripts/release.mjs upload <file…>   files into the draft
//   node scripts/release.mjs finish           once everything is there, adds SHA256SUMS and takes the mark off; until
//                                             then the draft says what is missing and why, and `again=true` asks for
//                                             another go at Apple silicon, when GitHub had no Mac for it (GO of 8)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
class Stop extends Error {}
const stop = (why) => { throw new Stop(why); };

// What a release is made of. Nothing gets to be ready with one of these missing, or with something else beside them.
const files = (v) => ['mac-apple-silicon.dmg', 'mac-intel.dmg', 'linux-x64.AppImage', 'linux-x64-AppImage-sources.tar', 'linux-x64.deb', 'windows-x64-setup.exe'].map((end) => `Seedee-${v}-${end}`);
const SUMS = 'SHA256SUMS';
// how often release-apple-silicon.yml starts itself before it gives up
const APPLE = 'mac-apple-silicon', GOES = 8;

function version() {
  const found = {
    'app/package.json': JSON.parse(read('app/package.json')).version,
    'server/package.json': JSON.parse(read('server/package.json')).version,
    'app/src-tauri/tauri.conf.json': JSON.parse(read('app/src-tauri/tauri.conf.json')).version,
    'app/src-tauri/Cargo.toml': /^\[package\][^[]*?^version\s*=\s*"([^"]*)"/ms.exec(read('app/src-tauri/Cargo.toml'))?.[1],
  };
  const [v] = Object.values(found);
  if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(v ?? '') || Object.values(found).some((other) => other !== v))
    stop(`The version has to be the same in all four files:\n${Object.entries(found).map(([f, v]) => `  ${f}: ${v ?? 'none'}`).join('\n')}`);
  return v;
}

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 26 });
const lines = (text) => text.split('\n').filter(Boolean);
const commit = () => process.env.COMMIT || process.env.GITHUB_SHA || stop('COMMIT or GITHUB_SHA says which commit was built, and neither is set.');
const repository = () => process.env.GITHUB_REPOSITORY || stop('GITHUB_REPOSITORY is not set.');

// Every release of this version. Drafts are only listed to those who may write them, and there can be several with one tag.
const releases = (tag) => lines(gh('api', '--paginate', 'repos/{owner}/{repo}/releases', '--jq', '.[] | {tag_name, draft, target_commitish, body, assets: [.assets[].name]}'))
  .map((l) => JSON.parse(l)).filter((r) => r.tag_name === tag);
/** The one draft, or nothing. Stops when the version is out already, or when there is no telling which draft is meant. */
function draftOf(v) {
  const tag = `v${v}`, found = releases(tag);
  if (found.some((r) => !r.draft)) stop(`${tag} is already published. Raise the version in app/package.json, server/package.json, app/src-tauri/tauri.conf.json and app/src-tauri/Cargo.toml, and run this again.`);
  if (found.length > 1) stop(`There are ${found.length} drafts for ${tag}. Delete them on the Releases page and run this again.`);
  return found[0];
}
/** The draft the build jobs may add to: still a draft, and for the commit they built. */
function ours(v) {
  const found = draftOf(v);
  if (found?.target_commitish !== commit()) stop(`The draft for v${v} is gone, or it is for another commit. Run the whole workflow again.`);
  return found;
}
const edit = (v, title, notes) => gh('release', 'edit', `v${v}`, '--tag', `v${v}`, '--target', commit(), '--title', title, '--notes', notes);

const UNFINISHED = 'This draft is still being filled, or filling it failed. Don’t publish it: run the Release workflow again.';
/** Tells the workflow what it asked about. */
const output = (name, value) => { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`); };
/** Whether there is anything to build. */
const goOn = (go) => output('go', go);
/** The version the app had at a commit. */
const versionAt = (sha) => JSON.parse(gh('api', '-H', 'Accept: application/vnd.github.raw+json', `repos/{owner}/{repo}/contents/app/src-tauri/tauri.conf.json?ref=${sha}`)).version;
function draft() {
  const v = version(), tag = `v${v}`, sha = commit();
  // a merge that touched the app’s settings and left the version as it was. By hand there is no BEFORE, and it builds.
  if (process.env.BEFORE && versionAt(process.env.BEFORE) === v) { console.log(`The version is ${v}, as before, so there is nothing to build. To build it all the same, run the workflow by hand.`); return goOn(false); }
  // a change that didn't raise the version: it is out, and stays as it is
  if (releases(tag).some((r) => !r.draft)) { console.log(`${tag} is published already, so there is nothing to build.`); return goOn(false); }
  const old = draftOf(v);
  // a tag that is there already would be released as it is, whatever was built
  if (lines(gh('api', `repos/{owner}/{repo}/git/matching-refs/tags/${tag}`, '--jq', '.[].ref')).includes(`refs/tags/${tag}`))
    stop(`The tag ${tag} exists already, so a release would not be of the commit that was built. Raise the version, or delete the tag if nothing was released from it.`);
  const title = `Seedee ${v}: not ready, don’t publish`;
  if (!old) gh('release', 'create', tag, '--draft', '--target', sha, '--title', title, '--notes', UNFINISHED);
  else {
    edit(v, title, UNFINISHED); // marked before anything is taken away
    for (const name of old.assets) gh('release', 'delete-asset', tag, name, '--yes');
  }
  goOn(true);
}

/** For the run that builds on its own: whether the draft it was started for is still there to be filled. */
function wanted() {
  const v = version(), found = releases(`v${v}`), go = found.length === 1 && found[0].draft && found[0].target_commitish === commit();
  if (!go) console.log(`::notice::There is no draft of v${v} for this commit any more, so there is nothing left to do.`);
  goOn(go);
}

function upload(paths) {
  const v = version();
  if (!paths.length) stop('No files to upload.');
  for (const p of paths) if (!files(v).includes(path.basename(p))) stop(`${path.basename(p)} is not one of the files of a release.`);
  ours(v);
  gh('release', 'upload', `v${v}`, ...paths, '--clobber');
}

/** The jobs of this run. One that GitHub gave no runner has no steps at all. */
const jobs = () => lines(gh('api', '--paginate', `repos/{owner}/{repo}/actions/runs/${process.env.GITHUB_RUN_ID}/attempts/${process.env.GITHUB_RUN_ATTEMPT}/jobs`, '--jq', '.jobs[] | {name, steps: (.steps | length)}')).map((l) => JSON.parse(l));

/**
 * The draft goes on saying it isn’t ready, and now what is missing. This run can tell why for what its own jobs build,
 * which are named after the system. For the rest it keeps what the other run wrote.
 */
function unfinished(v, draft, missing) {
  const ran = jobs(), go = Number(process.env.GO || 1), url = `https://github.com/${repository()}/actions/runs/${process.env.GITHUB_RUN_ID}`;
  const said = (draft.body ?? '').split(/\r?\n/);
  let failed = false, again = false;
  const why = missing.map((name) => {
    const job = ran.find((j) => name.startsWith(`Seedee-${v}-${j.name}`)), line = `- \`${name}\`: `;
    // what release.yml could not even start has nobody else to say so
    if (!job && process.env.APPLE_STARTED === 'failure' && name.includes(APPLE)) { failed = true; return `${line}its build could not be started (${url}). Run the Release workflow again.`; }
    if (!job) return said.find((l) => l.startsWith(line)) ?? `${line}is built in a run of its own.`;
    if (job.steps) { failed = true; return `${line}its build failed (${url}). Run the Release workflow again.`; }
    if (job.name !== APPLE) return `${line}GitHub had no runner free for it (${url}). Run the Release workflow again.`;
    again = go < GOES;
    return `${line}GitHub had no Mac with Apple silicon free (${url}). ${again ? `It is tried again by itself: that was go ${go} of ${GOES}.` : `That was the last of ${GOES} goes: run the Release workflow again.`}`;
  });
  edit(v, `Seedee ${v}: not ready, don’t publish`, ['This draft is not complete. Don’t publish it.', '', ...why].join('\n'));
  output('again', again);
  // nothing was tried and nothing broke where GitHub had no runner, so that is a note and not a failure
  if (failed) stop(`The draft is not complete. Missing: ${missing.join(', ')}.`);
  console.log(`::warning title=The draft is not ready::${why.join(' ').replaceAll('- ', '').replaceAll('`', '')}`);
}

function finish() {
  const v = version(), tag = `v${v}`, want = files(v), draft = ours(v), there = draft.assets.filter((n) => n !== SUMS);
  const missing = want.filter((n) => !there.includes(n)), extra = there.filter((n) => !want.includes(n));
  if (extra.length) stop(`The draft has what should not be there: ${extra.join(', ')}.`);
  if (missing.length) return unfinished(v, draft, missing);
  // summed from what GitHub has, which is what people will get
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'seedee-release-'));
  try {
    gh('release', 'download', tag, '--dir', at, '--pattern', 'Seedee-*');
    const sums = path.join(at, SUMS);
    fs.writeFileSync(sums, want.map((n) => `${createHash('sha256').update(fs.readFileSync(path.join(at, n))).digest('hex')}  ${n}\n`).join(''));
    gh('release', 'upload', tag, sums, '--clobber');
  } finally { fs.rmSync(at, { recursive: true, force: true }); }
  const notes = read('.github/release-notes.md').replaceAll('{version}', v).replaceAll('{guide}', `https://github.com/${repository()}/blob/${commit()}/docs/install.md`);
  edit(v, `Seedee ${v}`, notes);
}

const commands = { version: () => console.log(version()), draft, wanted, upload, finish };
const [name, ...rest] = process.argv.slice(2);
try {
  if (!Object.hasOwn(commands, name ?? '')) stop(`Say what to do: ${Object.keys(commands).join(', ')}.`);
  commands[name](rest);
} catch (e) {
  if (!(e instanceof Stop)) throw e;
  console.error(process.env.GITHUB_ACTIONS ? `::error::${e.message.replaceAll('\n', '%0A')}` : e.message);
  process.exitCode = 1;
}
