// The notices for what goes into the packages and doesn’t bring its licence along:
//   node scripts/notices.mjs <file>
// The crates linked into the app on this computer’s system, the window’s libraries and fonts, the server’s packages
// that ship no licence file, and what is compiled into any of these. build-app.sh makes it on the way, so it is never
// kept. Each licence’s text is written once. Something under a licence nobody has looked at stops the build.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const at = (...parts) => path.join(root, ...parts), read = (file) => fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n').trim();
const stop = (why) => { console.error(`notices: ${why}`); process.exit(1); };

// Looked at, and fine to pass on inside a program that is given away, as long as text and copyright lines come along.
const FINE = ['MIT', 'MIT-0', 'Apache-2.0', 'Apache-2.0 WITH LLVM-exception', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'Zlib', 'Unlicense', 'CC0-1.0', 'Unicode-3.0', 'CDLA-Permissive-2.0', 'OFL-1.1', 'MPL-2.0', 'OpenSSL'];
// GSAP has terms of its own: free to use in an app like this one, not open source, its notices to be left in place.
const GSAP = "Standard 'no charge' license: https://gsap.com/standard-license.";
// sharp comes with libvips, under the LGPL, as a library of its own that can be swapped for another.
const vips = (name) => /^@img\/sharp-(libvips|win32)-/.test(name);
const also = (name) => (name === 'gsap' ? [GSAP] : vips(name) ? ['LGPL-3.0-or-later'] : []);

/** Whether an SPDX expression can be met with what is fine: one side of an “or”, both of an “and”. */
function fine(expression, name) {
  if (also(name).includes(expression)) return true;
  const known = new Set([...FINE, ...also(name)]);
  // “A/B” is how older crates write “A OR B”
  const words = expression.replaceAll('/', ' OR ').replace(/\s+WITH\s+/g, '+').match(/\(|\)|[^\s()]+/g) ?? [];
  let i = 0;
  const any = () => { let ok = all(); while (words[i] === 'OR') { i++; ok = all() || ok; } return ok; };
  const all = () => { let ok = one(); while (words[i] === 'AND') { i++; ok = one() && ok; } return ok; };
  const one = () => { if (words[i] !== '(') return known.has(words[i++]?.replace('+', ' WITH ')); i++; const ok = any(); i++; return ok; };
  return any() && i === words.length;
}

// How each licence reads: to know a text by, and to find one for a package that ships none.
const READS = { MIT: /permission is hereby granted, free of charge/i, 'Apache-2.0': /apache license\s+version 2\.0, january 2004/i, 'MPL-2.0': /mozilla public license,? version 2\.0/i, 'BSD-3-Clause': /neither the name of/i, ISC: /permission to use, copy, modify, and(\/or)? distribute/i, Zlib: /this software is provided ['‘]as-is['’]/i };

