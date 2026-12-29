// Makes the server small and quick to start: node scripts/pack.mjs <folder>, after `npm run build`.
// All the JavaScript, ours and that of the packages, goes into one file, app/server.js. Beside it stay the two native
// packages, for the kind of computer this runs on, and the few files AdonisJS looks for by name. What it makes runs
// with nothing installed. scripts/bundle-server.sh adds Node and packs it.
import fs from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import { rolldown } from 'rolldown';

const root = path.resolve(import.meta.dirname, '..'), from = path.join(root, 'build'), out = path.resolve(process.argv[2] ?? stop('Say which folder to make.'));
function stop(why) { console.error(`pack: ${why}`); process.exit(1); }
const put = (file, text) => { const at = path.join(out, file); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, text); };
const copy = (dir, to, filter) => fs.cpSync(dir, path.join(out, to), { recursive: true, filter });
if (!fs.existsSync(path.join(from, 'bin/server.js'))) stop('Run `npm run build` first.');
// The folder is made anew, so it had better be one of these.
if (fs.existsSync(out) && fs.readdirSync(out).length && !fs.existsSync(path.join(out, 'app/server.js'))) stop(`${out} has something else in it. Name an empty folder, or a new one.`);
const migrations = fs.readdirSync(path.join(from, 'database/migrations')).filter((f) => f.endsWith('.js'));

// Never needed by a server that is only started: AdonisJS’s command line, its tests, and drivers for what isn’t used
// here. AdonisJS asks for each of them only when it needs it, so they are left as imports that would fail then.
const LEFT_OUT = /^@adonisjs\/(assembler|redis)|adonisjs\/(core|lucid)\/commands$|\/create_kernel-|\/codemods\.js$|\/test_utils(\/main\.js)?$|\/repl(_provider|\.js)?$|\/drivers\/(argon|bcrypt)\.js$|\/stores\/redis\.js$/;
const NATIVE = /^better-sqlite3$|^@img\/sharp-/;
// The databases knex can speak to; each asks for its driver when it is the one in use.
const DATABASES = /^(@libsql\/sqlite3|mariadb\/callback|mysql2?|oracledb|pg|pg-query-stream|sqlite3|tedious)$/;
const known = (id) => id.startsWith('node:') || builtinModules.includes(id) || NATIVE.test(id) || DATABASES.test(id);

