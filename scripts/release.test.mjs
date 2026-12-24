// scripts/release.mjs with `gh` replaced by a stand-in that keeps the releases in a file and writes down what it
// was asked. Nothing reaches GitHub. Run: node --test scripts/release.test.mjs (needs a Unix, for the stand-in).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const SHA = 'a'.repeat(40), OTHER = 'b'.repeat(40), NEW = '9.9.9';
const NAMES = ['mac-apple-silicon.dmg', 'mac-intel.dmg', 'linux-x64.AppImage', 'linux-x64-AppImage-sources.tar', 'linux-x64.deb', 'windows-x64-setup.exe'].map((end) => `Seedee-${NEW}-${end}`);
// the one a run of its own builds, the others, and the jobs of the two runs with how many steps each got
const [APPLE, ...REST] = NAMES;
const HERE = { draft: 6, 'mac-intel': 7, 'linux-x64': 7, 'windows-x64': 7, finish: 2 };
const THERE = (steps = 7) => ({ 'mac-apple-silicon': steps, finish: 2 });

const GH = `#!${process.execPath}
const fs = require('fs'), path = require('path');
const file = process.env.STATE, state = JSON.parse(fs.readFileSync(file)), args = process.argv.slice(2);
const after = (flag) => args[args.indexOf(flag) + 1];
state.calls.push(args);
const [what, verb, tag] = args, release = state.releases.find((r) => r.tag_name === tag);
if (what === 'api' && args.some((a) => a.includes('/contents/'))) process.stdout.write(JSON.stringify({ version: state.before }));
else if (what === 'api' && args.some((a) => a.includes('/actions/runs/'))) process.stdout.write(Object.entries(state.jobs).map(([name, steps]) => JSON.stringify({ name, steps }) + '\\n').join(''));
else if (what === 'api') {
  const out = args.includes('--paginate') ? state.releases.map((r) => JSON.stringify({ ...r, body: r.notes, assets: Object.keys(r.assets) })) : state.tags.map((t) => 'refs/tags/' + t);
  process.stdout.write(out.map((l) => l + '\\n').join(''));
}
else if (verb === 'create') state.releases.push({ tag_name: tag, draft: args.includes('--draft'), target_commitish: after('--target'), title: after('--title'), notes: after('--notes'), assets: {} });
else if (verb === 'edit') Object.assign(release, { target_commitish: after('--target'), title: after('--title'), notes: after('--notes') });
else if (verb === 'delete-asset') delete release.assets[args[3]];
else if (verb === 'upload') for (const f of args.slice(3).filter((a) => !a.startsWith('--'))) release.assets[path.basename(f)] = fs.readFileSync(f, 'utf8');
else if (verb === 'download') for (const [n, body] of Object.entries(release.assets)) { if (n.startsWith('Seedee-')) fs.writeFileSync(path.join(after('--dir'), n), body); }
else process.exit(2);
fs.writeFileSync(file, JSON.stringify(state));
`;

/** A copy of what the script reads, so that versions can be changed, with the stand-in on the PATH. */
function world(t, { releases = [], tags = [], versions = {}, before, jobs = HERE } = {}) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'seedee-release-test-'));
  t.after(() => fs.rmSync(at, { recursive: true, force: true }));
  const put = (file, text, mode) => { fs.mkdirSync(path.dirname(path.join(at, file)), { recursive: true }); fs.writeFileSync(path.join(at, file), text, { mode }); };
  const root = path.resolve(import.meta.dirname, '..');
  for (const f of ['scripts/release.mjs', '.github/release-notes.md']) put(f, fs.readFileSync(path.join(root, f), 'utf8'));
  for (const f of ['app/package.json', 'server/package.json', 'app/src-tauri/tauri.conf.json']) put(f, JSON.stringify({ version: versions[f] ?? NEW }));
  put('app/src-tauri/Cargo.toml', `[package]\nname = "seedee"\nversion = "${versions['app/src-tauri/Cargo.toml'] ?? NEW}"\n\n[dependencies]\nsha2 = { version = "0.10" }\n`);
  put('bin/gh', GH, 0o755);
  put('state.json', JSON.stringify({ releases, tags, before, jobs, calls: [] }));
  return {
    state: () => JSON.parse(fs.readFileSync(path.join(at, 'state.json'), 'utf8')),
    output: () => fs.readFileSync(path.join(at, 'output'), 'utf8'),
    // the next command is run by a job of another run
    ran: (jobs) => fs.writeFileSync(path.join(at, 'state.json'), JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(at, 'state.json'), 'utf8')), jobs })),
    file: (name, body = name) => { put(`download/${name}`, body); return path.join(at, 'download', name); },
    run: (args, env = {}) => spawnSync(process.execPath, [path.join(at, 'scripts/release.mjs'), ...args], {
      encoding: 'utf8', env: { PATH: `${path.join(at, 'bin')}:${process.env.PATH}`, STATE: path.join(at, 'state.json'), GITHUB_SHA: SHA, GITHUB_REPOSITORY: 'someone/seedee', GITHUB_RUN_ID: '1', GITHUB_RUN_ATTEMPT: '1', GITHUB_OUTPUT: path.join(at, 'output'), TMPDIR: at, ...env },
    }),
  };
}
const ok = (r) => assert.equal(r.status, 0, r.stderr);
const refused = (r, why) => { assert.equal(r.status, 1, r.stdout); assert.match(r.stderr, why); };
const changes = (w) => w.state().calls.filter((c) => c[0] === 'release' && c[1] !== 'download');
const draft = (more = {}) => ({ tag_name: `v${NEW}`, draft: true, target_commitish: SHA, title: 'x', notes: 'x', assets: {}, ...more });