// “Copyright (c) 2015 …”, “Copyright 2019 …”, “© …”; not the word in a sentence, nor the blanks of a template.
const COPYRIGHT = /^[ \t*#/]*(?:portions )?(?:copyright(?: +\(c\)| +©| +\d{4})|©|\(c\) +\d{4}).*$/gim;
const copyrights = (text) => (text.match(COPYRIGHT) ?? []).map((l) => l.replace(/^[ \t*#/]+/, '').trim()).map((l) => l.replace(/ \S+\.ttf: Copyright.*$/, '')).filter((l) => !/\[yyyy\]|<year>/.test(l)); // fonts name each of their files
// What follows the end of the Apache licence says how to put it on one’s own work, and differs from copy to copy.
const terms = (text) => {
  const end = /^.*END OF TERMS AND CONDITIONS.*$/m.exec(text);
  return end && READS['Apache-2.0'].test(text) && !/LLVM Exception/i.test(text.slice(end.index)) ? text.slice(0, end.index + end[0].length).trim() : text;
};
// a file this short names a licence or points to it, and an .spdx file describes the package
const whole = (texts) => texts.filter((t) => t.length > 300 && !t.startsWith('SPDXVersion')).map(terms);
const LICENCE_FILE = /^(licen[cs]e|copying|notice|copyright|unlicense)/i;
const licenceFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile() && LICENCE_FILE.test(f.name)).map((f) => f.name).sort();
const person = (p) => (typeof p === 'string' ? p : p?.name ?? '').replace(/\s*[<(].*$/, '').trim();
// a package that says nothing about its licence but ships one is taken at what the file reads as
const entry = (name, version, licence, dir, more) => {
  const files = licenceFiles(dir).map((f) => read(path.join(dir, f)));
  return { name, version, licence: licence ?? Object.keys(READS).find((id) => files.some((t) => READS[id].test(t))) ?? 'none', texts: whole(files), by: files.flatMap(copyrights), ...more };
};

/** The installed packages of a folder that are there when the program runs. */
function packages(folder) {
  const lock = JSON.parse(fs.readFileSync(at(folder, 'package-lock.json'), 'utf8'));
  return Object.entries(lock.packages).filter(([where, p]) => where && !p.dev && !p.devOptional && fs.existsSync(at(folder, where))).map(([where]) => {
    const dir = at(folder, where), p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    return entry(p.name, p.version, p.license?.type ?? p.license ?? p.licenses?.map((l) => l.type).join(' OR '), dir, { authors: [person(p.author)].filter(Boolean) });
  });
}

/** The crates linked into the app here: what the program itself needs, not what only builds it. */
function crates() {
  const run = (...args) => execFileSync(...args, { encoding: 'utf8', maxBuffer: 1 << 28 });
  const host = /^host: (.+)$/m.exec(run('rustc', ['-vV']))[1];
  const { packages: all, resolve } = JSON.parse(run('cargo', ['metadata', '--format-version', '1', '--locked', '--filter-platform', host, '--manifest-path', at('app/src-tauri/Cargo.toml')]));
  const known = new Map(all.map((p) => [p.id, p])), links = new Map(resolve.nodes.map((n) => [n.id, n.deps])), seen = new Set([resolve.root]), todo = [resolve.root];
  while (todo.length) {
    for (const d of links.get(todo.pop())) {
      // a macro runs while compiling and stays behind, with all it needs
      if (seen.has(d.pkg) || !d.dep_kinds.some((k) => k.kind === null) || known.get(d.pkg).targets.some((t) => t.kind.includes('proc-macro'))) continue;
      seen.add(d.pkg); todo.push(d.pkg);
    }
  }
  seen.delete(resolve.root);
  return [...seen].map((id) => known.get(id)).map((p) => entry(p.name, p.version, p.license ?? undefined, path.dirname(p.manifest_path), {
    authors: p.authors.map(person).filter(Boolean),
    // the MPL asks that the source can be had
    note: /MPL-2\.0/.test(p.license ?? '') ? `Its source: https://crates.io/crates/${p.name}/${p.version}` : undefined,
  }));
}

function parts() {
  const window = packages('app');
  for (const e of window.filter((e) => e.name === 'gsap')) {
    e.note = 'GSAP is not open source and not under Seedee’s licence. Its terms: https://gsap.com/standard-license';
    const notice = /\/\*![\s\S]*?\*\//.exec(read(at('app/node_modules/gsap/gsap-core.js')))?.[0] ?? stop('GSAP’s notice is not where it was, in gsap-core.js.');
    Object.assign(e, { texts: [notice], by: [], authors: [] }); // the notice carries its own copyright line
  }
  // what builds the window leaves a few lines of its own in it
  for (const name of ['vite', 'rolldown']) {
    const dir = at('app/node_modules', name), p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')), e = entry(name, p.version, p.license, dir, {});
    const own = licenceFiles(dir).map((f) => read(path.join(dir, f)).split(/^# Licenses of bundled dependencies/m)[0].trim()); // the rest of Vite’s is for Vite itself
    Object.assign(e, { texts: whole(own), by: own.flatMap(copyrights) });
    window.push(e);
  }
  const app = crates();
  app.push({ name: 'Rust’s standard library', licence: 'MIT OR Apache-2.0', texts: [], by: ['© The Rust Project contributors'] });
  if (process.platform === 'win32') app.push({ name: 'Microsoft Edge WebView2 loader', licence: 'BSD-3-Clause', texts: [read(at('scripts/licences/webview2.txt'))], by: ['Copyright (C) Microsoft Corporation'] });
  // Tauri puts it beside the app in every Linux package, already built
  if (process.platform === 'linux') app.push({ name: 'Tauri’s GStreamer plugin (libgsttauriasset.so)', licence: 'MIT', texts: [], by: ['© Tauri Programme within The Commons Conservancy'], note: 'Its source: https://github.com/tauri-apps/tauri-gstreamer-plugin' });
  const server = packages('server');
  // server/scripts/pack.mjs puts the licence files there are into the server’s folder
  const bare = server.filter((e) => !e.texts.length && !vips(e.name));
  if (server.some((e) => vips(e.name))) bare.push({ name: 'libvips, which sharp brings, and the libraries in it', licence: 'LGPL-3.0-or-later', by: ['© the authors of libvips and of those libraries'], note: 'What they are is listed in the README.md of its package, in the server’s folder. Its source: https://github.com/lovell/sharp-libvips', texts: ['LGPL-3.0', 'GPL-3.0'].map((n) => read(at(`scripts/licences/${n}.txt`))) });
  for (const e of [...window, ...app, ...server]) {
    if (!fine(e.licence, e.name)) stop(`${e.name} ${e.version ?? ''} comes under “${e.licence}”, which nobody has looked at. Read it, then add it to the list in scripts/notices.mjs, or do without ${e.name}.`);
  }
  return [['The window', window], ['The app around it', app], ['The server, what brings no licence file of its own', bare]];
}

const bare = (text) => text.replace(COPYRIGHT, '').replace(/^.*(all rights reserved\.?|^[ \t#]*(the )?mit license( \(mit\))?)[ \t]*$/gim, '').replace(/\n{3,}/g, '\n\n').trim();
const same = (text) => bare(text).toLowerCase().replaceAll('https:', 'http:').replace(/[^a-z0-9]/g, '');
function write(sections) {
  const texts = new Map(); // by what they say, not who holds the copyright
  for (const [, entries] of sections) {
    for (const e of entries) {
      e.by = [...new Set(e.by)];
      if (!e.by.length && e.authors?.length) e.by = [`by ${e.authors.join(', ')}`];
      e.keys = e.texts.map((t) => {
        const key = same(t);
        if (!texts.has(key)) texts.set(key, { first: t, users: 0 });
        texts.get(key).users++;
        return key;
      });
    }
  }
  // one that ships no text gets the usual one of a licence it comes under
  for (const [, entries] of sections) {
    for (const e of entries.filter((e) => !e.keys.length)) {
      const offered = e.licence.split(/[\s()/]+/);
      const kind = !offered.includes('AND') && Object.keys(READS).find((id) => offered.includes(id) && [...texts.values()].some((t) => READS[id].test(t.first)));
      if (!kind) stop(`${e.name} ${e.version} ships no licence file, and there is no text for “${e.licence}” to give it. Add one in scripts/notices.mjs.`);
      const [key, t] = [...texts].filter(([, t]) => READS[kind].test(t.first)).sort((a, b) => b[1].users - a[1].users)[0];
      t.users++; e.keys = [key];
    }
  }
  const order = [], number = (key) => { if (!order.includes(key)) order.push(key); return `[${order.indexOf(key) + 1}]`; };
  const lines = [
    'Seedee is under the MIT licence: the file LICENSE. It is made with other people’s work, which stays under its own',
    'licences. Listed here is what is in this build and doesn’t bring its licence along. Those of the server’s packages are',
    'in the server’s folder, in LICENCES.txt, and Node.js, which runs it, has its own there, in NODE-LICENSE.',
    'The number in brackets after a name is the text of its licence, further down.',
    ...(process.platform === 'linux' ? ['An AppImage also carries libraries of the system it was built on: usr/share/doc/seedee/system-libraries.txt in it.'] : []),
  ];
  for (const [title, entries] of sections) {
    lines.push('', '', `== ${title} ==`, '');
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      lines.push(`${e.name}${e.version ? ` ${e.version}` : ''} (${e.licence}) ${[...new Set(e.keys.map(number))].join(' ')}`, ...e.by.map((l) => `  ${l}`), ...(e.note ? [`  ${e.note}`] : []));
    }
  }
  lines.push('', '', '== Licence texts ==');
  // a text that several share is written without any one’s copyright lines, which stand by their names above
  order.forEach((key, i) => { const { first, users } = texts.get(key); lines.push('', `[${i + 1}]`, '', users > 1 ? bare(first) : first); });
  return `${lines.join('\n')}\n`;
}

const out = process.argv[2] ?? stop('Say which file to write.');
const sections = parts(), text = write(sections);
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, text);
console.log(`notices: ${sections.map(([, e]) => e.length).join(' + ')} entries, ${Math.round(Buffer.byteLength(text) / 1024)} KB`);
