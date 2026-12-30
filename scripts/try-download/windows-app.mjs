// The installed Windows app, used through its own window the way somebody new would, and what only Windows can get
// wrong on the way: a console window, a server that can't be unpacked or is left running, keys taken from typing, a
// window that is away or small, installing over it while it runs, and uninstalling.
//   node windows-app.mjs <setup.exe> <stand-in yt-dlp.exe> <shots>
// GitHub's runners do everything as an administrator, whose web view takes nothing from the environment. So either the
// app is started here without those rights (AS=user), as people start it, or the computer's own setting for the web
// view tells it to be driven (AS=admin).
// It moves this user's app data and music folders for as long as it runs, to a place with a space and other
// letters in its name, so it is for a computer that is thrown away afterwards, such as GitHub's.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import readline from 'node:readline';

const { chromium } = createRequire(path.resolve(import.meta.dirname, '../../app/package.json'))('playwright-core');
const [setup, standIn, shots] = process.argv.slice(2).map((p) => path.resolve(p));
const ID = 'io.github.kcybe.seedee', PORT = 9333;
const root = path.join(process.env.SystemDrive + '\\', 'seedee try', 'Zoë Ωλ 試 (test)');
const local = path.join(root, 'Local'), music = path.join(root, 'Music');
const data = path.join(local, ID), installed = path.join(local, 'Seedee'), app = path.join(installed, 'seedee.exe');
fs.mkdirSync(shots, { recursive: true }); process.env.SHOTS = shots;
const asUser = process.env.AS === 'user';
// there is no graphics card here, so the web view is asked to move as little as some people ask it to
const DRIVEN = `--remote-debugging-port=${PORT} --force-prefers-reduced-motion`;

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function until(what, job, ms = 60_000) {
  let last;
  for (const end = Date.now() + ms; Date.now() < end; await wait(250)) try { const v = await job(); if (v) return v; } catch (e) { if (e.final) throw e; last = e; }
  throw new Error(`Waited ${ms / 1000} s for ${what}.${last ? ` ${last.message.split('\n')[0]}` : ''}`);
}

const within = (ms, what, job) => new Promise((ok, no) => {
  const late = setTimeout(() => no(new Error(`No end to ${what} after ${ms / 1000} s`)), ms);
  job.then(ok, no).finally(() => clearTimeout(late));
});

// ---------- asking Windows ----------
const script = path.join(import.meta.dirname, 'win.ps1');
const powershell = (...args) => spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, ...args], { stdio: ['pipe', 'pipe', 'inherit'] });
const helper = powershell(), answers = readline.createInterface({ input: helper.stdout })[Symbol.asyncIterator]();
let queue = Promise.resolve();
const win = (what, more = {}) => (queue = queue.catch(() => {}).then(async () => {
  helper.stdin.write(`${JSON.stringify({ do: what, ...more })}\n`);
  const { ok, value, error } = JSON.parse((await within(120_000, `an answer to “${what}”`, answers.next())).value);
  if (!ok) throw new Error(`${what}: ${error}`);
  return value;
}));
// another one, for what goes on meanwhile
async function beside(...args) {
  const child = powershell(...args), lines = [];
  const rl = readline.createInterface({ input: child.stdout });
  await new Promise((ok, no) => { rl.on('line', (l) => { lines.push(l); ok(); }); child.on('exit', () => no(new Error(`win.ps1 ${args[0]} ended`))); });
  return { child, lines };
}

