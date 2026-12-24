// The source of the libraries whose licence wants it offered from the same place as the AppImage, as one file beside it.
// appimage-libraries.mjs says which, and in which version. They come from Launchpad, which keeps every version Ubuntu
// has published, and each file is checked against the .dsc of that version.
//   node scripts/appimage-sources.mjs <sources.json> <file.tar>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ARCHIVE = 'https://api.launchpad.net/1.0/ubuntu/+archive/primary';
const [list, to] = process.argv.slice(2);
const stop = (why) => { console.error(`appimage-sources: ${why}`); process.exit(1); };
if (!to) stop('Say which list to read, and which file to write.');

/** What is at an address. Asked again a few times, since one hiccup would cost the whole build. */
async function get(url) {
  for (let left = 3; ; left--) {
    try {
      const answer = await fetch(url, { signal: AbortSignal.timeout(300_000) });
      if (!answer.ok) throw new Error(`it answered ${answer.status}`);
      return Buffer.from(await answer.arrayBuffer());
    } catch (e) {
      if (!left) stop(`${url} could not be fetched: ${e.message}`);
      await new Promise((done) => setTimeout(done, 10_000));
    }
  }
}

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'seedee-sources-'));
process.on('exit', () => fs.rmSync(folder, { recursive: true, force: true }));
for (const { source, version } of JSON.parse(fs.readFileSync(list, 'utf8'))) {
  const what = `${source} ${version}`, ask = new URLSearchParams({ 'ws.op': 'getPublishedSources', source_name: source, version, exact_match: 'true' });
  const [published] = JSON.parse(await get(`${ARCHIVE}?${ask}`)).entries;
  if (!published) stop(`Launchpad has no source of ${what}.`);
  const urls = JSON.parse(await get(`${published.self_link}?ws.op=sourceFileUrls`));
  const at = new Map(urls.map((url) => [decodeURIComponent(url.split('/').pop()), url]));
  const dsc = [...at.keys()].find((name) => name.endsWith('.dsc')) ?? stop(`Launchpad has no .dsc of ${what}.`);
  const own = path.join(folder, `${source}_${version}`), described = await get(at.get(dsc));
  fs.mkdirSync(own);
  fs.writeFileSync(path.join(own, path.basename(dsc)), described);
  // lines of “ sum size name” under their heading
  const sums = /^Checksums-Sha256:\r?\n((?: .*\r?\n)+)/m.exec(described.toString())?.[1] ?? stop(`The .dsc of ${what} has no checksums.`);
  for (const [, sum, name] of sums.matchAll(/^ ([0-9a-f]{64}) \d+ (\S+)/gm)) {
    if (name !== path.basename(name) || !at.has(name)) stop(`${name} belongs to ${what}, and Launchpad doesn’t have it.`);
    const file = await get(at.get(name));
    if (createHash('sha256').update(file).digest('hex') !== sum) stop(`${name} is not the file the .dsc of ${what} describes.`);
    fs.writeFileSync(path.join(own, name), file);
  }
  console.log(`appimage-sources: ${what}`);
}
execFileSync('tar', ['--owner=0', '--group=0', '-cf', to, '-C', folder, ...fs.readdirSync(folder).sort()]);
console.log(`appimage-sources: ${(fs.statSync(to).size / 1e6).toFixed(1)} MB in ${path.basename(to)}`);