test('a whole release: a draft, the files, the sums, and never a published one', (t) => {
  const w = world(t);
  ok(w.run(['draft']));
  assert.equal(w.output(), 'go=true\n');
  let [r, ...more] = w.state().releases;
  assert.deepEqual([more, r.draft, r.target_commitish, r.title], [[], true, SHA, `Seedee ${NEW}: not ready, don’t publish`]);
  for (const name of REST) ok(w.run(['upload', w.file(name)]));
  ok(w.run(['finish']));
  [r] = w.state().releases;
  assert.match(r.title, /not ready/, 'half filled, it still says so');
  assert.match(r.notes, new RegExp(`Don’t publish[^]*\\n- \`${APPLE}\`: is built in a run of its own\\.$`));
  assert.equal(r.assets.SHA256SUMS, undefined);
  // the other run, by when main may have moved on: it goes by the commit it was given
  w.ran(THERE());
  const other = { COMMIT: SHA, GITHUB_SHA: OTHER, GITHUB_RUN_ID: '2' };
  ok(w.run(['upload', w.file(APPLE)], other));
  ok(w.run(['finish'], other));
  [r] = w.state().releases;
  assert.deepEqual([r.draft, r.title, r.target_commitish], [true, `Seedee ${NEW}`, SHA]);
  assert.equal(r.assets.SHA256SUMS, NAMES.map((n) => `${createHash('sha256').update(n).digest('hex')}  ${n}\n`).join(''));
  assert.match(r.notes, /not signed/);
  assert.match(r.notes, new RegExp(`https://github.com/someone/seedee/blob/${SHA}/docs/install.md`));
  assert.doesNotMatch(r.notes, /[{}]version|\{guide\}/);
  for (const c of changes(w)) { assert.ok(!c.some((a) => /^--draft=|^--latest/.test(a)), c.join(' ')); if (c[1] === 'create') assert.ok(c.includes('--draft')); }
});

test('run again, the same draft is emptied and filled, not a second one made', (t) => {
  const w = world(t, { releases: [draft({ target_commitish: OTHER, title: `Seedee ${NEW}`, assets: { [NAMES[0]]: 'old', SHA256SUMS: 'old', 'stray.txt': 'old' } })] });
  ok(w.run(['draft']));
  const { releases, calls } = w.state();
  assert.deepEqual([releases.length, releases[0].target_commitish, releases[0].assets, releases[0].title], [1, SHA, {}, `Seedee ${NEW}: not ready, don’t publish`]);
  const done = calls.filter((c) => c[0] === 'release').map((c) => c[1]);
  assert.deepEqual(done, ['edit', 'delete-asset', 'delete-asset', 'delete-asset'], 'marked before anything is taken away');
});

test('a version that is published already is left alone, without failing', (t) => {
  const w = world(t, { releases: [draft({ draft: false })], tags: [`v${NEW}`] });
  ok(w.run(['draft']));
  assert.deepEqual([w.output(), changes(w)], ['go=false\n', []]);
});

test('a push that did not raise the version starts nothing, and by hand it builds', (t) => {
  const same = world(t, { before: NEW });
  ok(same.run(['draft'], { BEFORE: OTHER }));
  assert.deepEqual([same.output(), changes(same)], ['go=false\n', []]);
  ok(same.run(['draft'], { BEFORE: '' }));
  assert.equal(same.output(), 'go=false\ngo=true\n');
  const raised = world(t, { before: '9.9.8' });
  ok(raised.run(['draft'], { BEFORE: OTHER }));
  assert.equal(raised.output(), 'go=true\n');
});

test('with no Mac for it, the draft says so and another go is asked for, eight times', (t) => {
  const w = world(t, { jobs: THERE(0) });
  ok(w.run(['draft']));
  for (const [go, again, says] of [['1', true, 'It is tried again by itself: that was go 1 of 8.'], ['7', true, 'go 7 of 8'], ['8', false, 'That was the last of 8 goes: run the Release workflow again.']]) {
    const r = w.run(['finish'], { GO: go, GITHUB_RUN_ID: go });
    ok(r);
    assert.match(r.stdout, /::warning .*no Mac with Apple silicon free/);
    assert.ok(w.output().endsWith(`again=${again}\n`), w.output());
    const { title, notes } = w.state().releases[0];
    assert.match(title, /not ready/);
    assert.match(notes, new RegExp(`- \`${APPLE}\`: GitHub had no Mac with Apple silicon free \\(https://github.com/someone/seedee/actions/runs/${go}\\)`));
    assert.ok(notes.includes(says), notes);
  }
});

