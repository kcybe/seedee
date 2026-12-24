// scripts/notices.mjs on a made-up project, with `cargo` and `rustc` replaced by stand-ins. Nothing is fetched.
// Run: node --test scripts/notices.test.mjs (needs a Unix, for the stand-ins).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const MIT = (who) => `MIT License

Copyright (c) 2020 ${who}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software, to deal in the
Software without restriction, subject to the following conditions: the above copyright notice and this permission
notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS".
`;
const APACHE = (after) => `                                 Apache License
                           Version 2.0, January 2004

   1. Definitions. ${'Words of the licence, the same in every copy of it. '.repeat(8)}

   END OF TERMS AND CONDITIONS

   APPENDIX: ${after}
`;

/** A project with `window` and `server` packages and `crates`: each { name, licence, files }, and how it is used. */
function world(t, { window = [], server = [], crates = [] } = {}) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'seedee-notices-test-'));
  t.after(() => fs.rmSync(at, { recursive: true, force: true }));
  const put = (file, text, mode) => { fs.mkdirSync(path.dirname(path.join(at, file)), { recursive: true }); fs.writeFileSync(path.join(at, file), text, { mode }); };
  const root = path.resolve(import.meta.dirname, '..');
  for (const f of ['scripts/notices.mjs', 'scripts/licences/GPL-3.0.txt', 'scripts/licences/LGPL-3.0.txt', 'scripts/licences/webview2.txt']) put(f, fs.readFileSync(path.join(root, f), 'utf8'));
  const install = (folder, packages) => {
    const lock = { '': {} };
    for (const { name, licence, files = {}, dev } of packages) {
      lock[`node_modules/${name}`] = { dev };
      put(`${folder}/node_modules/${name}/package.json`, JSON.stringify({ name, version: '1.0.0', license: licence, author: 'Grace <grace@example.com>' }));
      for (const [f, text] of Object.entries(files)) put(`${folder}/node_modules/${name}/${f}`, text);
    }
    put(`${folder}/package-lock.json`, JSON.stringify({ packages: lock }));
  };
  install('app', [{ name: 'gsap', licence: "Standard 'no charge' license: https://gsap.com/standard-license." }, ...window]);
  install('server', server);
  put('app/node_modules/gsap/gsap-core.js', 'var a;\n/*!\n * GSAP\n * @license Copyright 2008, GreenSock.\n */\n');
  // what builds the window is not in the lockfile as something the app needs, and still leaves lines in it
  for (const name of ['vite', 'rolldown']) {
    put(`app/node_modules/${name}/package.json`, JSON.stringify({ name, version: '1.0.0', license: 'MIT' }));
    put(`app/node_modules/${name}/LICENSE`, `${MIT(name)}\n# Licenses of bundled dependencies\nnot for the app`);
  }
  const all = [{ name: 'seedee' }, ...crates].map(({ name, licence = 'MIT', files = {}, macro }) => {
    for (const [f, text] of Object.entries(files)) put(`registry/${name}/${f}`, text);
    fs.mkdirSync(path.join(at, 'registry', name), { recursive: true });
    return { id: name, name, version: '2.0.0', license: licence, authors: [], manifest_path: path.join(at, 'registry', name, 'Cargo.toml'), targets: [{ kind: [macro ? 'proc-macro' : 'lib'] }] };
  });
  const nodes = all.map(({ id }) => ({ id, deps: id === 'seedee' ? crates.map((c) => ({ pkg: c.name, dep_kinds: [{ kind: c.kind ?? null }] })) : [] }));
  put('metadata.json', JSON.stringify({ packages: all, resolve: { root: 'seedee', nodes } }));
  put('bin/rustc', '#!/bin/sh\necho "host: x86_64-unknown-linux-gnu"\n', 0o755);
  put('bin/cargo', `#!/bin/sh\ncat "${path.join(at, 'metadata.json')}"\n`, 0o755);
  return () => {
    const file = path.join(at, 'out/notices.txt');
    const r = spawnSync(process.execPath, [path.join(at, 'scripts/notices.mjs'), file], { env: { ...process.env, PATH: `${path.join(at, 'bin')}${path.delimiter}${process.env.PATH}` }, encoding: 'utf8' });
    return { status: r.status, said: r.stdout + r.stderr, text: fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined };
  };
}
const times = (text, what) => text.split(what).length - 1;

