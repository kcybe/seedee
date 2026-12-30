// The app's real window, used through WebDriver (Linux and Windows; the Mac has no WebDriver for its web view, see
// mac.swift). On port 4444 there has to be tauri-driver on Linux, which starts the app, and msedgedriver on Windows,
// which attaches to the app this starts (windows.ps1 lets it).
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const windows = process.platform === 'win32';
export const data = windows ? path.join(process.env.LOCALAPPDATA, 'io.github.kcybe.seedee') : path.join(process.env.HOME, '.local/share/io.github.kcybe.seedee');

async function ask(method, to, body, ms = 90_000) {
  const r = await fetch(`http://127.0.0.1:4444${to}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const { value } = await r.json();
  if (!r.ok) throw new Error(`${method} ${to}: ${value?.error}: ${value?.message}`);
  return value;
}
export const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
export async function until(what, job, ms = 60_000) {
  let last;
  for (const end = Date.now() + ms; Date.now() < end; await wait(250)) try { const v = await job(); if (v) return v; } catch (e) { last = e; }
  throw new Error(`Waited ${ms / 1000} s for ${what}.${last ? ` ${last.message}` : ''}`);
}

let session;
const at = (to) => `/session/${session}${to}`;
export const js = (script, ...args) => ask('POST', at('/execute/sync'), { script, args });
const element = async (using, value) => Object.values(await ask('POST', at('/element'), { using, value }))[0];
export const find = (xpath) => until(xpath, () => element('xpath', xpath));
// To a driver what stands behind the bar along the bottom is in the window already, so it doesn’t scroll to it. The page does, and stops short of the bar.
const reach = (id) => js('arguments[0].scrollIntoView({ block: "nearest", behavior: "instant" })', { 'element-6066-11e4-a52e-4f735466cecf': id }); // the name every driver gives an element by
export const click = async (xpath) => until(`a click on ${xpath}`, async () => { const id = await find(xpath); await reach(id); await ask('POST', at(`/element/${id}/click`), {}); return true; }, 20_000);
export const type = async (xpath, text) => ask('POST', at(`/element/${await find(xpath)}/value`), { text });
export const shot = async (file) => fs.writeFileSync(file, Buffer.from(await ask('GET', at('/screenshot')), 'base64'));
export const room = () => until('the room', () => js('return document.body.dataset.view === "browse"'), 120_000);

/** Every process of this app: the window and the server it started. */
export function running() {
  const list = windows
    ? execFileSync('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.Name) $($_.ExecutablePath) $($_.CommandLine)" }'], { encoding: 'utf8' })
    : execFileSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf8' });
  const lines = list.split('\n');
  return { app: lines.filter((l) => (windows ? /^\d+ seedee\.exe /i : /^\s*\d+ (\S*\/)?seedee( |$)/).test(l)), server: lines.filter((l) => l.includes('bin/server.js')) };
}
export function packedServer() {
  const [one, ...more] = running().server;
  if (!one || more.length) throw new Error(`Expected one server, found: ${JSON.stringify([one, ...more])}`);
  if (!/io\.github\.kcybe\.seedee[\\/]server[\\/]\d+\.\d+\.\d+-[0-9a-f]{12}[\\/]node/.test(one)) throw new Error(`The server is not the one packed in the app: ${one}`);
  console.log(`ok   the packed server runs`);
}

/** On Linux the tray’s library is opened as the app starts: an AppImage has to have brought its own. */
export function trayLibrary() {
  if (process.platform !== 'linux') return;
  const pid = running().app[0].trim().split(' ')[0];
  const found = fs.readFileSync(`/proc/${pid}/maps`, 'utf8').match(/\S*libayatana-appindicator3\.so\S*/)?.[0];
  if (!found) throw new Error('The tray’s library is not loaded');
  console.log(`ok   the tray’s library is loaded, ${found.startsWith('/usr/') ? 'the system’s' : 'its own'}`);
}

/** Where there are speakers to listen to (SPEAKERS names them), whether a tone comes out of them. */
export function heard(song) {
  if (!process.env.SPEAKERS) return;
  const { stdout } = spawnSync('parec', ['--device', process.env.SPEAKERS, '--format=s16le', '--latency-msec=50'], { timeout: 2000, maxBuffer: 1 << 24 });
  let loudest = 0;
  for (let i = 0; i + 1 < (stdout?.length ?? 0); i += 2) loudest = Math.max(loudest, Math.abs(stdout.readInt16LE(i)));
  if (loudest < 500) throw new Error(`${song} is not heard`);
  console.log(`ok   ${song} is heard`);
}

// ---------- somebody new ----------
// one file each of the formats songs from the store are saved in, and one that somebody might bring
export const SONGS = [['First tone', 'mp3'], ['Second tone', 'm4a'], ['Third tone', 'webm'], ['Fourth tone', 'opus']];
/** Chooses this computer, makes an account and adds the tones. `seen` is for a look at the room before that. */
export async function moveIn(tones, seen) {
  await click('//button[contains(., "On this computer")]');
  await room();
  await seen?.();
  await click('//a[@aria-label="Sign in"]');
  await click('(//a[normalize-space()="Create an account"] | //input[@name="name"])[1]'); // the first account is asked for right away
  await type('//input[@name="name"]', 'Ada');
  await type('//input[@name="email"]', 'ada@example.com');
  await type('//input[@name="password"]', 'a tone for testing');
  await click('//button[@type="submit"]');
  await find('//*[self::a or self::button][starts-with(@aria-label, "Your account")]');
  console.log('ok   an account is made');
  await click('//nav//a[normalize-space()="Collection"]');
  await find('//input[@aria-label="Music files"]');
  await type('//input[@aria-label="Music files"]', SONGS.map(([song, kind], i) => path.join(tones, `0${i + 1} ${song}.${kind}`)).join('\n'));
  await onTheShelf();
  console.log('ok   own files are added, and the disc has its cover');
}
/** To the settings: through the menu of one's own picture, or right away in a version from before there was one. Up to 0.8.0 they were called the account. */
export const toSettings = async () => { await click('//*[self::a or self::button][starts-with(@aria-label, "Your account")]'); if (await js('return !!document.querySelector("[role=menu]")')) await click('//*[@role="menuitem"][normalize-space()="Settings" or normalize-space()="Account"]'); };
export const DISC = '//a[contains(@class, "tile")][.//*[contains(text(), "Test tones")]]';
/** What plays the disc on its page, where it says “Go on” once the disc was left in the middle. */
export const PLAY = '//article//button[normalize-space()="Play disc" or normalize-space()="Go on"]';
/** The disc of the tones, with its cover: the server made that from the picture in the first of them. */
export const onTheShelf = () => until('the disc and its cover', () => js(`return [...document.querySelectorAll('a.tile')].some((a) => a.textContent.includes('Test tones') && a.querySelector('.cover img')?.naturalWidth > 0)`));

// ---------- closing, the way a person does ----------
/** Whether there was a window to close. The server answers before there is one. */
export function press() {
  try {
    if (windows) execFileSync('powershell', ['-NoProfile', '-Command', 'if (-not (Get-Process seedee | Where-Object { $_.CloseMainWindow() })) { exit 1 }'], { stdio: 'ignore' });
    else execFileSync('wmctrl', ['-c', 'Seedee'], { stdio: 'ignore' });
    return true;
  } catch { return false; }
}
/** Pressed once: a window that doesn’t mind it is a fault. */
export async function close() {
  await until('a window to close', press);
  await until('the app and its server to stop', () => { const { app, server } = running(); return !app.length && !server.length; }, 20_000);
  console.log('ok   closing leaves nothing running');
}

/** What a new session is asked for, with the app started first where the driver doesn't do that. */
async function wanted(application) {
  if (!windows) return { 'tauri:options': { application } };
  spawn(application, [], { stdio: 'ignore' }).unref();
  await until('the app to listen for the driver', async () => (await fetch('http://127.0.0.1:9333/json/version')).ok);
  return { browserName: 'webview2', 'ms:edgeOptions': { debuggerAddress: '127.0.0.1:9333' } };
}

export async function open(application) { session = (await ask('POST', '/session', { capabilities: { alwaysMatch: await wanted(application) } })).sessionId; }
export const isOpen = () => !!session;
/** There may be no window left to say goodbye to. */
export async function end() { if (session) await ask('DELETE', at(''), undefined, 5000).catch(() => {}); session = undefined; }

/** What there is to know when something went wrong. */
export async function tell() {
  if (session) console.error(await js('return [document.body.dataset.view, document.body.innerText.slice(0, 1500)].join("\\n")').catch((e) => `(no page: ${e.message})`));
  console.error(running());
  const log = path.join(data, 'home', 'server.log');
  if (fs.existsSync(log)) console.error(fs.readFileSync(log, 'utf8').split('\n').filter((l) => !l.includes('"level":30')).slice(-20).join('\n'));
}