test('whichever run is last makes the draft ready, and neither loses what the other said', (t) => {
  for (const order of [['here', 'there'], ['there', 'here']]) {
    const w = world(t);
    ok(w.run(['draft']));
    const runs = { here: () => { w.ran(HERE); for (const n of REST) ok(w.run(['upload', w.file(n)])); ok(w.run(['finish'])); },
      there: () => { w.ran(THERE()); ok(w.run(['upload', w.file(APPLE)])); ok(w.run(['finish'])); } };
    for (const [i, run] of order.entries()) { runs[run](); assert.match(w.state().releases[0].title, i ? /^Seedee 9\.9\.9$/ : /not ready/, order.join(' then ')); }
    assert.ok(w.state().releases[0].assets.SHA256SUMS);
  }
  // no Mac yet when the rest is done: why stays said
  const w = world(t, { jobs: THERE(0) });
  ok(w.run(['draft']));
  ok(w.run(['finish']));
  w.ran(HERE);
  for (const n of REST) ok(w.run(['upload', w.file(n)]));
  ok(w.run(['finish']));
  const { notes } = w.state().releases[0];
  assert.match(notes, /no Mac with Apple silicon free/);
  assert.equal(notes.split('\n').filter((l) => l.startsWith('- ')).length, 1, notes);
});

test('a build that failed is a failure, and the draft says which and where', (t) => {
  for (const [jobs, name] of [[HERE, `Seedee-${NEW}-linux-x64.deb`], [THERE(), APPLE]]) {
    const w = world(t, { jobs });
    ok(w.run(['draft']));
    for (const n of NAMES.filter((n) => n !== name)) ok(w.run(['upload', w.file(n)]));
    refused(w.run(['finish']), new RegExp(`Missing: ${name}`));
    const { title, notes } = w.state().releases[0];
    assert.match(title, /not ready/);
    assert.match(notes, new RegExp(`- \`${name}\`: its build failed \\(https://github.com/someone/seedee/actions/runs/1\\)`));
    assert.ok(w.output().endsWith('again=false\n'));
  }
});

test('a run of its own that could not be started is said by the run that tried', (t) => {
  const w = world(t);
  ok(w.run(['draft']));
  for (const n of REST) ok(w.run(['upload', w.file(n)]));
  refused(w.run(['finish'], { APPLE_STARTED: 'failure' }), new RegExp(`Missing: ${APPLE}`));
  assert.match(w.state().releases[0].notes, /dmg`: its build could not be started \(https:\/\/github\.com\/someone\/seedee\/actions\/runs\/1\)/);
});

test('a run of its own goes on only while there is a draft for its commit', (t) => {
  for (const [releases, go] of [[[draft()], true], [[draft({ draft: false })], false], [[], false], [[draft({ target_commitish: OTHER })], false], [[draft(), draft()], false]]) {
    const w = world(t, { releases });
    ok(w.run(['wanted'], { COMMIT: SHA, GITHUB_SHA: OTHER }));
    assert.deepEqual([w.output(), changes(w)], [`go=${go}\n`, []]);
  }
});

test('a tag that is there already or two drafts stop it before anything changes', (t) => {
  for (const [world_, why] of [
    [{ tags: [`v${NEW}`] }, /tag v9\.9\.9 exists already/],
    [{ releases: [draft(), draft()] }, /2 drafts/],
  ]) {
    const w = world(t, world_);
    refused(w.run(['draft']), why);
    assert.deepEqual(changes(w), []);
  }
  const near = world(t, { tags: [`v${NEW}0`] });
  ok(near.run(['draft']));
});

test('nothing goes into a draft that is published, gone or of another commit', (t) => {
  for (const [releases, why] of [[[draft({ draft: false })], /already published/], [[], /gone/], [[draft({ target_commitish: OTHER })], /another commit/]]) {
    const w = world(t, { releases });
    refused(w.run(['upload', w.file(NAMES[0])]), why);
    refused(w.run(['finish']), why);
    assert.deepEqual(changes(w), []);
  }
  const w = world(t, { releases: [draft()] });
  refused(w.run(['upload', w.file('seedee.tar.gz')]), /not one of the files/);
  assert.deepEqual(changes(w), []);
});

test('the four files have to agree on the version', (t) => {
  assert.equal(world(t).run(['version']).stdout, `${NEW}\n`);
  for (const file of ['app/package.json', 'server/package.json', 'app/src-tauri/tauri.conf.json', 'app/src-tauri/Cargo.toml']) {
    const w = world(t, { versions: { [file]: '9.9.8' } });
    refused(w.run(['version']), /same in all four files/);
    refused(w.run(['draft']), new RegExp(`${file}: 9\\.9\\.`));
    assert.deepEqual(w.state().calls, []);
  }
});
