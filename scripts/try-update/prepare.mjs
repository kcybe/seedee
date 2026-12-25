// Makes this checkout one whose app looks for new versions on this computer and trusts keys made for the try, before
// the downloads are built as for a release. For a checkout that is thrown away: it changes files in it.
//   node prepare.mjs <folder for the keys>    new keys, and where the app looks
//   node prepare.mjs older                    the version lowered, to build the Seedee that is to update itself
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..'), [what] = process.argv.slice(2), PORT = 3397;
const change = (file, how) => { const at = path.join(root, file), was = fs.readFileSync(at, 'utf8'), now = how(was); if (now === was) throw new Error(`Nothing to change in ${file}`); fs.writeFileSync(at, now); };
const CONF = 'app/src-tauri/tauri.conf.json', { version } = JSON.parse(fs.readFileSync(path.join(root, CONF), 'utf8'));

if (what === 'older') {
  const [a, b, c] = version.split(/[.-]/).map(Number), older = c ? `${a}.${b}.${c - 1}` : `${a}.${b - 1}.9`;
  for (const f of [CONF, 'app/package.json', 'server/package.json']) change(f, (s) => s.replace(`"version": "${version}"`, `"version": "${older}"`));
  change('app/src-tauri/Cargo.toml', (s) => s.replace(`version = "${version}"`, `version = "${older}"`));
  change('app/src-tauri/Cargo.lock', (s) => s.replace(`name = "seedee"\nversion = "${version}"`, `name = "seedee"\nversion = "${older}"`)); // the build takes no other
  change('.github/whats-new.md', (s) => s.replace(`# ${version}`, `# ${older}`));
  console.log(older);
} else {
  const at = path.resolve(what), here = `http://127.0.0.1:${PORT}`;
  fs.mkdirSync(at, { recursive: true, mode: 0o700 });
  for (const name of ['main', 'stranger']) execFileSync(process.execPath, [path.join(root, 'app/node_modules/@tauri-apps/cli/tauri.js'), 'signer', 'generate', '--ci', '--password', '', '--force', '--write-keys', path.join(at, name)], { stdio: ['ignore', 'ignore', 'inherit'] });
  fs.writeFileSync(path.join(root, 'app/src-tauri/updates.json'), JSON.stringify({ address: `${here}/latest.json`, page: here, keys: [fs.readFileSync(path.join(at, 'main.pub'), 'utf8').trim()] }));
  change(CONF, (s) => s.replace('"requireSignedVersion": true', '"requireSignedVersion": true, "dangerousInsecureTransportProtocol": true')); // a finished app takes no plain address otherwise
}
