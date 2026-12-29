// What is kept on this device, in thousands of random orders: discs are kept and taken off, somebody signs out,
// somebody else signs in, the app is closed halfway, and all that on a device whose database answers late. The
// app's own kept.ts, server.ts and keeping.ts do it, in a time of their own, with a database, a server and a
// screen that are made here. An order is made by its number, so one that goes wrong goes wrong again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const lib = fileURLToPath(new URL('../src/lib/', import.meta.url)).replaceAll('\\', '/'), ENTRY = 'all of it';
const beside = { // what keeping.ts needs of the rest of the app
  '~/cd/scans.js': 'export const scansOf = (a) => `/api/scans/${a.id}`;', '~/cd/song.js': 'export const findUploads = async () => [];', './api': 'export const lyricsAt = (a, n) => `/api/lyrics/${a.id}-${n}`;',
  './collection': 'export const idOf = (a) => a.id, leadOf = (a) => a, faceOf = (a) => `/api/img/face-${a.id}`;', './downloads': 'export const followServer = () => () => {}, refreshDownloads = async () => {}, serverDone = () => true;',
  './lyrics': 'export const extrasOf = () => ({});', './loudness.ts': 'export const learnSong = async () => {};', './preferences': 'export const preferences = { now: {} };', './still.ts': 'export const forgetStill = () => {};', react: 'export const useSyncExternalStore = () => {};',
  [ENTRY]: ['kept', 'server', 'keeping'].map((f) => `export * as ${f} from '${lib}${f}.ts';`).join(''),
};
const made = await build({ configFile: false, envFile: false, publicDir: false, logLevel: 'silent', plugins: [{ name: 'beside', enforce: 'pre', resolveId: (id) => { const name = id.endsWith(ENTRY) ? ENTRY : id; return name in beside ? `\0${name}` : undefined; }, load: (id) => beside[id.slice(1)] }], build: { write: false, minify: false, lib: { entry: ENTRY, formats: ['iife'], name: 'app' } } });
const GLOBALS = ['window', 'globalThis', 'localStorage', 'indexedDB', 'fetch', 'setTimeout', 'clearTimeout', 'performance', 'document', 'addEventListener', 'navigator', 'Date', 'IDBKeyRange'];
const app = new Function(...GLOBALS, `${[made].flat()[0].output[0].code}\nreturn app;`);

const chance = (seed) => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const settled = () => new Promise((ok) => setImmediate(ok)); // everything that only waits for a promise has gone on

