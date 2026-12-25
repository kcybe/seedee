// What Seedee needs to update itself, for scripts/release.mjs and the tries: which file is for whom, the list an app
// looks at (latest.json), and signatures. They are minisign's, made by Tauri's own tool and checked here by hand, so
// that what an app would refuse is found out before it is released.
//   node scripts/updates.mjs keys     whether app/src-tauri/updates.json has real keys
import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
export const SOURCE = path.join(root, 'app/src-tauri/updates.json');
export const LIST = 'latest.json';

/** By the names src/update.rs asks for. The disk images are for people; a Mac app takes the app itself. */
export const packages = (v) => Object.fromEntries(Object.entries({
  'darwin-aarch64-app': 'mac-apple-silicon.app.tar.gz', 'darwin-x86_64-app': 'mac-intel.app.tar.gz',
  'linux-x86_64-appimage': 'linux-x64.AppImage', 'linux-x86_64-deb': 'linux-x64.deb', 'windows-x86_64-nsis': 'windows-x64-setup.exe',
}).map(([system, end]) => [system, `Seedee-${v}-${end}`]));

// A public key is 42 bytes: "Ed", its number (8), the key (32). A signature is 74: "ED" for a hashed file, the number, the signature.
const lines = (text) => Buffer.from(text, 'base64').toString().split(/\r?\n/);
function keyOf(text) {
  const raw = Buffer.from(lines(text)[1] ?? '', 'base64');
  if (raw.length !== 42 || raw.toString('latin1', 0, 2) !== 'Ed') throw new Error('it is not a public key');
  return { number: raw.toString('hex', 2, 10), key: createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw.subarray(10)]), format: 'der', type: 'spki' }) };
}
/** The keys the apps of this source take. Stops when they are still the stand-in. */
export function keys(file = SOURCE) {
  const { keys: all } = JSON.parse(fs.readFileSync(file, 'utf8'));
  try { if (!all.length) throw new Error('there is none'); return all.map(keyOf); }
  catch (e) { throw new Error(`${path.relative(root, file)} has no public key an app could check a new version with (${e.message}). docs/development.md says how one is made.`); }
}

/** Why an app of this source would refuse a file, or nothing. */
export function refusal(file, signature, v, from = keys()) {
  const [, first, comment, last] = lines(signature), raw = Buffer.from(first ?? '', 'base64');
  if (raw.length !== 74 || raw.toString('latin1', 0, 2) !== 'ED' || !comment?.startsWith('trusted comment: ')) return 'the signature can’t be read';
  const { key } = from.find((k) => k.number === raw.toString('hex', 2, 10)) ?? {};
  if (!key) return 'it is signed with another key than the ones built into the app';
  const signed = raw.subarray(10), said = comment.slice('trusted comment: '.length);
  if (!verify(null, createHash('blake2b512').update(fs.readFileSync(file)).digest(), key, signed)) return 'the signature is for something else';
  if (!verify(null, Buffer.concat([signed, Buffer.from(said)]), key, Buffer.from(last ?? '', 'base64'))) return 'what the signature says about itself was changed';
  const parts = said.split('\t');
  if (!parts.includes(`file:${path.basename(file)}`) || !parts.includes(`version:${v}`)) return `it is signed as ${said}`;
}

/** The signature of a file, with the key in TAURI_SIGNING_PRIVATE_KEY or TAURI_SIGNING_PRIVATE_KEY_PATH. */
export function sign(file, v) {
  const tool = path.join(root, 'app/node_modules/@tauri-apps/cli/tauri.js');
  // what it prints has nothing secret in it, but nothing anybody needs either
  try { execFileSync(process.execPath, [tool, 'signer', 'sign', '--app-version', v, file], { stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8', env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD ?? '' } }); }
  catch (e) { throw new Error(`${path.basename(file)} could not be signed. Is the key there, with its password? ${String(e.stderr ?? '').trim().split('\n').at(-1)}`); }
  const signature = fs.readFileSync(`${file}.sig`, 'utf8').trim();
  fs.rmSync(`${file}.sig`);
  return signature;
}

/** `signatures`: by the name of the file. `at`: the address the files are under. */
export const list = (v, notes, signatures, at, when = new Date()) => `${JSON.stringify({
  version: v, notes, pub_date: when.toISOString(),
  platforms: Object.fromEntries(Object.entries(packages(v)).filter(([, name]) => signatures[name]).map(([system, name]) => [system, { url: `${at}/${name}`, signature: signatures[name] }])),
}, null, 2)}\n`;

if (process.argv[1] === import.meta.filename) {
  try { if (process.argv[2] !== 'keys') throw new Error('Say what to do: keys.'); console.log(keys().map((k) => k.number).join('\n')); }
  catch (e) { console.error(process.env.GITHUB_ACTIONS ? `::error::${e.message}` : e.message); process.exitCode = 1; }
}
