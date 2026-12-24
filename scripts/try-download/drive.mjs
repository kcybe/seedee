// Uses the installed app the way somebody new would, through WebDriver on the real window (Linux and Windows; the
// Mac has no WebDriver for its web view, see mac.swift). On port 4444 there has to be tauri-driver on Linux, which
// starts the app, and msedgedriver on Windows, which attaches to the app this starts (windows.ps1 lets it).
//   node drive.mjs first <app> <tones> <shots>    choose this computer, make an account, add files, play, close
//   node drive.mjs again <app> <tones> <shots>    open once more: the account and the disc are still there, close
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [run, application, tones, shots] = process.argv.slice(2), windows = process.platform === 'win32';
const data = windows ? path.join(process.env.LOCALAPPDATA, 'io.github.kcybe.seedee') : path.join(process.env.HOME, '.local/share/io.github.kcybe.seedee');
fs.mkdirSync(shots, { recursive: true });

async function ask(method, to, body) {
  const r = await fetch(`http://127.0.0.1:4444${to}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
  const { value } = await r.json();
  if (!r.ok) throw new Error(`${method} ${to}: ${value?.error}: ${value?.message}`);
  return value;
}
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function until(what, job, ms = 60_000) {
  let last;
  for (const end = Date.now() + ms; Date.now() < end; await wait(250)) try { const v = await job(); if (v) return v; } catch (e) { last = e; }
  throw new Error(`Waited ${ms / 1000} s for ${what}.${last ? ` ${last.message}` : ''}`);
}

let session;
const at = (to) => `/session/${session}${to}`;
const js = (script, ...args) => ask('POST', at('/execute/sync'), { script, args });
const element = async (using, value) => Object.values(await ask('POST', at('/element'), { using, value }))[0];
const find = (xpath) => until(xpath, () => element('xpath', xpath));
const click = async (xpath) => until(`a click on ${xpath}`, async () => { await ask('POST', at(`/element/${await find(xpath)}/click`), {}); return true; }, 20_000);
const type = async (xpath, text) => ask('POST', at(`/element/${await find(xpath)}/value`), { text });
const shot = async (name) => fs.writeFileSync(path.join(shots, `${run}-${name}.png`), Buffer.from(await ask('GET', at('/screenshot')), 'base64'));
const room = () => until('the room', () => js('return document.body.dataset.view === "browse"'), 120_000);

/** Every process of this app: the window and the server it started. */
function running() {
  const list = windows
    ? execFileSync('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.Name) $($_.ExecutablePath) $($_.CommandLine)" }'], { encoding: 'utf8' })
    : execFileSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf8' });
  const lines = list.split('\n');
  return { app: lines.filter((l) => (windows ? /^\d+ seedee\.exe /i : /^\s*\d+ (\S*\/)?seedee( |$)/).test(l)), server: lines.filter((l) => l.includes('bin/server.js') && !l.includes('drive.mjs')) };
}
function packedServer() {
  const [one, ...more] = running().server;
  if (!one || more.length) throw new Error(`Expected one server, found: ${JSON.stringify([one, ...more])}`);
  if (!/io\.github\.kcybe\.seedee[\\/]server[\\/]\d+\.\d+\.\d+-[0-9a-f]{12}[\\/]node/.test(one)) throw new Error(`The server is not the one packed in the app: ${one}`);
  console.log(`ok   the packed server runs`);
}

/** On Linux the tray’s library is opened as the app starts: an AppImage has to have brought its own. */
function trayLibrary() {
  if (process.platform !== 'linux') return;
  const pid = running().app[0].trim().split(' ')[0];
  const found = fs.readFileSync(`/proc/${pid}/maps`, 'utf8').match(/\S*libayatana-appindicator3\.so\S*/)?.[0];
  if (!found) throw new Error('The tray’s library is not loaded');
  console.log(`ok   the tray’s library is loaded, ${found.startsWith('/usr/') ? 'the system’s' : 'its own'}`);
}

/** Where there are speakers to listen to (SPEAKERS names them), whether a tone comes out of them. */
function heard(song) {
  if (!process.env.SPEAKERS) return;
  const { stdout } = spawnSync('parec', ['--device', process.env.SPEAKERS, '--format=s16le', '--latency-msec=50'], { timeout: 2000, maxBuffer: 1 << 24 });
  let loudest = 0;
  for (let i = 0; i + 1 < (stdout?.length ?? 0); i += 2) loudest = Math.max(loudest, Math.abs(stdout.readInt16LE(i)));
  if (loudest < 500) throw new Error(`${song} is not heard`);
  console.log(`ok   ${song} is heard`);
}

// For when a song doesn't start: everything the page's audio elements were told and said, from inside the page.
const LISTEN = `
  const log = window.__log = [], seen = [], note = (el, what) => log.push([new Date().toISOString().slice(11, 23), 'element ' + seen.indexOf(el), what, el.src.split('?')[0].slice(-40), 't=' + el.currentTime.toFixed(2), 'ready=' + el.readyState, 'net=' + el.networkState, el.paused ? 'paused' : 'going', el.error ? 'error=' + el.error.code : '', document.hidden ? 'hidden' : ''].join(' '));
  const watch = (el) => { if (seen.includes(el)) return; seen.push(el); for (const e of ['loadstart', 'loadedmetadata', 'canplay', 'play', 'playing', 'pause', 'waiting', 'stalled', 'suspend', 'abort', 'emptied', 'error', 'ended']) el.addEventListener(e, () => note(el, 'event ' + e)); };
  for (const call of ['play', 'pause', 'load']) { const was = HTMLMediaElement.prototype[call]; HTMLMediaElement.prototype[call] = function (...a) { watch(this); note(this, call + '()'); const r = was.apply(this, a); r?.catch((e) => note(this, call + '() rejected: ' + e.name)); return r; }; }`;

// ---------- what somebody does ----------
// one file each of the formats songs from the store are saved in, and one that somebody might bring
const SONGS = [['First tone', 'mp3'], ['Second tone', 'm4a'], ['Third tone', 'webm'], ['Fourth tone', 'opus']];
async function first() {
  await click('//button[contains(., "On this computer")]');
  await room();
  packedServer();
  trayLibrary();
  await shot('1-room');
  await click('//a[@aria-label="Sign in"]');
  await click('//a[normalize-space()="Create an account"]').catch(() => {}); // the first account is asked for right away
  await type('//input[@name="name"]', 'Ada');
  await type('//input[@name="email"]', 'ada@example.com');
  await type('//input[@name="password"]', 'a tone for testing');
  await click('//button[@type="submit"]');
  await find('//a[starts-with(@aria-label, "Your account")]');
  console.log('ok   an account is made');
  await click('//nav//a[normalize-space()="Collection"]');
  await find('//input[@aria-label="Music files"]');
  await type('//input[@aria-label="Music files"]', SONGS.map(([song, kind], i) => path.join(tones, `0${i + 1} ${song}.${kind}`)).join('\n'));
  await find('//a[contains(@class, "tile")][.//*[contains(text(), "Test tones")]]');
  console.log('ok   own files are added');
  await shot('2-collection');
  await click('//a[contains(@class, "tile")][.//*[contains(text(), "Test tones")]]');
  await js(LISTEN);
  await click('//article//button[normalize-space()="Play disc"]');
  for (const [i, [song]] of SONGS.entries()) {
    if (i) await click('//button[@id="next"]');
    // time that goes on under the right title, with nothing to complain about, means the web view decodes the format
    let shown;
    await until(`${song} to play`, async () => {
      shown = await js('return ["#t-title", "#t-now", "#t-note"].map((s) => document.querySelector(s).textContent)');
      const [title, now, note] = shown;
      return title === song && !/^0:0[01]$/.test(now) && !note;
    }, 120_000).catch((e) => { throw new Error(`${e.message} It shows ${JSON.stringify(shown)}.`); });
    console.log(`ok   ${song} plays`);
    heard(song);
    await shot(`3-playing-${i + 1}`);
  }
}
async function again() {
  await room();
  packedServer();
  await find('//a[starts-with(@aria-label, "Your account, Ada")]');
  console.log('ok   the account is still signed in');
  await click('//nav//a[normalize-space()="Collection"]');
  await find('//a[contains(@class, "tile")][.//*[contains(text(), "Test tones")]]');
  console.log('ok   the disc is still on the shelf');
  await shot('4-again');
}

// ---------- closing, the way a person does ----------
async function close() {
  if (windows) execFileSync('powershell', ['-NoProfile', '-Command', 'Get-Process seedee | ForEach-Object { [void]$_.CloseMainWindow() }']);
  else execFileSync('wmctrl', ['-c', 'Seedee']);
  await until('the app and its server to stop', () => { const { app, server } = running(); return !app.length && !server.length; }, 20_000);
  console.log('ok   closing leaves nothing running');
}

/** What a new session is asked for, with the app started first where the driver doesn't do that. */
async function wanted() {
  if (!windows) return { 'tauri:options': { application } };
  spawn(application, [], { stdio: 'ignore' }).unref();
  await until('the app to listen for the driver', async () => (await fetch('http://127.0.0.1:9333/json/version')).ok);
  return { browserName: 'webview2', 'ms:edgeOptions': { debuggerAddress: '127.0.0.1:9333' } };
}

try {
  session = (await ask('POST', '/session', { capabilities: { alwaysMatch: await wanted() } })).sessionId;
  await (run === 'first' ? first() : again());
  await close();
  await ask('DELETE', at('')).catch(() => {}); // there is no window left to say goodbye to
} catch (e) {
  console.error(`FAIL ${e.message}`);
  if (session) {
    await shot('failed').catch(() => {});
    console.error(await js('return [document.body.dataset.view, document.body.innerText.slice(0, 1500)].join("\\n")').catch((e) => `(no page: ${e.message})`));
    console.error(await js('return (window.__log ?? []).slice(-60).join("\\n")').catch(() => ''));
    await ask('DELETE', at('')).catch(() => {});
  }
  console.error(running());
  const log = path.join(data, 'home', 'server.log');
  if (fs.existsSync(log)) console.error(fs.readFileSync(log, 'utf8').split('\n').filter((l) => !l.includes('"level":30')).slice(-20).join('\n'));
  process.exit(1);
}