class Clock {
  now = 0; #n = 0; #due = [];
  after(ms, job, of) { const e = { at: this.now + Math.max(0, ms), n: this.#n++, job, of }; this.#due.push(e); return e; }
  drop(e) { this.#due = this.#due.filter((o) => o !== e); }
  async on(ms) {
    const end = this.now + ms; await settled();
    for (;;) {
      const e = this.#due.reduce((a, b) => (!a || b.at < a.at || (b.at === a.at && b.n < a.n) ? b : a), null);
      if (!e || e.at > end) break;
      this.drop(e); this.now = e.at; if (!e.of?.closed) { e.job(); await settled(); }
    }
    this.now = end;
  }
}

// The browser's database: one transaction after another in the order they were made, each whole or not at all, and only those that just read at the same time. Every step of one takes a while.
class Database {
  constructor(clock, slow) { Object.assign(this, { clock, slow, data: { about: new Map(), rows: new Map(), files: new Map(), parts: new Map() }, line: [] }); }
  of(win) {
    return { open: () => { const r = {}; this.clock.after(this.slow(), () => { r.result = { transaction: (_, mode) => this.begin(win, mode) }; r.onsuccess(); }, win); return r; } };
  }
  begin(win, mode) {
    const t = { win, mode, asked: [], data: null, going: false }, clone = (v) => (v?.whose ? v : structuredClone(v)), of = (k, range) => (range.all ? range.all.every((x, i) => k[i] === x) : JSON.stringify(k) === JSON.stringify(range));
    t.step = () => {
      const at = this.line.indexOf(t); if (at < 0 || t.going || this.line.slice(0, at).some((o) => mode === 'readwrite' || o.mode === 'readwrite')) return;
      t.going = true; t.data ??= Object.fromEntries(Object.entries(this.data).map(([name, m]) => [name, new Map(m)]));
      const r = t.asked.shift();
      this.clock.after(this.slow(), () => {
        if (!this.line.includes(t)) return; // the window is closed
        t.going = false;
        if (r) { r.result = r.job(); r.onsuccess?.(); if (t.asked.length) return t.step(); }
        if (!r || !t.asked.length) { if (mode === 'readwrite') { this.data = t.data; this.written?.(); } this.#out((o) => o === t); t.shown.oncomplete?.(); }
      });
    };
    const ask = (job) => { const r = { job }; t.asked.push(r); return r; };
    t.shown = { objectStore: (name) => {
      const found = (range) => [...t.data[name]].map(([k, v]) => [JSON.parse(k), v]).filter(([k]) => of(k, range));
      return {
        get: (k) => ask(() => clone(t.data[name].get(JSON.stringify(k)))), getAll: (range) => ask(() => found(range).map(([, v]) => clone(v))), getAllKeys: (range) => ask(() => found(range).map(([k]) => k)),
        put: (v, k) => { const now = clone(v); return ask(() => { t.data[name].set(JSON.stringify(k), now); }); }, delete: (range) => ask(() => { for (const [k] of found(range)) t.data[name].delete(JSON.stringify(k)); }),
      };
    } };
    if (!win.closed) this.line.push(t); queueMicrotask(t.step); return t.shown;
  }
  /** A window is closed, and what it hadn't finished never happened. */
  closed(win) { this.#out((t) => t.win === win); }
  #out(which) { this.line = this.line.filter((t) => !which(t)); for (const t of [...this.line]) t.step(); }
  all(name) { return [...this.data[name]].map(([k, v]) => [JSON.parse(k), v]); }
}

async function order(seed, late) {
  const r = chance(seed), pick = (list) => list[Math.floor(r() * list.length)], clock = new Clock(), wrong = new Set(), told = [], say = (text) => told.push(`${Math.round(clock.now)} ${text}`);
  const even = r() < 0.5, net = pick([5, 30, 200, 1500]), db = new Database(clock, () => (even ? late : late * r() * 2)), local = new Map(); say(`the network takes ${net}, the database ${late}`);
  const people = ['Ada', 'Bea'].map((name, i) => ({ name, id: String(i + 1), since: `s${i}`, loved: [], tokens: new Set(), discs: new Map(), auto: undefined, last: new Map(), plays: new Map() })), sees = (p) => p.tokens.size > 0; // `discs`: what they were promised of each. `last`: which press on it was the last one, as only that counts
  const owner = (p) => `|${p.id}|${p.since}`, forget = (p) => { p.discs.clear(); p.last.clear(); p.plays.clear(); p.auto = p.all = undefined; p.times = (p.times ?? 0) + 1; }, pressed = new Set(), had = new Set();
  db.written = () => { for (const [, a] of db.all('about')) if (!a.home && db.all('files').some(([[o, name], f]) => o === a.owner && name.startsWith('/api/stream/') && f.got === f.size)) wrong.add('a disc is here before its shelf'); }; // if the app is closed now, it can’t open with it
  let n = 0, win;
  const pass = (p) => { const token = `${p.name}-${++n}`; p.tokens.add(token); return { token, key: `key-${token}` }; };
  // Somebody has the first disc here, as another window left it. Whoever else was here has gone.
  const leftBy = (p, key) => {
    const s = db.begin({}, 'readwrite'), song = (t) => `/api/stream/a${t}`, put = (name, v, ...k) => s.objectStore(name).put(v, name === 'about' ? '' : [owner(p), ...k]);
    for (const o of people) if (o !== p) for (const name of ['rows', 'files', 'parts']) s.objectStore(name).delete({ all: [owner(o)] });
    put('about', { owner: owner(p), key, auto: false, limit: 5e9, home: JSON.stringify(home(p)) }); put('rows', { want: 'hand', since: 1, names: [1, 2].map(song), songs: { a1: 'a1', a2: 'a2' } }, 'a');
    for (const t of [1, 2]) { put('files', { type: 'audio/mp4', size: 900, got: 900, parts: 1 }, song(t)); put('parts', { whose: p.name, size: 900 }, song(t), 0); }
    p.discs.set('a', true);
  };
  const home = (p) => (p ? { user: { id: p.id, since: p.since, name: p.name }, own: { favourites: [...p.loved], added: ['a', 'b', 'c'].map((id) => ({ id, title: id, at: 1, tracks: [1, 2].map((t) => ({ title: `${id}${t}`, yt: [`${id}${t}`], ms: 1000 })) })) } } : {});

  function open(up = win?.up ?? true) {
    const w = win = { closed: false, up, user: null }, timer = (job, ms = 0, ...a) => clock.after(ms, () => job(...a), w);
    const fetch = (path, { headers = {}, signal, method } = {}) => new Promise((ok, no) => {
      const gone = () => no(new TypeError('no connection')); signal?.addEventListener('abort', gone); if (!w.up || signal?.aborted) return void timer(gone, 1);
      timer(() => {
        if (!w.up) return gone();
        const token = headers.authorization?.slice(7), p = people.find((q) => q.tokens.has(token)), song = path.startsWith('/api/stream/') && path.slice(12);
        const give = (status, body, size) => { const text = JSON.stringify(body); timer(() => ok({ ok: status < 300, status, headers: { get: (h) => ({ 'content-type': 'application/json', 'content-range': size && `bytes 0-${size - 1}/${size}` })[h] ?? null }, text: async () => text, json: async () => JSON.parse(text), blob: async () => ({ whose: p.name, size: size ?? text.length, type: 'application/json' }), body: { cancel: async () => {} } }), net * r()); };
        if (path === '/api/server') return give(200, { seedee: true }); if (path === '/api/home') return give(200, home(p)); if (!p) return give(401, { error: 'Sign in first' });
        if (path === '/api/sign-out' && method) p.tokens.delete(token);
        if (song && had.has(p.name + song)) wrong.add('a song that was here is fetched again');
        give(song ? 206 : 200, path.startsWith('/api/scans') ? { making: false, scans: {} } : {}, song ? 900 : undefined);
      }, net * r());
    });
    const global = {}, time = { now: () => 1.8e12 + clock.now };
    Object.assign(w, app({}, global, { getItem: (k) => local.get(k) ?? null, setItem: (k, v) => local.set(k, v) }, db.of(w), fetch, timer, (e) => e && clock.drop(e), { now: () => clock.now }, { hidden: false, addEventListener() {} }, () => {}, {}, time, { bound: (all) => ({ all }) }));
    const { server, keeping } = w, shelf = w.shelf = Object.assign(new EventTarget(), { discs: [], loved: [], version: 0 }); let stop, who;
    w.shows = (now) => { // what the page does with an answer
      if (w.closed) return;
      const p = now.user && people.find((q) => q.id === now.user.id), was = shelf.discs; w.user = p ?? null; shelf.discs = (now.own?.added ?? []).map((d) => was.find((o) => o.id === d.id) ?? d); shelf.loved = now.own?.favourites ?? []; shelf.version++;
      if (was.length !== shelf.discs.length) shelf.dispatchEvent(new Event('change'));
      if (who !== p) { say(`it shows ${p?.name ?? 'a guest'}`); stop?.(); who = p; stop = p && keeping.followKept(shelf); }
    };
    w.reads = async () => { w.asks = (w.asks ?? 0) + 1; try { w.shows(await server.getHome()); w.there = true; } finally { w.asks--; } };
    w.does = (p, text, job, then = () => {}) => {
      const what = `${p.name} ${text}`, { times } = p, known = sees(p); say(what); pressed.add(what); // what is pressed on a page whose pass no longer counts is nobody’s
      job().then(() => { pressed.delete(what); if (!w.closed && known && sees(p) && p.times === times) then(); }, (e) => { pressed.delete(what); say(`${what}: ${e.message}`); if (!w.closed && sees(p) && p.times === times && !text.startsWith('signs')) wrong.add(`refused: ${text.replace(/ [abc]$/, '')}`); });
    };
    server.link.follow(() => { if (w.tried && server.link.now.up) w.reads().catch(() => {}); });
    say('the app opens');
    const start = () => (async () => { // as Welcome.tsx does
      const alone = server.opensAlone('', 3000); server.askAhead('', '');
      const there = await server.met('', async () => (await alone ? 3000 : 8000)); if (!there && !await alone) { // the card stays until the server is there after all, or it is known what is kept here
        say('no answer'); await Promise.any([server.opensAlone('').then((yes) => { if (!yes) throw 0; server.setLink(false); }), (async () => { while (!await server.greet('')) await new Promise((ok) => timer(ok, 2000)); })()]);
      } else if (!there) server.setLink(false);
      server.connectTo('', ''); w.tried = true; await w.reads();
    })().catch((e) => say(`no home: ${e.message}`));
    start();
  }
  const songs = (p, id) => [1, 2].filter((t) => db.all('files').some(([[o, name], f]) => o === owner(p) && name === `/api/stream/${id}${t}` && f.got === f.size)).map((t) => p.name + id + t);
  const close = () => { win.closed = true; db.closed(win); pressed.clear(); for (const p of people) { p.last.clear(); p.plays.clear(); } };
  let before; const one = () => { const { discs } = win.shelf; return before = (r() < 0.5 && discs.find((d) => d.id === before?.id)) || pick(discs); }; // often the same as just before
  const steps = {
    keep(p) { const d = one(), { keeping } = win; if (keeping.hereIs(d).is !== 'no') return; if (sees(p) && !p.last.has(d.id) && !db.line.some((t) => t.mode === 'readwrite') /* which may be about to remove them */) for (const s of songs(p, d.id)) had.add(s); const press = ++n; p.last.set(d.id, press); p.discs.delete(d.id); win.does(p, `keeps ${d.id}`, () => keeping.keepHere(d), () => { if (p.last.get(d.id) === press) p.discs.set(d.id, true); }); },
    drop(p) { const d = one(), { keeping } = win; if (keeping.hereIs(d).is === 'no') return; had.clear(); p.discs.delete(d.id); p.plays.delete(d.id); const press = ++n; p.last.set(d.id, press); win.does(p, `takes off ${d.id}`, () => keeping.letGo(d), () => { if (p.last.get(d.id) === press && !(p.all > press)) p.discs.set(d.id, false); }); },
    all(p) { const { keeping, kept } = win, on = !kept.settings().auto; const press = p.all = ++n; p.auto = undefined; if (on) for (const [id, yes] of p.discs) if (!yes) p.discs.delete(id); /* they come again */ win.does(p, on ? 'keeps everything' : 'keeps no more', () => keeping.keepAll(on), () => { if (p.all === press) p.auto = on; }); },
    heart(p) { if (!win.server.link.now.up || !win.up || win.asks) return; /* an answer from before it would undo it, on the page as well */ const d = pick(['a', 'b', 'c']); say(`${p.name} puts a heart on ${d}, or takes it away`); p.loved = p.loved.includes(d) ? p.loved.filter((x) => x !== d) : [...p.loved, d]; win.shelf.loved = [...p.loved]; win.shelf.dispatchEvent(new Event('heart')); },
    out(p) { const w = win; if (!w.up || !w.server.link.now.up || w.asks) return; w.leaves = true; forget(p); had.clear(); w.does(p, 'signs out', async () => { await w.server.ask('/api/sign-out', { method: 'POST' }).catch((e) => { if (e.status !== 401) throw e; }); await w.server.letGo(); await w.reads(); w.leaves = false; }); },
    play(p) { const d = one(), at = Math.round(1.8e12 + clock.now); say(`${p.name} plays ${d.id}`); if (p.discs.get(d.id)) p.plays.set(d.id, at); void win.keeping.playedHere(d, at); },
    window(p) { if (!sees(p)) return; const q = people.find((o) => o !== p), given = pass(q); say(`in another window ${p.name} signs out and ${q.name} signs in`); p.tokens.clear(); forget(p); had.clear(); local.set('seedee.server', JSON.stringify({ place: '', passes: { '': given } })); leftBy(q, given.key); win.server.askAgain(); },
    elsewhere(p) { say(`${p.name} is signed out from another device`); p.tokens.clear(); forget(p); had.clear(); win.server.askAgain(); },
    in() { const w = win, p = pick(people); if (!w.up || !w.server.link.now.up) return; w.leaves = true; w.does(p, 'signs in', async () => { w.server.setPass(pass(p)); await w.reads(); w.leaves = false; }); },
    cut() { win.up = !win.up; say(win.up ? 'the network is back' : 'the network is gone'); void win.server.look(); },
    close() { say('it is closed'); close(); open(); },
  };
  const kinds = ['keep', 'keep', 'keep', 'keep', 'drop', 'drop', 'all', 'heart', 'heart', 'play', 'out', 'in', 'in', 'elsewhere', 'window', 'cut', 'close', 'close'];
  if (r() < 0.85) { const given = pass(people[0]); local.set('seedee.server', JSON.stringify({ place: '', passes: { '': given } })); if (r() < 0.6) { leftBy(people[0], given.key); await clock.on(late * 50 + 10); } }
  open(r() < 0.85);
  for (let left = 2 + Math.floor(r() * 8); left--;) {
    await clock.on(pick([0, 1, 20, 100, 400, 700, 1500, 3000, 9000]));
    const kind = pick(kinds), { user } = win;
    if (kind === 'cut' || kind === 'close') steps[kind](); else if (win.there && !win.leaves && (kind === 'in') === !user) steps[kind](user);
  }
  if (!win.up) { close(); open(true); } // it ends with the app open and the server there
  await clock.on(60_000 + late * 200);

  // ---------- what must be true now, whatever happened ----------
  const written = db.all('about').map(([, a]) => a), here = people.find((p) => written.some((a) => a.owner === owner(p))), token = JSON.parse(local.get('seedee.server') ?? '{}').passes?.['']?.token;
  for (const what of pressed) wrong.add(`never ends: ${what}`);
  if (!win.there) wrong.add('the app never opens');
  if (here && !here.tokens.has(token)) wrong.add('somebody who left is still written down');
  for (const name of ['rows', 'files', 'parts']) for (const [[o], v] of db.all(name)) { if (!o) wrong.add(`${name} under nobody’s name`); else if (!written.some((a) => a.owner === o)) wrong.add(`${name} of somebody who left`); else if (v.whose && v.whose !== here.name) wrong.add('a song of somebody else'); }
  const p = win.user;
  if (p?.tokens.has(token)) {
    const a = written.find((o) => o.owner === owner(p)), shelf = JSON.parse(a?.home || '{}'); if (!a) wrong.add('who is here is not written down');
    if (shelf.own?.favourites.join() !== p.loved.join()) wrong.add('the shelf that is written down is an old one');
    if (p.auto !== undefined && a?.auto !== p.auto) wrong.add('the switch isn’t as it was put');
    for (const [id, yes] of p.discs) if (!yes && songs(p, id).length) wrong.add('a disc that was taken off is here'); else if (yes && (songs(p, id).length < 2 || db.all('rows').find(([[o, k]]) => o === owner(p) && k === id)?.[1].want !== 'hand')) wrong.add('a disc that was kept isn’t here'); else if (p.plays.has(id) && !(db.all('rows').find(([[o, k]]) => o === owner(p) && k === id)[1].played >= p.plays.get(id))) wrong.add('a play isn’t noted'); else if (yes && win.keeping.hereIs(win.shelf.discs.find((d) => d.id === id)).is !== 'whole') wrong.add('a disc that is here doesn’t say so');
  }
  close();
  return { wrong: [...wrong], told };
}

// ---------- two things at the same moment ----------
// The same database and app, asked directly. A step of the database takes 10 ms, and its door opens after as much.
const row = { want: 'hand', since: 1, names: [], songs: {} }, ada = { id: '1', since: 's0' }, bea = { id: '2', since: 's1' }, file = { type: 'audio/mp4', size: 9, got: 9, parts: 1 };
async function device(job, { about = [], rows = [], files = [], leaving = [] } = {}) {
  const clock = new Clock(), db = new Database(clock, () => 10), local = new Map([['seedee.server', JSON.stringify({ place: '', passes: {}, leaving })]]), k = JSON.stringify;
  for (const [person, more] of about) db.data.about.set(k(''), { owner: `|${person.id}|${person.since}`, key: 'old', home: 'kept', auto: false, limit: 5e9, ...more });
  for (const [person, id, more] of rows) db.data.rows.set(k([`|${person.id}|${person.since}`, id]), { ...row, ...more }); for (const [person, name, more] of files) db.data.files.set(k([`|${person.id}|${person.since}`, name]), { ...file, ...more });
  const a = app({}, {}, { getItem: (n) => local.get(n), setItem: (n, v) => local.set(n, v) }, db.of({}), () => new Promise(() => {}), (f, ms, ...x) => clock.after(ms, () => f(...x)), (e) => e && clock.drop(e), { now: () => clock.now }, { hidden: false, addEventListener() {} }, () => {}, {}, { now: () => 1.8e12 + clock.now }, { bound: (all) => ({ all }) });
  await job({ ...a, clock, left: () => JSON.parse(local.get('seedee.server')).leaving, there: (name) => db.all(name).map(([[o, id]]) => `${o[1]} ${id}`).sort(), written: () => db.all('about').map(([, w]) => w) });
}
const moments = {
  'what is kept is looked up twice, and a disc is kept after the first time': [async ({ kept, clock }) => {
    void kept.homeKept('', 'old'); await clock.on(25); void kept.homeKept('', 'old'); while (!kept.rows.has('a')) await clock.on(1);
    void kept.putRow('b', row); await clock.on(300); assert.deepEqual([...kept.rows.keys()].sort(), ['a', 'b']);
  }, { about: [[ada]], rows: [[ada, 'a']] }],
  'what was pressed before it was known comes first': [async ({ kept, clock }) => {
    void kept.homeKept('', 'old'); void kept.meet('', ada, 'old'); void kept.putRow('b', { ...row, since: 1 }); while (!kept.rows.has('a')) await clock.on(1);
    void kept.putRow('b', { since: 2 }); await clock.on(300); assert.equal(kept.rows.get('b').since, 2);
  }, { about: [[ada]], rows: [[ada, 'a']] }],
  'somebody signs out while their things are looked up': [async ({ kept, clock }) => {
    void kept.homeKept('', 'old'); await clock.on(25); void kept.removeAccount('', () => undefined); await clock.on(300); assert.equal(kept.rows.size, 0);
  }, { about: [[ada]], rows: [[ada, 'a']] }],
  'somebody else turns out to be here while the things of the one before are looked up': [async ({ kept, clock }) => {
    void kept.homeKept('', 'old'); await clock.on(25); void kept.meet('', bea, 'new').catch(() => {}); let seen = 0; for (let i = 0; i < 300; i++) { await clock.on(1); seen ||= kept.rows.size; } assert.equal(seen, 0);
  }, { about: [[ada]], rows: [[ada, 'a']] }],
  'somebody signs in while the things of the one before are being removed': [async ({ kept, clock, written, there }) => {
    void kept.removeAccount('', () => 'new'); void kept.meet('', ada, 'new'); await clock.on(300); assert.deepEqual([written().map((a) => a.key), there('rows'), kept.rows.size], [['new'], [], 0]);
  }, { about: [[ada]], rows: [[ada, 'a']] }],
  'somebody leaves while the things of the one before are still being removed': [async ({ server, clock, left }) => {
    server.connectTo('', ''); await clock.on(35); server.setPass({ token: 'b', key: 'b' }); void server.letGo(); await clock.on(35); assert.deepEqual(left(), ['']); await clock.on(300); assert.deepEqual(left(), []);
  }, { about: [[ada]], leaving: [''] }],
  'the one before is still being tidied up after when somebody else comes who has the same disc': [async ({ kept, keeping, server, clock, there }) => {
    server.connectTo('x', 'x'); void kept.meet('', ada, 'old'); await clock.on(200); keeping.followKept(Object.assign(new EventTarget(), { discs: [], loved: [], version: 0 })); await clock.on(5); void kept.meet('', bea, 'new'); await clock.on(900); assert.deepEqual(there('rows'), ['2 b']);
  }, { about: [[ada]], rows: [[ada, 'a'], [ada, 'b'], [bea, 'b']] }],
  'a song comes that was asked for before somebody else was here and gone again': [async ({ kept, clock, there }) => {
    void kept.meet('', ada, 'old'); await clock.on(200); let answer; void kept.keepFile('song', () => new Promise((ok) => { answer = ok; })).catch(() => {}); await clock.on(100); void kept.meet('', bea, 'new'); await clock.on(200); void kept.meet('', ada, 'newer'); await clock.on(200);
    answer({ status: 200, headers: { get: () => 'audio/mp4' }, blob: async () => ({ whose: 'Ada', size: 9 }) }); await clock.on(200); assert.deepEqual([kept.isKept('song'), there('files')], [false, []]);
  }, { about: [[ada]] }],
  'a song turns out to be another file when somebody else is here who has it': [async ({ kept, clock, there }) => {
    void kept.meet('', ada, 'old'); await clock.on(200); let answer; void kept.keepFile('song', () => new Promise((ok) => { answer = ok; })).catch(() => {}); await clock.on(100); void kept.meet('', bea, 'new'); await clock.on(200);
    answer({ status: 206, headers: { get: (h) => (h === 'content-type' ? 'audio/webm' : 'bytes 4-7/8') }, body: { cancel: async () => {} } }); await clock.on(200); assert.deepEqual([kept.isKept('song'), there('files')], [true, ['2 song']]);
  }, { about: [[ada]], files: [[ada, 'song', { got: 4 }], [bea, 'song']] }],
};
for (const [name, [job, there]] of Object.entries(moments)) test(name, () => device(job, there));

const HOW_MANY = Number(process.env.ORDERS ?? 1000), FIRST = Number(process.env.FIRST ?? 0), RARE = [40870, 61413]; // two in which somebody is back before an answer from before they left, which hardly ever happens
for (const late of [0, 5, 50, 800]) test(`whatever happens in whatever order, nobody loses what they kept or leaves something behind (the database takes ${late} ms a step)`, async () => {
  const bad = new Map();
  for (const seed of [...Array(HOW_MANY).keys().map((n) => FIRST + n), ...RARE]) { const { wrong, told } = await order(seed, late); for (const w of wrong) { const b = bad.get(w) ?? { times: 0, told }; b.times++; if (told.length <= b.told.length) Object.assign(b, { told, seed }); bad.set(w, b); } }
  assert.equal(bad.size, 0, [...bad].map(([w, { times, seed, told }]) => `${w} (${times} of ${HOW_MANY}), such as in order ${seed}:\n  ${told.join('\n  ')}`).join('\n'));
});
