// The lists of new versions a try offers, good and bad, signed beforehand with the keys of prepare.mjs.
//   node offers.mjs <folder with the downloads> <version> <folder of the keys> <where to>
import fs from 'node:fs';
import path from 'node:path';
import { keys, list, packages, refusal, sign } from '../updates.mjs';

const [from, v, held, to] = process.argv.slice(2), at = 'http://127.0.0.1:3397', notes = 'Something new to try.\n- And this.';
const files = Object.values(packages(v)).filter((n) => fs.existsSync(path.join(from, n)));
if (!files.length) throw new Error(`Nothing of ${v} in ${from}`);
const by = (who, version) => {
  process.env.TAURI_SIGNING_PRIVATE_KEY_PATH = path.resolve(held, who);
  return Object.fromEntries(files.map((n) => [n, sign(path.join(from, n), version)]));
};
const main = by('main', v), stranger = by('stranger', v);
for (const n of files) { // Tauri’s own tool made these, and what is checked before a release agrees with it
  const file = path.join(from, n), [good, bad] = [refusal(file, main[n], v, keys()), refusal(file, stranger[n], v, keys())];
  if (good || !/another key/.test(bad)) throw new Error(`${n}: ${good}, ${bad}`);
}
fs.mkdirSync(to, { recursive: true });
const put = (name, version, signatures) => {
  const out = JSON.parse(list(v, notes, signatures, at)); // under its own names, whatever version it claims
  fs.writeFileSync(path.join(to, `${name}.json`), JSON.stringify({ ...out, version }));
};
put('ok', v, main);
put('strange', v, stranger);
put('lying', '99.0.0', main); // a genuine Seedee under a number it wasn’t signed with, which is how an old one would be passed off as new
put('older', '0.0.1', main);
fs.writeFileSync(path.join(to, 'files.json'), JSON.stringify(Object.fromEntries(files.map((n) => [n, path.relative(to, path.join(from, n))]))));
console.log(`ok   signed ${files.join(', ')}`);
