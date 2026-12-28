// Uses the page that `npm run dev` serves as somebody new would: makes the first account, adds a song, plays
// it and reloads, then signs up a second person who opens the page by this computer's network address, and
// sees that pages from elsewhere are still turned away. It needs a server nobody has used yet, and the app
// running with `--host`. Windows runs it on every change (.github/workflows/windows.yml).
//   node scripts/try-dev.mjs              in app/; CHROME=/path/to/chrome, SHOTS=folder for the pictures
//   PAGE=http://localhost:5188  OTHER=http://192.168.0.2:5188  SERVER=http://127.0.0.1:5190
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { launch } from '../test/browser.js';

const PAGE = process.env.PAGE ?? 'http://localhost:5188', SERVER = process.env.SERVER ?? 'http://127.0.0.1:5190';
const address = Object.values(os.networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'));
const OTHER = process.env.OTHER ?? `http://${address?.address}:${new URL(PAGE).port}`;
const SHOTS = path.resolve(process.env.SHOTS ?? path.join(os.tmpdir(), 'seedee-try-dev'));
const SONG = { artist: 'The Test Tones', album: 'Sine Waves', title: 'A Above Middle C', year: '2020' };
const ADA = { name: 'Ada', email: 'ada@example.com', password: 'correct horse' }, BOB = { name: 'Bob', email: 'bob@example.com', password: 'correct horse' };

// A WAV with its tags in it, so that there is nothing to install: two channels of one note.
function tone(seconds = 90, rate = 8000) {
  const chunk = (id, body) => { const head = Buffer.alloc(8); head.write(id); head.writeUInt32LE(body.length, 4); return Buffer.concat([head, body, Buffer.alloc(body.length % 2)]); };
  const format = Buffer.alloc(16), sound = Buffer.alloc(seconds * rate * 4);
  [1, 2].forEach((v, i) => format.writeUInt16LE(v, i * 2)); format.writeUInt32LE(rate, 4); format.writeUInt32LE(rate * 4, 8); format.writeUInt16LE(4, 12); format.writeUInt16LE(16, 14);
  for (let i = 0; i < seconds * rate; i++) { const v = Math.round(Math.sin((i * 2 * Math.PI * 440) / rate) * 6000); sound.writeInt16LE(v, i * 4); sound.writeInt16LE(v, i * 4 + 2); }
  const tags = [['IART', SONG.artist], ['IPRD', SONG.album], ['INAM', SONG.title], ['ICRD', SONG.year]].map(([id, text]) => chunk(id, Buffer.from(`${text}\0`)));
  return chunk('RIFF', Buffer.concat([Buffer.from('WAVE'), chunk('fmt ', format), chunk('LIST', Buffer.concat([Buffer.from('INFO'), ...tags])), chunk('data', sound)]));
}

await fs.mkdir(SHOTS, { recursive: true });
const song = path.join(SHOTS, 'A Above Middle C.wav');
await fs.writeFile(song, tone());

const browser = await launch(['--enable-unsafe-swiftshader']), elsewhere = new Set(), broke = [];
let page, shots = 0;
// Only to look at afterwards: a computer too slow for a picture has not failed at anything.
const shot = async (name) => {
  try { await page.screenshot({ path: path.join(SHOTS, `${String(++shots).padStart(2, '0')}-${name}.png`) }); } catch (e) { console.log(`     no picture of ${name}: ${e.message.split('\n')[0]}`); }
};
const step = (text) => console.log(`ok   ${text}`);
// A browser of its own for somebody, as another device would be.
async function visit(at) {
  // With no graphics card every frame of the room is slow, so it is asked for less of them, as some people ask.
  const context = await browser.newContext({ viewport: { width: 1280, height: 820 }, reducedMotion: 'reduce' });
  page = await context.newPage();
  page.setDefaultTimeout(60_000); // with no graphics card the room takes its time
  page.on('pageerror', (e) => broke.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log(`     the page says: ${m.text()}`); });
  page.on('requestfailed', (r) => { if (r.url().includes('/api/')) console.log(`     nothing came of asking for ${new URL(r.url()).pathname}: ${r.failure()?.errorText}`); });
  page.on('request', (r) => { const u = new URL(r.url()); if (/^(https?|wss?):$/.test(u.protocol) && !['localhost', '127.0.0.1', new URL(OTHER).hostname].includes(u.hostname)) elsewhere.add(u.host); });
  await page.goto(at);
  await room();
}
const room = () => page.waitForFunction(() => window.__cd && document.body.dataset.view === 'browse', null, { timeout: 120_000 });
const signedIn = (who) => page.getByRole('button', { name: `Your account, ${who.name}` }).first();
async function signUp(who) {
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  const heading = page.getByRole('heading', { name: 'Create an account' });
  await heading.or(page.getByRole('link', { name: 'Create an account' })).first().waitFor();
  if (!(await heading.isVisible())) await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Name').fill(who.name); await page.getByLabel('Email').fill(who.email); await page.getByLabel('Password').fill(who.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  const trouble = page.locator('.auth .trouble:not(:empty)');
  await signedIn(who).or(trouble).first().waitFor();
  if (await trouble.isVisible()) throw new Error(`Creating an account failed: ${await trouble.textContent()}`);
  await room();
}
// What a browser would send, with any Origin and Host, which fetch won't let a script choose.
const ask = (url, headers) => new Promise((ok, no) => {
  const body = JSON.stringify({ name: 'Eve', email: 'eve@example.com', password: 'correct horse' });
  const r = http.request(url, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), ...headers } }, (res) => { let said = ''; res.on('data', (b) => { said += b; }); res.on('end', () => ok([res.statusCode, said])); });
  r.on('error', no); r.end(body);
});