test('what is linked and shipped is listed, with its copyright lines, and each text once', (t) => {
  const { status, said, text } = world(t, {
    window: [
      { name: 'lathe', licence: 'MIT', files: { LICENSE: MIT('Ada Lovelace') } },
      { name: 'only-for-building', licence: 'GPL-3.0', dev: true },
      { name: 'no-file', licence: 'MIT' },
    ],
    server: [
      { name: 'brings-its-own', licence: 'ISC', files: { 'LICENSE.md': MIT('Hedy Lamarr') } },
      { name: 'brings-none', licence: 'MIT' },
      { name: '@img/sharp-libvips-linux-x64', licence: 'LGPL-3.0-or-later' },
    ],
    crates: [
      { name: 'turntable', licence: 'MIT/Apache-2.0', files: { 'LICENSE-MIT': MIT('Alan Turing'), 'LICENSE-APACHE': APACHE('how to apply it'), 'LICENSE.spdx': 'SPDXVersion: SPDX-2.1' } },
      { name: 'arm', licence: 'Apache-2.0', files: { LICENSE: APACHE('[yyyy] [name of copyright owner]') } },
      { name: 'either', licence: 'GPL-2.0 OR (MIT AND BSD-3-Clause)', files: { LICENSE: MIT('Alan Turing') } },
      { name: 'makes-code', licence: 'GPL-3.0', macro: true },
      { name: 'only-builds', licence: 'GPL-3.0', kind: 'build' },
    ],
  })();
  assert.equal(status, 0, said);
  for (const [name, who] of [['lathe', 'Copyright (c) 2020 Ada Lovelace'], ['turntable', 'Copyright (c) 2020 Alan Turing'], ['no-file', 'by Grace'], ['brings-none', 'by Grace'], ['gsap', 'GSAP is not open source']]) assert.match(text, new RegExp(`^${name} [^\\n]*\\n  ${who.replace(/[()]/g, '\\$&')}`, 'm'));
  assert.ok(text.includes('@license Copyright 2008, GreenSock.'));
  assert.equal(times(text, 'Permission is hereby granted'), 1); // five have it
  assert.equal(times(text, 'Version 2.0, January 2004'), 1); // two have it, with different appendixes
  assert.ok(!text.includes('APPENDIX') && !text.includes('SPDXVersion') && !text.includes('not for the app'));
  assert.ok(!/only-for-building|makes-code|only-builds|brings-its-own|Hedy/.test(text));
  assert.ok(text.includes('libvips, which sharp brings') && text.includes('GNU LESSER GENERAL PUBLIC LICENSE') && text.includes('GNU GENERAL PUBLIC LICENSE'));
  assert.ok(!text.includes('example.com'));
});

test('a licence nobody has looked at stops the build and says what to do', (t) => {
  for (const [what, packages] of [
    ['a crate', { crates: [{ name: 'closed', licence: 'MIT AND GPL-3.0-only', files: { LICENSE: MIT('x') } }] }],
    ['a package of the window', { window: [{ name: 'closed', licence: 'GPL-3.0', files: { LICENSE: MIT('x') } }] }],
    ['a package of the server', { server: [{ name: 'closed', licence: 'SSPL-1.0', files: { LICENSE: MIT('x') } }] }],
    ['one that says nothing and ships nothing', { server: [{ name: 'closed' }] }],
  ]) {
    const { status, said, text } = world(t, packages)();
    assert.equal(status, 1, what);
    assert.match(said, /^notices: closed \S+ comes under “[^”]+”, which nobody has looked at\. .* or do without closed\.$/m, what);
    assert.equal(text, undefined, what);
  }
});

test('one that ships no text, with none to give it, stops the build', (t) => {
  const { status, said } = world(t, { crates: [{ name: 'bare', licence: 'CC0-1.0' }] })();
  assert.equal(status, 1);
  assert.match(said, /bare 2\.0\.0 ships no licence file, and there is no text for “CC0-1\.0”/);
});
