// What the walk through the window does, asked of the server the app started, for a computer that cannot draw the
// window (mac.sh). `first` makes an account and adds the tones, `again` looks for both after the app was reopened.
//   node api.mjs first|again <folder of the tones>
import fs from 'node:fs';
import path from 'node:path';

const [when, tones] = process.argv.slice(2), who = { email: 'ada@example.com', password: 'a tone for testing' };
const ok = (what, good) => { console.log(`${good ? 'ok  ' : 'FAIL'} ${what}`); if (!good) process.exit(1); };
let token;
const ask = async (at, body, type = 'application/json') => {
  const r = await fetch(`http://127.0.0.1:5190/api/${at}`, { method: body ? 'POST' : 'GET', headers: { ...(token && { authorization: `Bearer ${token}` }), ...(body && { 'content-type': type }) }, body: body && type === 'application/json' ? JSON.stringify(body) : body });
  if (!r.ok) ok(`${at} answers (${r.status}: ${(await r.text()).slice(0, 200)})`, false);
  return r;
};
const files = fs.readdirSync(tones).sort();

const pass = await (await ask(when === 'first' ? 'sign-up' : 'sign-in', when === 'first' ? { name: 'Ada', ...who } : who)).json();
token = pass.token;
ok(when === 'first' ? 'an account is made' : 'the account is still there', !!token);
if (when === 'first') {
  let disc;
  for (const f of files) disc = await (await ask(`music?name=${encodeURIComponent(f)}`, fs.readFileSync(path.join(tones, f)), 'application/octet-stream')).json();
  await ask('shelf', { id: disc.id });
}
const disc = (await (await ask('home')).json()).own.added.find((d) => d.title === 'Test tones');
ok(when === 'first' ? 'own files are added' : 'the disc is still on the shelf', disc?.tracks.length === files.length);
// the picture in the first of them, made smaller by the part of the server that is compiled for this processor
ok('it has a cover', !!disc.art);
const cover = Buffer.from(await (await ask(disc.art.replace('/api/', ''))).arrayBuffer());
ok('which is made into a JPEG', cover.length > 500 && cover.readUInt16BE(0) === 0xffd8);
for (const [i, song] of disc.tracks.entries()) {
  const sent = Buffer.from(await (await ask(`stream/${song.yt[0]}?key=${pass.key}`)).arrayBuffer());
  ok(`${song.title} is sent as it was added`, sent.equals(fs.readFileSync(path.join(tones, files[i]))));
}