async function processes() {
  const all = await win('procs');
  return {
    all,
    app: all.filter((p) => p.name === 'seedee.exe'),
    server: all.filter((p) => p.name === 'node.exe' && /bin[\\/]server\.js/.test(p.cmd ?? '')),
    fetching: all.filter((p) => p.name === 'yt-dlp.exe'),
  };
}
async function nothingLeft(after, ms = 15_000) {
  let now;
  await until('everything to stop', async () => { now = await processes(); return !now.app.length && !now.server.length && !now.fetching.length; }, ms).catch(() => {
    const left = [...now.app, ...now.server, ...now.fetching].map((p) => `${p.name} ${p.pid} (${(p.cmd ?? '').slice(-60)})`);
    throw new Error(`Left running after ${after}: ${left.join(', ')}`);
  });
}
async function killAll() {
  const { app: a, server, fetching } = await processes();
  for (const p of [...a, ...server, ...fetching]) await win('kill', { pid: p.pid }).catch(() => {});
}
/** The app’s own window, shown or not. */
async function frame() {
  const pids = (await processes()).app.map((p) => p.pid);
  return pids.length ? (await win('windows', { hidden: true })).find((w) => pids.includes(w.pid) && w.title === 'Seedee') : undefined;
}
const closeIt = async () => win('close', { hwnd: (await frame()).hwnd });
const gone = () => until('the window to go', async () => !(await frame())?.visible, 20_000);
const shown = () => until('the window to be there', async () => (await frame())?.visible, 30_000);

// ---------- the app ----------
let page, browser, failed = 0, said = [];
const env = () => ({
  ...process.env,
  WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: DRIVEN,
  // nothing may be asked of outside services: the server's own requests go to a proxy where nobody listens
  // the stand-in is found beside the collection, as a fetched yt-dlp is
  YTDLP_PATH: undefined,
  SEEDEE_DOWNLOADS: '0', NODE_USE_ENV_PROXY: '1', HTTP_PROXY: 'http://127.0.0.1:9', HTTPS_PROXY: 'http://127.0.0.1:9', NO_PROXY: '127.0.0.1,localhost',
});
/** Starts the app as somebody would, with this environment. */
const start_ = (file, args = []) => asUser
  ? win('limited', { file, args: args.join(' '), env: { ...env(), YTDLP_PATH: null } })
  : spawn(file, args, { env: env(), detached: true, stdio: 'ignore' }).unref();
