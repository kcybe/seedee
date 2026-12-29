// What several tests do with the app.
import assert from 'node:assert/strict';
import { songFile } from '../../server/tests/youtube.js';
import { home } from './device.js';

/** Asks until there is something. */
export async function until(job, ms = 15_000) {
  for (const end = Date.now() + ms; ;) { const v = await job(); if (v) return v; if (Date.now() > end) throw new Error(`Timed out: ${job}`); await new Promise((ok) => setTimeout(ok, 100)); }
}
/** Somebody's own picture, which opens their menu: in the sheet if that is open, or else on the shelf. */
export const me = ({ page }, name) => page.getByRole('button', { name: name ? `Your account, ${name}` : /^Your account, / }).last();
export const own = async (a, item, name) => { await me(a, name).click(); await a.page.getByRole('menuitem', { name: item, exact: true }).click(); };
/** Opens or closes a row in the settings. */
export const row = (a, name) => a.page.locator('.row', { hasText: name }).click();
/** The same page in the app that is installed instead of in a browser. */
export const app = async (a, at) => { await a.page.addInitScript(() => { window.__TAURI_INTERNALS__ = {}; }); await a.page.goto(home + at); await there(a); };
// Somebody's account as the server knows it, asked in a session of its own: signing out in the app ends only the app's.
export async function somebody(s, name = 'Ada') {
  const person = await s.member(name), { email, password } = person, me = s.call.as((await s.call('/api/sign-in', { method: 'POST', body: { email, password } })).data), user = (await me('/api/home')).data.user.id;
  return { person, user, me, all: async () => (await me('/api/replay?by=all')).data, send: (...plays) => me('/api/plays', { method: 'POST', body: { user, plays } }).then((r) => assert.equal(r.status, 200)) };
}