// `parts` is for the files outside the bundle that need something in it: the migrations, and tests/offline.js.
const parts = [...migrations.map((f) => `database/migrations/${f}`), 'app/services/scrobbling.js', 'app/services/tidy.js'];
// What is changed in packages, because it makes Node load much for nothing at every start. When one of them is updated and
// doesn’t say this any more, the start would get slower without a word, so then there is nothing packed.
const CHANGED = [
  // Never used, and gone with this. To make them takes 10 ms.
  [/@sindresorhus[\\/]is[\\/]/, 'new Intl.ListFormat(', '/* @__PURE__ */ new Intl.ListFormat('],
  // AdonisJS asks of every answer whether it is a Response of `fetch`, and to know what that is Node loads all of `fetch`, 15 ms
  // before the first answer goes out. Such a thing says its name, so only then is it asked.
  [/@adonisjs[\\/]http-server[\\/]/, '(body instanceof Response)', "(body?.[Symbol.toStringTag] === 'Response' && body instanceof Response)"],
], changed = new Set();
const entry = path.join(from, 'packed.js'), NO_COMMANDS = '\0no-commands';
fs.writeFileSync(entry, `import './bin/server.js'\nexport { default as rc } from './adonisrc.js'\nexport const parts = {\n${parts.map((f) => `  '${f}': () => import('./${f}'),\n`).join('')}}\n`);
const bundle = await rolldown({
  input: entry, cwd: from, platform: 'node', external: NATIVE,
  plugins: [{
    name: 'seedee',
    resolveId(id, by, { kind }) {
      // Adonis takes only the names of its errors from there, and with them would come all that draws in a terminal,
      // which starts a program at once to ask how wide that is.
      if (id === '@adonisjs/ace') return NO_COMMANDS;
      if (kind === 'dynamic-import' && LEFT_OUT.test(id)) return { id: `left-out/${id}`, external: true };
    },
    load(id) { if (id === NO_COMMANDS) return 'export const errors = {}'; },
    // Some packages come bundled already and ask for others with a `require` of their own, which nothing would notice.
    transform(code, id) {
      for (const [where, was, is] of CHANGED) if (where.test(id) && code.includes(was)) { code = code.replaceAll(was, is); changed.add(was); }
      const asks = [...code.matchAll(/\(\/\* @__PURE__ \*\/ __require\(\)\)\("([^"]+)"\)/g)].filter(([, id]) => !known(id));
      return asks.reduce((all, [ask, id], i) => `import asked${i} from '${id}';\n${all.replace(ask, `asked${i}`)}`, code);
    },
  }],
  onLog(level, log) {
    if (log.code === 'INEFFECTIVE_DYNAMIC_IMPORT') return; // everything is in one file, on purpose
    if (log.code === 'UNRESOLVED_IMPORT' && DATABASES.test(/Could not resolve '([^']+)'/.exec(log.message)?.[1])) return;
    if (level === 'warn') stop(log.message);
  },
});
fs.rmSync(out, { recursive: true, force: true });
const { output: [server, ...more] } = await bundle.write({
  dir: out, format: 'esm', entryFileNames: 'app/server.js', codeSplitting: false,
  strictExecutionOrder: true, // each module runs when it is first asked for, as it would by itself
  comments: { legal: true, annotation: false, jsdoc: false }, // names stay as they are: Lucid reads them, and so do people in a log
});
fs.rmSync(entry);
const same = CHANGED.filter(([, was]) => !changed.has(was)).map(([, was]) => was);
if (same.length) stop(`These are no longer in the packages, so see whether they still cost time at the start, and change CHANGED in this file: ${same.join('  ')}`);
if (more.length) stop(`There is more than one file: ${more.map((f) => f.fileName).join(', ')}`);
const unnamed = fs.readdirSync(path.join(from, 'config')).filter((f) => f.endsWith('.js') && !server.moduleIds.some((id) => path.normalize(id) === path.join(from, 'config', f)));
if (unnamed.length) stop(`bin/server.ts doesn’t name these of config/: ${unnamed.join(', ')}`);
// What it still asks for has to be there.
const asked = [...server.imports, ...server.dynamicImports, ...[...server.code.matchAll(/(?<![\w$])(?:__)?require(?:\$\d+)?(?:\(\)\))?\(["']([\w@][^"']*)["']\)/g)].map((m) => m[1])];
const missing = [...new Set(asked)].filter((id) => !known(id) && !id.startsWith('left-out/') && !/^(knex|enquirer|SonicBoom)$/.test(id)); // those three are in comments
if (missing.length) stop(`These are asked for and not in it: ${missing.join(', ')}`);
// Node reads every name that a module of its own has when it is imported, also those that load something large first, like the
// WebSocket of node:http. Asked for this way it gives only what is wanted.
const code = server.code.replace(/^import (?:\* as (?<all>[\w$]+)|(?<whole>[\w$]+)?(?:, )?(?:\{(?<some>[^}]+)\})?) from "(?<from>[^"]+)";$/gm, (line, ...found) => {
  const { all, whole, some, from } = found.at(-1), it = `process.getBuiltinModule("${from}")`;
  return !from.startsWith('node:') && !builtinModules.includes(from) ? line : [(all ?? whole) && `const ${all ?? whole} = ${it};`, some && `const {${some.replaceAll(' as ', ': ')}} = ${it};`].filter(Boolean).join(' ');
});
// V8 keeps a text that has anything but ASCII in it at twice the size, and takes longer over it.
if (code === server.code || [...code.matchAll(/^import .* from "([^"]+)"/gm)].some(([, from]) => from.startsWith('node:') || builtinModules.includes(from))) stop('What Node has built in is still imported whole. The lines that ask for it look different now.');
put('app/server.js', code.replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`));

put('adonisrc.js', "export { rc as default } from './app/server.js'\n");
for (const f of migrations) put(`database/migrations/${f}`, `import { parts } from '../../app/server.js'\nexport default (await parts['database/migrations/${f}']()).default\n`);
put('bin/server.js', `// What V8 made of the code is kept beside it, for the next start. Node checks that it still belongs to the code and
// to itself; where nothing can be written, the server starts without.
import { enableCompileCache, flushCompileCache } from 'node:module'
import { fileURLToPath } from 'node:url'

enableCompileCache(fileURLToPath(new URL('../cache', import.meta.url)))
await import('../app/server.js')
setTimeout(flushCompileCache, 10_000).unref() // also written on the way out, but not by a server that is cut off
`);
const about = JSON.parse(fs.readFileSync(path.join(from, 'package.json'), 'utf8'));
put('package.json', `${JSON.stringify({ name: about.name, version: about.version, license: about.license, private: true, type: 'module', scripts: { start: about.scripts.start }, engines: about.engines, description: about.description }, null, 2)}\n`);
copy(path.join(from, 'resources'), 'resources');
copy(path.join(from, 'app/audio/ejs'), 'app/ejs'); // app/audio/stream.js looks for them beside itself

// The native packages, without what is for other computers.
const libc = process.platform === 'linux' && !process.report.getReport().header.glibcVersionRuntime ? 'musl' : '', here = `${process.platform}${libc}-${process.arch}`;
const packages = path.join(root, 'node_modules'), sqlite = path.join(packages, 'better-sqlite3');
const binding = [`prebuilds/${here}.node`, 'build/Release/better_sqlite3.node'].find((f) => fs.existsSync(path.join(sqlite, f))) ?? stop(`better-sqlite3 has nothing for ${here}.`);
for (const f of ['lib', 'package.json', 'LICENSE', binding]) copy(path.join(sqlite, f), `node_modules/better-sqlite3/${f}`);
if (!fs.existsSync(path.join(packages, `@img/sharp-${here}`))) stop(`sharp has nothing for ${here}.`);
for (const name of [`@img/sharp-${here}`, `@img/sharp-libvips-${here}`]) if (fs.existsSync(path.join(packages, name))) copy(path.join(packages, name), `node_modules/${name}`, (f) => !/\.(d\.ts|map)$/.test(f));

// The licences of what went into the file, whole. The native packages have theirs with them.
const dirs = new Set(server.moduleIds.filter((id) => id.includes('node_modules')).map((id) => /^\0?(.*[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+)/.exec(id)[1]));
dirs.add(path.join(packages, 'rolldown')); // leaves a few lines of its own
const MIT = /Permission is hereby granted[\s\S]+/.exec(fs.readFileSync(path.join(root, '../LICENSE'), 'utf8'))[0].trim();
const entries = [...dirs].map((dir) => {
  const p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')), names = fs.readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice|copyright|unlicense)/i.test(f)).sort();
  const texts = names.map((f) => fs.readFileSync(path.join(dir, f), 'utf8').replaceAll('\r\n', '\n').trim());
  if (!texts.length) {
    if (p.license !== 'MIT') stop(`${p.name} ships no licence file, and is under “${p.license}”. Add its text here.`);
    texts.push(`Copyright (c) ${(p.author?.name ?? p.author ?? p.name).replace(/\s*[<(].*$/, '')}\n\n${MIT}`);
  }
  return { name: `${p.name} ${p.version}${p.license ? ` (${p.license})` : ''}`, texts };
}).sort((a, b) => a.name.localeCompare(b.name, 'en'));
put('LICENCES.txt', `The packages in app/server.js and their licences. Seedee’s own is in LICENSE, and Node’s in NODE-LICENSE.\n\n${entries.map((e) => e.name).join('\n')}\n${entries.map((e) => `\n\n${'='.repeat(100)}\n${e.name}\n\n${e.texts.join('\n\n')}\n`).join('')}`);
console.log(`pack: ${server.moduleIds.length} modules, ${dirs.size} packages, ${Math.round(code.length / 1024)} KB`);