const launch = () => start_(app);
const HEARD = `if (!window.__heard) {
  const all = window.__heard = [], play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) { if (!all.includes(this)) all.push(this); return play.apply(this, a); };
}`;
async function attach() {
  await browser?.close().catch(() => {});
  browser = await until('the web view', () => chromium.connectOverCDP(`http://127.0.0.1:${PORT}`), 90_000);
  page = await until('the app’s page', () => browser.contexts()[0].pages().find((p) => p.url().startsWith('http://tauri.localhost')), 30_000);
  page.setDefaultTimeout(60_000);
  // a finished app has no hook for tests: the audio element is found by what it is asked to do
  await page.addInitScript(HEARD); await page.evaluate(HEARD);
  said = [];
  page.on('pageerror', (e) => said.push(`error on the page: ${e.message}`));
  page.on('requestfailed', (r) => { if (r.url().includes('/api/')) said.push(`${new URL(r.url()).pathname} came to nothing: ${r.failure()?.errorText}`); });
}
const inRoom = () => page.waitForFunction(() => ['browse', 'playing'].includes(document.body.dataset.view), null, { timeout: 180_000 });
async function start() { await launch(); await attach(); await inRoom(); }
const state = () => page.evaluate(() => {
  const all = window.__heard.filter((e) => e.src && !e.src.startsWith('data:')), el = all.find((e) => !e.paused) ?? all[0];
  const says = (id) => document.querySelector(id)?.textContent ?? '';
  return { playing: !!el && !el.paused, time: el?.currentTime ?? 0, src: el?.src ?? '', title: says('#t-title'), note: says('#t-note') };
});
const title = async () => { const a = await state(); return a.playing ? a.title : null; };
async function sounding(what = 'the song to play', ms = 120_000) {
  await until(what, async () => { const a = await state(); if (!a.playing || a.time < 0.2) throw new Error(JSON.stringify(a)); await wait(700); return (await state()).time > a.time; }, ms);
}
const paused = () => until('it to pause', async () => !(await state()).playing, 20_000);
const signedIn = () => page.getByRole('button', { name: 'Your account, Ada' }).waitFor();
async function onShelf() {
  await toShelf(); await collection();
  await page.locator('a.tile').first().waitFor();
  return page.locator('a.tile strong').allTextContents();
}
async function toShelf() {
  for (let i = 0; i < 6 && (await page.evaluate(() => !!document.querySelector('dialog[open]') || document.body.dataset.view === 'playing')); i++) { await page.keyboard.press('Escape'); await wait(800); }
}
async function collection() {
  await page.getByRole('navigation').getByRole('link', { name: 'Collection', exact: true }).first().click();
}
async function playDisc(name = 'Sine waves') {
  await toShelf();
  await collection();
  await page.locator('a.tile', { hasText: name }).first().click();
  await page.locator('article').getByRole('button', { name: /^(Play disc|Go on)/ }).click(); // the second once it was left in the middle
  await page.waitForFunction(() => document.body.dataset.view === 'playing', null, { timeout: 180_000 });
  await until(`a song of ${name} to play`, async () => (await state()).playing, 120_000);
  await sounding();
}
async function settingsPage() {
  await toShelf();
  await page.getByRole('button', { name: 'Your account, Ada' }).first().click(); await page.getByRole('menuitem', { name: 'Settings' }).click();
  await page.getByRole('switch', { name: 'Keep playing when the window is closed' }).waitFor();
}
const switchTo = async (name, on) => {
  const it = page.getByRole('switch', { name });
  if ((await it.isChecked()) !== on) await it.click();
  await until(`${name} to be ${on ? 'on' : 'off'}`, async () => (await it.isChecked()) === on, 10_000);
};
const shot = async (name) => {
  await win('screen', { file: path.join(shots, `${name}.png`) }).catch(() => {});
  await page?.screenshot({ path: path.join(shots, `${name}-page.png`), timeout: 20_000 }).catch(() => {});
};