// ---------- discs on the device ----------
/** The app's own requests to the server, cut off and let through again. */
export async function cable(a) {
  const c = { cut: false, asked: [] };
  await a.page.route('**/api/**', (route) => { const { pathname } = new URL(route.request().url()); if (pathname !== '/api/server') c.asked.push(pathname + (route.request().headers().range ?? '')); return c.cut ? route.abort() : route.fallback(); });
  return c;
}
/** The connection is gone, and the app knows. */
export const gone = async (a, c) => { c.cut = true; await a.page.evaluate(() => { dispatchEvent(new Event('offline')); }); await until(() => a.page.evaluate(async () => !(await import('/src/lib/server.ts')).link.now.up)); };
/** The computer is online again, and the app finds the server. */
export const back = async (a) => { await a.page.evaluate(() => { dispatchEvent(new Event('online')); }); await until(() => a.page.evaluate(async () => (await import('/src/lib/server.ts')).link.now.up)); };
/** What a button in a row has opened is right at it, wholly in the window and over everything else, with the window behind as it was. */
export const atButton = async ({ page }, button) => {
  const at = await button.evaluate(async (b) => {
    await Promise.all(document.getAnimations().map((x) => x.finished.catch(() => {})));
    const pop = document.querySelector('.pop[open]'), box = (e) => { const { left, right, top, bottom } = e.getBoundingClientRect(); return { left, right, top, bottom }; }, menu = pop.firstElementChild, m = box(menu), edge = 3, corners = [[m.left + 20, m.top + edge], [m.right - 20, m.top + edge], [m.left + 20, m.bottom - edge], [m.right - 20, m.bottom - edge]];
    return { b: box(b), m, wide: innerWidth, high: innerHeight, over: corners.every(([x, y]) => menu.contains(document.elementFromPoint(x, y))), whole: menu.scrollHeight <= menu.clientHeight + 1, seen: getComputedStyle(b).opacity, open: b.ariaExpanded, all: document.querySelectorAll('.pop').length, others: document.querySelectorAll('.dot[aria-expanded=true]').length, dark: [getComputedStyle(pop).backgroundColor, getComputedStyle(pop, '::backdrop').backgroundColor] };
  });
  const { b, m, wide, high, ...how } = at, apart = Math.max(m.top - b.bottom, b.top - m.bottom, m.left - b.right, b.left - m.right);
  assert.ok(Math.abs(apart - 8) < 1, `${apart} px from its button: ${JSON.stringify(at)}`);
  assert.ok(m.left >= 12 && m.top >= 12 && m.right <= wide - 12 && m.bottom <= high - 12, `it leaves the window: ${JSON.stringify(at)}`);
  assert.deepEqual(how, { over: true, whole: true, seen: '1', open: 'true', all: 1, others: 1, dark: ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)'] });
};
export const line = (a, text) => a.page.waitForFunction((text) => document.querySelector('#where')?.textContent.startsWith(text), text);
export const press = (a, name) => a.page.locator('.album').getByRole('button', { name, exact: true }).click();
export const collection = (s, person, id) => s.call.as(person)('/api/shelf', { method: 'POST', body: { id } });
export const there = (a) => a.page.waitForFunction(() => window.__cd && document.body.dataset.view === 'browse');
export const stored = (a, store) => a.page.evaluate((store) => new Promise((ok) => { const r = indexedDB.open('seedee', 1); r.onsuccess = () => { const q = r.result.transaction(store).objectStore(store).getAllKeys(); q.onsuccess = () => { ok(q.result.map((k) => [k].flat().slice(-1)[0])); r.result.close(); }; }; }), store);

// ---------- listening ----------
// How much is heard is up to the test and not to how fast the computer is. From here on songs really play, but
// where they are and what time it is only go on by `hear`. The clock starts a few minutes ago, so nothing is yet
// to come. A page that is still loading doesn't like that: wait for it first.
export const wind = (s, { page }, ahead = -300_000) => {
  s.yt.lasting(600); // no song ends by itself
  return page.evaluate((ahead) => {
    if (window.__hear) return;
    const real = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime'), now = Date.now, places = new WeakMap();
    Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', { configurable: true, get() { return places.get(this) ?? 0; }, set(v) { places.set(this, v); real.set.call(this, v); } });
    Date.now = () => now() + ahead;
    // where it is now is told first: a song that has only just come would otherwise seem to go back from where the one before was
    window.__hear = (seconds, el = __cd.deck.el) => { el.dispatchEvent(new Event('timeupdate')); places.set(el, el.currentTime + seconds); ahead += seconds * 1000; el.dispatchEvent(new Event('timeupdate')); };
  }, ahead);
};
export const hear = async ({ page }, seconds) => { await page.waitForFunction(() => !__cd.S.busy && __cd.deck.playing && !__cd.deck.el.seeking && __cd.deck.el.readyState > 2); await page.evaluate((n) => __hear(n), seconds); };
/** The sound fades first. Once it is over the app has told the server, or tried to. */
export const pause = async ({ page }) => { await page.click('#play'); await page.waitForFunction(() => !__cd.deck.playing); };
/** What the device hasn't told the server yet. */
export const waiting = (d) => d.page.evaluate(() => JSON.parse(localStorage.getItem('seedee.plays') ?? '[]').map((w) => w.play.title));
/** Signs out, and somebody else in, on the same page. */
export const change = async ({ page }, { person }, between) => {
  await own({ page }, 'Settings'); await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('link', { name: 'Sign in' }).waitFor(); await between?.(); await signIn({ page }, person);
};
export const signIn = async ({ page }, person) => {
  await page.getByRole('link', { name: 'Sign in' }).click();
  const form = page.locator('.auth'); await form.getByLabel('Email').fill(person.email); await form.getByLabel('Password').fill(person.password); await form.getByRole('button', { name: 'Sign in' }).click();
  await me({ page }, person.name).waitFor();
};

// ---------- songs as long as a test needs them ----------
// A record of somebody's own: `songs` songs of `long` seconds, each a tone of its own that ends where it began.
function tone(n, long) {
  const rate = 8000, frames = rate * long, hz = 200 + 40 * n, b = Buffer.alloc(44 + frames * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + frames * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) { const v = Math.round(16000 * Math.sin((2 * Math.PI * hz * i) / rate)); b.writeInt16LE(v, 44 + i * 4); b.writeInt16LE(v, 46 + i * 4); }
  return b;
}
export async function record(s, songs, long) {
  const ada = await somebody(s);
  let id;
  for (let n = 0; n < songs; n++) {
    const body = await songFile({ artist: 'Tone', album: 'Unbroken', title: `Part ${n + 1}`, trackNumber: n + 1, sound: tone(n, long) });
    const r = await fetch(`${s.url}/api/music?name=${n + 1}.wav`, { method: 'POST', headers: { authorization: `Bearer ${ada.person.token}`, 'content-type': 'application/octet-stream' }, body });
    ({ id } = await r.json());
  }
  await collection(s, ada.person, id);
  return { ...ada, id };
}
/** On a device of theirs, and playing. */
export const start = async (on, { person, id }, how) => { const a = await on({ as: person, at: `/album/${id}`, ...how }); await a.page.locator('.album').getByRole('button', { name: 'Play disc', exact: true }).click(); await a.view('playing'); await a.playing(); return a; };

// ---------- a long shelf ----------
/** Fills the shelf up to `n` discs, by as many artists, on this page alone. The server agrees with whatever it is asked about them. */
export async function fillUp(a, n) {
  await a.page.route('**/api/shelf**', (route) => route.fulfill({ json: {} }));
  await a.page.evaluate((n) => {
    const { collection } = __cd, [kid] = collection.discs, letter = (i) => String.fromCharCode(65 + Math.floor((i * 26) / n));
    collection.discs.push(...Array.from({ length: n - collection.discs.length }, (_, i) => ({ ...kid, slug: undefined, disc: undefined, lead: undefined, id: `long${i}`, artist: `${i % 5 ? '' : 'The '}${letter(i)}band ${String(i).padStart(3, '0')}`, title: `${letter(n - 1 - i)} record ${i}`, year: 1960 + (i % 60), at: i, art: `/art/kid-a.jpg?long${i}` })));
    collection.orderBy('artist');
  }, n);
  await a.page.waitForFunction((n) => __cd.cases.length === n && !__cd.sweeping(), n); await a.page.evaluate(() => __cd.focus(0)); await a.page.waitForFunction(() => __cd.S.cursor === 0);
}
/** Where to put a finger on something. */
export const middle = async (it) => { await it.evaluate((e) => e.scrollIntoView({ block: 'center' })); const { x, y, width, height } = await it.boundingBox(); return [x + width / 2, y + height / 2]; };
/** A phone: nothing on it can be pointed at. Gives what a finger does. */
export async function phone({ page }, width = 390, height = 844) {
  const cdp = await page.context().newCDPSession(page), send = (type, ...at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ x, y, id })) });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true }); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true }); await page.waitForFunction(() => matchMedia('(hover: none)').matches);
  return { down: (...at) => send('touchStart', ...at), move: (...at) => send('touchMove', ...at), up: () => send('touchEnd'), async hold(at, ms = 650) { await send('touchStart', at); await page.waitForTimeout(ms); await send('touchEnd'); }, async tap(at) { await send('touchStart', at); await send('touchEnd'); } };
}
