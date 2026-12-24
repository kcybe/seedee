// The libraries an AppImage carries, from the system it was built on: which package each is from, in which version,
// and where the source of that is. build-app.sh runs it on the unpacked AppImage and then packs it once more.
//   node scripts/appimage-libraries.mjs <AppDir> <folder to write into>
// It writes system-libraries.txt there, and sources.json for appimage-sources.mjs, and prints what Tauri has to put into
// the AppImage, as a configuration.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [appdir, out] = process.argv.slice(2);
const stop = (why) => { console.error(`appimage-libraries: ${why}`); process.exit(1); };
if (!out) stop('Say where the AppDir is, and where to write.');
// ours, the starter that Tauri’s tools put in front of it, and the GStreamer plugin they add
const NOT_THE_SYSTEMS = new Set(['usr/bin/seedee', 'AppRun', 'AppRun.wrapped', 'usr/lib/gstreamer-1.0/libgsttauriasset.so']);

// Under a version 2 of the GPL or LGPL with no later one to choose, and no other licence, as Ubuntu’s copyright files
// have it. Those licences want the source offered from the same place as the program, so a release has it beside the
// AppImage. By source package: why, and the one file that is the reason, where leaving that out settles it.
const SOURCE_BESIDE_IT = {
  'gst-plugins-good1.0': ['rtpmp4adepay is LGPL 2', 'libgstrtp.so'],
  libseccomp: ['LGPL 2.1'],
  libssh: ['curve25519 and knownhosts are LGPL 2.1'],
  mpg123: ['LGPL 2.1'],
  numactl: ['libnuma is LGPL 2.1'],
  taglib: ['two of its headers are LGPL 2.1'],
  webkit2gtk: ['table layout, Base64 and the FTP directory parser are LGPL 2 or 2.1'],
  zvbi: ['packet-830 and pdc are GPL 2'],
};

const isProgram = (file) => { const head = Buffer.alloc(4), f = fs.openSync(file); fs.readSync(f, head, 0, 4, 0); fs.closeSync(f); return head.toString('latin1') === '\x7fELF'; };
const carried = fs.readdirSync(appdir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name))
  .map((file) => path.relative(appdir, file)).filter((file) => !NOT_THE_SYSTEMS.has(file) && isProgram(path.join(appdir, file))).sort();
if (!carried.length) stop(`There are no libraries in ${appdir}.`);

/** What dpkg says, also when it knows only some of what was asked. */
const dpkg = (...args) => spawnSync('dpkg-query', args, { encoding: 'utf8', maxBuffer: 1 << 26 }).stdout?.split('\n').filter(Boolean) ?? [];
// by name, since the AppImage keeps them in other folders than the system does
const owners = dpkg('--search', ...[...new Set(carried.map((f) => `*/${path.basename(f)}`))])
  .map((line) => /^([^:, ]+)(?::\w+)?(?:, [^ ]+)*: (\/.+)$/.exec(line)).filter(Boolean).map(([, pkg, file]) => ({ pkg, file }));
/** The package of the system’s file that ends the most like this one. */
function owner(file) {
  const parts = file.split('/');
  for (let n = parts.length; n > 0; n--) {
    const end = `/${parts.slice(-n).join('/')}`, found = owners.find((o) => o.file.endsWith(end) && !o.file.includes('/i386-'));
    if (found) return found.pkg;
  }
  stop(`No package of the system has ${file}. Where is it from? Its licence and source have to be named.`);
}
const from = new Map(carried.map((f) => [f, owner(f)])), packages = [...new Set(from.values())].sort();
const versions = new Map(dpkg('--show', '--showformat=${Package}\t${source:Package}\t${source:Version}\n', ...packages).map((l) => l.split('\t')).map(([pkg, source, version]) => [pkg, { source, version }]));

const sources = new Map(); // by source package: its version, and the files that come out of it
for (const [file, pkg] of from) {
  const { source, version } = versions.get(pkg) ?? stop(`The system doesn’t say which version of ${pkg} it has.`);
  const s = sources.get(`${source} ${version}`) ?? { source, version, files: [], packages: new Set() };
  s.files.push(path.basename(file)); s.packages.add(pkg); sources.set(`${source} ${version}`, s);
}
const all = [...sources.values()].sort((a, b) => a.source.localeCompare(b.source, 'en'));
const beside = all.filter((s) => { const [why, only] = SOURCE_BESIDE_IT[s.source] ?? []; return why && (!only || s.files.includes(only)); });
const system = Object.fromEntries(fs.readFileSync('/etc/os-release', 'utf8').split('\n').map((l) => l.split('=')).map(([k, v]) => [k, v?.replaceAll('"', '')]));
const text = [
  `The libraries of ${system.PRETTY_NAME} inside this AppImage`,
  '',
  'They are here so that it runs on computers that don’t have them. They are Ubuntu’s builds, changed only in where they',
  'look for each other, and each stays under its own licence: the file usr/share/doc/<package>/copyright in the AppImage,',
  'with the usual texts in usr/share/common-licenses. “--appimage-extract” unpacks an AppImage, and a library in it can be',
  'replaced by another. The source of each, in exactly this version, is at the address under it.',
  ...(beside.length ? [
    '',
    'Some have a licence of version 2 with no later one to choose, which asks for the source from the same place as the',
    'program. A release of Seedee has theirs beside the AppImage, in the file ending in -AppImage-sources.tar:',
    ...beside.map((s) => `- ${s.source} ${s.version}: ${SOURCE_BESIDE_IT[s.source][0]}`),
  ] : []),
  ...all.flatMap((s) => ['', `${s.source} ${s.version} (${[...s.packages].sort().join(', ')})`, `  https://launchpad.net/ubuntu/+source/${s.source}/${s.version}`, `  ${[...new Set(s.files)].sort().join(', ')}`]),
  '',
  'Not from Ubuntu, each under the MIT licence: AppRun, which starts the app (https://github.com/AppImage/AppImageKit);',
  'what mounts the AppImage (https://github.com/AppImage/type2-runtime); and libgsttauriasset.so, © Tauri Programme',
  'within The Commons Conservancy (https://github.com/tauri-apps/tauri-gstreamer-plugin). The text of that licence is in',
  'usr/lib/Seedee/NOTICES.txt.',
];
fs.mkdirSync(out, { recursive: true });
const list = path.resolve(out, 'system-libraries.txt');
fs.writeFileSync(list, `${text.join('\n')}\n`);
fs.writeFileSync(path.join(out, 'sources.json'), JSON.stringify(beside.map(({ source, version }) => ({ source, version }))));

const files = { '/usr/share/doc/seedee/system-libraries.txt': list, '/usr/share/common-licenses': '/usr/share/common-licenses' };
for (const pkg of packages) {
  const file = `/usr/share/doc/${pkg}/copyright`;
  if (!fs.existsSync(file)) stop(`${pkg} has no copyright file at ${file}.`);
  files[file] = fs.realpathSync(file);
}
process.stdout.write(JSON.stringify({ bundle: { linux: { appimage: { files } } } }));
console.error(`appimage-libraries: ${carried.length} files from ${sources.size} source packages, ${beside.length} with their source beside it`);