try {
  await visit(PAGE);
  await shot('open');
  step(`${PAGE} opens on the shelf`);

  await signUp(ADA);
  await shot('signed-up');
  step('the first account is made');

  await page.getByRole('link', { name: 'Collection', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add your music' }).click();
  await (await chooser).setFiles(song);
  await page.getByText(`${SONG.album} is on your shelf`).waitFor();
  await shot('added');
  step('a song is added, and its disc is on the shelf');

  await page.locator('#store-home').click();
  await page.waitForFunction(() => !document.querySelector('#store').open);
  await page.waitForFunction(() => !__cd.S.busy);
  // to the disc, the way somebody with a keyboard goes: along the shelf until its title is in front
  for (const key of ['ArrowLeft', 'ArrowRight']) for (let i = 0; i < 3 && (await page.locator('#b-title').textContent()) !== SONG.album; i++) { await page.keyboard.press(key); await page.waitForTimeout(600); }
  assert.equal(await page.locator('#b-title').textContent(), SONG.album);
  await shot('in-front');
  const pressed = Date.now();
  await page.locator('#load').click();
  // A machine slow enough can run out the time the app gives the server to say it is there. The app then says to
  // press play once the server is back, so that is done; if the server really is gone, this still fails.
  const lost = page.getByText('Press play once it is back.');
  await page.waitForFunction(() => document.body.dataset.view === 'playing' && !__cd.S.busy && (__cd.deck.playing || document.body.innerText.includes('Press play once it is back.')), null, { timeout: 400_000 });
  for (let i = 0; i < 10 && (await lost.isVisible()); i++) {
    console.log('     it says the server can’t be reached; waiting, then pressing play');
    await page.waitForTimeout(5000);
    await page.locator('#play').click();
  }
  await page.waitForFunction(() => __cd.deck.playing && !__cd.deck.el.paused && __cd.deck.el.currentTime > 0.2, null, { timeout: 120_000 });
  const from = await page.evaluate(() => __cd.deck.el.currentTime);
  await page.waitForFunction((from) => __cd.deck.el.currentTime > from + 2, from);
  assert.deepEqual(await page.evaluate(() => [__cd.deck.playing, __cd.deck.el.paused, document.querySelector('#play').getAttribute('aria-label')]), [true, false, 'Pause']);
  await shot('playing');
  step(`it plays, ${Math.round((Date.now() - pressed) / 1000)} s after Play disc: from ${from.toFixed(1)} s to ${(await page.evaluate(() => __cd.deck.el.currentTime)).toFixed(1)} s`);

  await page.reload();
  // on the shelf, or wherever the app has kept the place it was: Escape is the way to the shelf
  await page.waitForFunction(() => window.__cd && ['browse', 'playing'].includes(document.body.dataset.view), null, { timeout: 120_000 });
  if (await page.evaluate(() => document.body.dataset.view === 'playing')) await page.keyboard.press('Escape');
  await room();
  await signedIn(ADA).waitFor();
  assert.ok((await page.evaluate(() => __cd.catalog.map((d) => d.title))).includes(SONG.album));
  await shot('reloaded');
  step('after a reload, still signed in, the disc on the shelf');

  await signedIn(ADA).click(); await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
  await page.getByRole('switch', { name: 'Others can create an account' }).click();
  const open = () => page.evaluate(async () => (await (await fetch('/api/server')).json()).signups);
  for (let i = 0; !(await open()); i++) { assert.ok(i < 100, 'the server still lets nobody else in'); await page.waitForTimeout(100); } // waitForFunction doesn't wait for a promise
  await shot('others-may');
  await visit(OTHER);
  await signUp(BOB);
  await shot('network-address');
  step(`a second account is made at ${OTHER}`);

  const host = new URL(PAGE).host, port = new URL(PAGE).port;
  for (const [what, url, headers] of [
    ['a page from another website, posting to the development page', PAGE, { origin: 'http://evil.example' }],
    ['the same, posting to the network address', OTHER, { origin: 'http://evil.example' }],
    ['a page that hides where it is from', PAGE, { origin: 'null' }],
    ['a page from another website, posting to the server', SERVER, { origin: 'http://evil.example' }],
    ['a website that points its own name at this computer', PAGE, { host: `evil.example:${port}`, origin: `http://evil.example:${port}` }],
  ]) {
    const [status, said] = await ask(`${url}/api/sign-up`, headers);
    assert.equal(status, 403, `${what}: ${status} ${said}`);
    step(`403 for ${what}: ${said.trim()}`);
  }
  // and the same request without any of that is let in as far as the sign-up itself, which finds nothing wrong
  assert.equal((await ask(`${PAGE}/api/sign-up`, { origin: `http://${host}` }))[0], 201, 'the page itself is let in');
  step('201 for the same request from the page itself');

  assert.deepEqual([...elsewhere], [], 'the page asked nobody else for anything');
  assert.deepEqual(broke, []);
  console.log(`All of it works. Pictures in ${SHOTS}`);
} catch (e) {
  await shot('failed');
  console.error(`FAIL ${e.message}`);
  if (broke.length) console.error(`     errors on the page: ${broke.join('; ')}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