async function check(what, job) {
  const from = Date.now();
  try {
    await within(360_000, 'it', job());
    console.log(`ok   ${what} (${Math.round((Date.now() - from) / 1000)} s)`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${what}: ${e.message.split('\n').slice(0, 14).join(' ')}`);
    for (const line of said.slice(-6)) console.log(`     ${line}`);
    await shot(`failed-${failed}`);
  }
}

// ---------- songs, made here ----------
function tone(tags, hz, seconds = 120, rate = 8000) {
  const chunk = (id, body) => { const head = Buffer.alloc(8); head.write(id); head.writeUInt32LE(body.length, 4); return Buffer.concat([head, body, Buffer.alloc(body.length % 2)]); };
  const format = Buffer.alloc(16), sound = Buffer.alloc(seconds * rate * 4);
  [1, 2].forEach((v, i) => format.writeUInt16LE(v, i * 2)); format.writeUInt32LE(rate, 4); format.writeUInt32LE(rate * 4, 8); format.writeUInt16LE(4, 12); format.writeUInt16LE(16, 14);
  for (let i = 0; i < seconds * rate; i++) { const v = Math.round(Math.sin((i * 2 * Math.PI * hz) / rate) * 3000); sound.writeInt16LE(v, i * 4); sound.writeInt16LE(v, i * 4 + 2); }
  const info = Object.entries({ INAM: tags.title, IART: tags.artist, IPRD: tags.album, ITRK: String(tags.no ?? 1), ICRD: '2020' }).map(([id, text]) => chunk(id, Buffer.from(`${text}\0`)));
  return chunk('RIFF', Buffer.concat([Buffer.from('WAVE'), chunk('fmt ', format), chunk('LIST', Buffer.concat([Buffer.from('INFO'), ...info])), chunk('data', sound)]));
}
const songs = path.join(root, 'to add');
const OWN = ['Low A', 'Middle C', 'High E'].map((title, i) => ({ title, artist: 'The Test Tones', album: 'Sine waves', no: i + 1 }));
// names that Windows doesn't take as they are
const AWKWARD = [
  { title: 'CON', artist: 'AUX', album: 'NUL' },
  { title: 'What? A: "Title" <with> *stars* | bars', artist: 'AC/DC.', album: 'Trailing dots...' },
  { title: 'Żółć i 音楽', artist: 'Zoë Ω', album: 'com1.lpt1' },
];

// ---------- what Windows is set to, for as long as this runs ----------
const FOLDERS = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders';
const reg = (...args) => execFileSync('reg', args, { encoding: 'utf8' });
const set = (key, name, type, value) => reg('add', key, '/v', name, '/t', type, '/d', value, '/f');
function moveFolders() {
  set(FOLDERS, 'Local AppData', 'REG_EXPAND_SZ', local);
  set(FOLDERS, 'My Music', 'REG_EXPAND_SZ', music);
  set('HKLM\\SYSTEM\\CurrentControlSet\\Control\\FileSystem', 'LongPathsEnabled', 'REG_DWORD', '0'); // as on most computers
  // what a script with an administrator's rights made here is also the ordinary user's to change
  execFileSync('icacls', [root, '/grant', `${process.env.USERNAME}:(OI)(CI)F`, '/T', '/Q']);
}
const POLICY = 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments';
function putFoldersBack() {
  set(FOLDERS, 'Local AppData', 'REG_EXPAND_SZ', '%USERPROFILE%\\AppData\\Local');
  set(FOLDERS, 'My Music', 'REG_EXPAND_SZ', '%USERPROFILE%\\Music');
  if (!asUser) try { reg('delete', POLICY, '/v', 'seedee.exe', '/f'); } catch { /* it was never set */ }
}
async function install(file) {
  if (!asUser) return execFileSync(file, ['/S'], { env: env(), timeout: 600_000 });
  const { pid } = await start_(file, ['/S']);
  await until('the installer to finish', async () => !(await win('procs')).some((p) => p.pid === pid), 600_000);
}
async function uninstall(at, ...args) {
  execFileSync(path.join(at, 'uninstall.exe'), ['/S', ...args], { timeout: 300_000 });
  await until('the program to be gone', () => !fs.existsSync(path.join(at, 'seedee.exe')) && !fs.existsSync(path.join(at, 'uninstall.exe')), 120_000);
  await wait(3000); // it goes on a little after the last file
}
/** What Windows itself has to say about an app that didn’t come up. */
const powershellSays = (command) => { try { return execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' }).trim(); } catch (e) { return e.message.split('\n')[0]; } };
const songsOnDisk = () => fs.readdirSync(path.join(music, 'Seedee'), { recursive: true }).filter((f) => f.endsWith('.wav')).sort();

// ---------- the run ----------
let watcher, already = [];
const seen = path.join(shots, 'windows-seen.jsonl');
const windowsSeen = () => (fs.existsSync(seen) ? fs.readFileSync(seen, 'utf8').replaceAll('\uFEFF', '').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const CONSOLE = (w) => /^(ConsoleWindowClass|CASCADIA_HOSTING_WINDOW_CLASS|PseudoConsoleWindow)$/.test(w.cls) || /^(node|yt-dlp|cmd|conhost|OpenConsole|WindowsTerminal|ffmpeg|powershell|pwsh)$/i.test(w.name ?? '');

try {
  // the one the walk before this installed, and what it kept
  const before = path.join(process.env.LOCALAPPDATA, 'Seedee');
  if (fs.existsSync(path.join(before, 'uninstall.exe'))) await uninstall(before, '/DELETEAPPDATA');
  fs.rmSync(root, { recursive: true, force: true });
  for (const d of [local, music, songs]) fs.mkdirSync(d, { recursive: true });
  [...OWN, ...AWKWARD].forEach((t, i) => fs.writeFileSync(path.join(songs, `${i + 1}.wav`), tone(t, 330 + i * 50)));
  moveFolders();

  watcher = await beside('watch', seen);
  await check('a console window that is opened is noticed', async () => {
    spawn('cmd', ['/c', 'ping -n 4 127.0.0.1 >nul'], { detached: true, stdio: 'ignore' }).unref();
    await until('it to be seen', () => windowsSeen().some(CONSOLE), 20_000);
    await wait(5000);
  });
  fs.writeFileSync(seen, '');
  // the computer may have terminals of its own open, which aren’t the app’s
  already = (await win('windows')).filter(CONSOLE);
  console.log(`     terminals open before the app is installed: ${already.map((w) => `${w.name} “${w.title}”`).join(', ') || 'none'}`);

  await check('installs for this user, into a folder with a space and other letters', async () => {
    await install(setup);
    assert.ok(fs.existsSync(app), `nothing at ${app}`);
  });

  await check('the installed app comes up when it is started', async () => {
    console.log(`     WebView2 ${powershellSays("(Get-ItemProperty 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate\\Clients\\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}').pv")}`);
    const from = new Date().toISOString();
    await launch();
    try {
      await until('its window', async () => (await frame())?.visible, 60_000);
      await wait(8000); await win('screen', { file: path.join(shots, 'first-start.png') });
      const { app: [one] } = await processes();
      assert.ok(one, 'it has ended again');
      const { level } = await win('integrity', { pid: one.pid });
      console.log(`     it runs ${level > 8192 ? 'with an administrator’s rights' : 'as an ordinary program'} (integrity ${level})`);
      assert.equal(level > 8192, !asUser);
    } catch (e) {
      console.log(powershellSays(`Get-WinEvent -FilterHashtable @{LogName='Application'; Level=1,2; StartTime=[datetime]'${from}'} | Select-Object -First 5 | Format-List ProviderName, Message | Out-String`));
      throw e;
    } finally { await killAll(); await nothingLeft('killing it'); }
  });

  // a virus scanner reads what was just written; the server is moved into its place only then
  await check('first start: the server is unpacked, also while its files are held open, and runs', async () => {
    fs.mkdirSync(path.join(data, 'server'), { recursive: true });
    const holder = await beside('hold', path.join(data, 'server', 'new'));
    try {
      if (!asUser) set(POLICY, 'seedee.exe', 'REG_SZ', DRIVEN);
      await launch(); await attach();
      await page.getByRole('button', { name: /On this computer/ }).click();
      await until('the room, after setting up', async () => {
        const alert = await page.evaluate(() => (document.body.innerText.match(/Could not [^\n]*/) ?? [])[0] ?? null);
        if (alert) throw Object.assign(new Error(`The app says: ${alert}`), { final: true });
        return page.evaluate(() => ['browse', 'playing'].includes(document.body.dataset.view));
      }, 240_000);
    } finally { console.log(`     the files of the new server: ${holder.lines.join(', ')}`); holder.child.kill(); }
    assert.ok(holder.lines.includes('held'), 'they were never held, so nothing was shown');
    const { server } = await processes();
    assert.equal(server.length, 1, `${server.length} servers`);
    assert.ok(server[0].path.startsWith(path.join(data, 'server')), server[0].path);
  });

  await check('an account is made and songs are added, also with names Windows can’t take', async () => {
    await page.getByRole('link', { name: 'Sign in', exact: true }).click();
    const heading = page.getByRole('heading', { name: 'Create an account' });
    await heading.or(page.getByRole('link', { name: 'Create an account' })).first().waitFor();
    if (!(await heading.isVisible())) await page.getByRole('link', { name: 'Create an account' }).click();
    await page.getByLabel('Name').fill('Ada'); await page.getByLabel('Email').fill('ada@example.com'); await page.getByLabel('Password').fill('a tone for testing');
    await page.getByRole('button', { name: 'Create account' }).click();
    await signedIn(); await inRoom();
    await collection();
    await page.getByLabel('Music files').setInputFiles([...OWN, ...AWKWARD].map((_, i) => path.join(songs, `${i + 1}.wav`)));
    await until('every song to be on disk', () => songsOnDisk().length === OWN.length + AWKWARD.length, 120_000);
    console.log(songsOnDisk().map((f) => `     ${f}`).join('\n'));
    for (const name of ['Sine waves', 'NUL', 'Trailing dots...', 'com1.lpt1']) await page.locator('a.tile', { hasText: name }).first().waitFor();
  });

  await check('a disc plays, and so does every song with an awkward name', async () => {
    for (const t of [...AWKWARD, OWN[0]]) {
      await playDisc(t.album);
      const a = await state();
      assert.equal(a.note, '', `${t.album}: ${a.note}`);
      console.log(`     “${a.title}” plays, at ${a.time.toFixed(1)} s`);
    }
    await shot('playing');
  });

  await check('no console window while yt-dlp is at work, nor at any time until now', async () => {
    const tools = path.join(data, 'home', 'Tools');
    fs.mkdirSync(tools, { recursive: true }); fs.copyFileSync(standIn, path.join(tools, 'yt-dlp.exe')); fs.writeFileSync(path.join(tools, 'hold'), '8');
    fs.rmSync(path.join(tools, 'asked'), { force: true });
    const { src } = await state();
    void page.evaluate((url) => fetch(url).then((r) => r.status, () => 0), src.replace(/stream\/[^?]+/, 'stream/standinsong')).catch(() => {});
    await until('the stand-in to be asked', () => fs.existsSync(path.join(tools, 'asked')), 90_000);
    const { fetching } = await processes();
    assert.ok(fetching.length >= 2, `${fetching.length} of yt-dlp and its own program are running`);
    const open = (await win('windows')).filter(CONSOLE).filter((w) => !already.some((a) => a.hwnd === w.hwnd));
    assert.deepEqual(open.map((w) => `${w.name} ${w.cls} ${w.title}`), [], 'console windows are open');
    assert.deepEqual(windowsSeen().filter(CONSOLE).map((w) => `${w.name} ${w.cls} ${w.title}`), [], 'console windows were shown');
    await until('the stand-in to finish', async () => !(await processes()).fetching.length, 120_000);
    console.log(`     windows shown since the start: ${[...new Set(windowsSeen().map((w) => `${w.name}:${w.cls}`))].join(', ')}`);
  });

  await check('the shortcuts work while another program is in front', async () => {
    await settingsPage(); await switchTo('Shortcuts everywhere on this computer', true);
    const note = await until('the note that names them', async () => (await page.getByRole('status').filter({ hasText: 'plays or pauses' }).textContent()).trim(), 20_000);
    console.log(`     ${note}`);
    // the two sizes changed screens are looked at in
    const size = await page.context().newCDPSession(page);
    for (const [width, height] of [[1280, 820], [390, 844]]) {
      await size.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await page.getByRole('switch', { name: 'Shortcuts everywhere on this computer' }).scrollIntoViewIfNeeded();
      await wait(800); await page.screenshot({ path: path.join(shots, `shortcuts-${width}.png`) });
    }
    await size.send('Emulation.clearDeviceMetricsOverride');
    const names = { Ctrl: 0x11, Alt: 0x12, Shift: 0x10, Win: 0x5b };
    const held = note.match(/((?:(?:Ctrl|Alt|Shift|Win)\+)+)[A-Z]/)[1].split('+').filter(Boolean).map((k) => names[k]);
    await sounding();
    // the other program is a text box, which should get none of it
    const press = async (letter) => assert.equal((await win('type', { layout: '00000409', keys: [...held, letter.charCodeAt(0)] })).text, '');
    await press('P'); await paused();
    await press('P'); await sounding();
    const was = (await state()).title;
    await press('N'); await until('the next song', async () => (await title()) && (await title()) !== was, 30_000);
    // some seconds into a song, back starts it over, and pressed again soon it goes to the one before
    await press('B');
    if ((await title()) !== was) await win('keys', { keys: [...held, 'B'.charCodeAt(0)] });
    await until('the song before', async () => (await title()) === was, 30_000);
  });

  // AltGr is Ctrl+Alt to Windows, so a shortcut with those can take a letter out of what somebody types
  for (const [layout, name, key, letter] of [['00000415', 'Polish', 'N', 'Ń'], ['00020409', 'US International', 'N', 'Ñ'], ['00020409', 'US International', 'P', 'Ö']]) {
    await check(`with the shortcuts on, AltGr+Shift+${key} types ${letter} on a ${name} keyboard and does nothing else`, async () => {
      await sounding(); const was = (await state()).title;
      const { text } = await win('type', { layout, keys: [0xa2, 0xa5, 0xa0, key.charCodeAt(0)] });
      await wait(1500);
      const now = await state();
      assert.equal(text, letter, `typed “${text}”`);
      assert.deepEqual([now.title, now.playing], [was, true], 'the music was changed');
    });
  }

  await check('a page that gets no turn for a while doesn’t take its server for gone', async () => {
    await toShelf(); await wait(2000);
    let asked = 0;
    const count = (r) => { if (new URL(r.url()).pathname === '/api/server') asked++; };
    page.on('request', count);
    await page.evaluate(() => {
      dispatchEvent(new Event('online')); // it looks whether the server is there
      const from = performance.now(); while (performance.now() - from < 8000); // and can’t hear the answer for a while
    });
    await wait(6000); // having taken it for gone, it would ask again
    page.off('request', count);
    assert.equal(asked, 1, `it asked ${asked} times`);
  });

  // ---------- the window away, and small ----------
  const KEEP = 'Keep playing when the window is closed';
  await check('closed with the switch on, it goes on playing, and a second start brings the window back', async () => {
    const ids = async () => { const p = await processes(); return [p.app.map((x) => x.pid), p.server.map((x) => x.pid)]; };
    await settingsPage(); await switchTo(KEEP, true);
    await playDisc(); await closeIt(); await gone();
    const was = await ids(), a = await state(); await wait(5000);
    const b = await state();
    assert.ok(b.playing && (b.time > a.time + 2 || b.title !== a.title), `the music stands still: ${a.time} then ${b.time}`);
    await launch(); await shown();
    await wait(5000);
    assert.deepEqual(await ids(), was, 'there is a second app or server');
    await sounding();
  });

  await check('the small window is small, on top and on the screen, and gives the big one back', async () => {
    await playDisc();
    const big = await frame();
    await page.getByRole('button', { name: 'Mini player' }).click();
    const small = await until('a small window', async () => { const w = await frame(); return w.w < 600 && w; }, 20_000);
    await wait(1500); await win('screen', { file: path.join(shots, 'mini.png') });
    const area = await win('area');
    console.log(`     ${small.w}×${small.h} at ${small.x},${small.y} of ${area.w}×${area.h}`);
    assert.ok(small.topmost && small.above < 15 && small.h < 260, `it is not a small window on top without a title bar: ${JSON.stringify(small)}`);
    assert.ok(small.x >= area.x && small.y >= area.y && small.x + small.w <= area.x + area.w && small.y + small.h <= area.y + area.h, `it is off the screen: ${JSON.stringify(small)}`);
    const mini = page.locator('#mini-player');
    await mini.getByRole('button', { name: 'Pause' }).click(); await paused();
    await mini.getByRole('button', { name: 'Play' }).click(); await sounding();
    await mini.getByRole('button', { name: 'Full window' }).click();
    const again = await until('the big window', async () => { const w = await frame(); return w.w > 600 && w; }, 20_000);
    assert.ok(!again.topmost && again.above > 20 && Math.abs(again.w - big.w) < 20 && Math.abs(again.h - big.h) < 20, `${JSON.stringify(big)} became ${JSON.stringify(again)}`);
  });

  // ---------- closing, and opening again ----------
  // a stand-in yt-dlp that is still at work, with its own program, when the app goes
  const whileFetching = async (id) => {
    const tools = path.join(data, 'home', 'Tools');
    fs.writeFileSync(path.join(tools, 'hold'), '40'); fs.rmSync(path.join(tools, 'asked'), { force: true });
    const { src } = await state();
    void page.evaluate((url) => fetch(url).then((r) => r.status, () => 0), src.replace(/stream\/[^?]+/, `stream/${id}`)).catch(() => {});
    await until('the stand-in to be asked', () => fs.existsSync(path.join(tools, 'asked')), 90_000);
    assert.ok((await processes()).fetching.length >= 2);
  };
  await check('closed while yt-dlp is at work, nothing is left running', async () => {
    await settingsPage(); await switchTo(KEEP, false);
    await whileFetching('standinslow');
    await closeIt();
    await nothingLeft('closing the window');
  });

  await check('opened again, the account and the discs are there, and they play', async () => {
    await killAll(); await start(); await signedIn();
    const there = await onShelf();
    for (const name of ['Sine waves', 'NUL']) assert.ok(there.includes(name), `${name} is not on the shelf, which has ${there.join(', ')}`);
    await playDisc(); await shot('again');
    await closeIt();
    await nothingLeft('closing the window');
  });

  await check('killed as from Task Manager while yt-dlp is at work, nothing is left running', async () => {
    await start(); await signedIn(); await playDisc();
    await whileFetching('standinkill');
    await win('kill', { pid: (await processes()).app[0].pid });
    await nothingLeft('killing the app');
  });

  // how a newer version arrives: somebody runs its installer, and the old one may well be playing in the tray
  await check('installed over itself while it plays with the window closed, it is closed, and everything is there afterwards', async () => {
    await start(); await signedIn();
    await settingsPage(); await switchTo(KEEP, true);
    await playDisc(); await wait(5000); // the web view writes the switch down a moment later
    await closeIt(); await gone();
    const had = songsOnDisk();
    await install(setup); // without its pages, which close the app without asking
    await nothingLeft('the installer');
    await start(); await signedIn();
    const there = await onShelf();
    for (const name of ['Sine waves', 'NUL']) assert.ok(there.includes(name), `${name} is not on the shelf`);
    assert.deepEqual(songsOnDisk(), had, 'the music is not what it was');
    await settingsPage();
    assert.ok(await page.getByRole('switch', { name: KEEP }).isChecked(), `“${KEEP}” is off`);
    await playDisc();
  });

  await check('uninstalling takes the unpacked server away, and leaves the collection and the music', async () => {
    await killAll(); await nothingLeft('killing it');
    const had = songsOnDisk();
    await uninstall(installed);
    // the server goes after the program
    await until('the unpacked server to be gone', () => !fs.existsSync(path.join(data, 'server')), 120_000);
    assert.ok(fs.readdirSync(path.join(data, 'home')).length, 'the collection is gone');
    assert.deepEqual(songsOnDisk(), had, 'music is gone');
  });
} finally {
  await killAll().catch(() => {});
  const log = path.join(data, 'home', 'server.log');
  if (fs.existsSync(log)) fs.copyFileSync(log, path.join(shots, 'server.log'));
  putFoldersBack();
  watcher?.child.kill(); helper.stdin.end();
  await browser?.close().catch(() => {});
}
console.log(failed ? `${failed} of these did not work. Pictures in ${shots}` : 'All of it works.');
process.exit(failed ? 1 : 0);
