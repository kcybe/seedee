// The Seedee of a try, as seen from outside: which version is there, which one runs, what an update left behind.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { until } from '../try-download/window.mjs';

const { platform, env } = process, mac = platform === 'darwin', windows = platform === 'win32', home = env.HOME;
export const data = windows ? path.join(env.LOCALAPPDATA, 'io.github.kcybe.seedee') : mac ? path.join(home, 'Library/Application Support/io.github.kcybe.seedee') : path.join(home, '.local/share/io.github.kcybe.seedee');
export const folder = path.join(data, 'update');
/** Where it is installed. On Linux and a Mac that can be anywhere, so a try may move it. */
export const at = { place: windows ? path.join(env.LOCALAPPDATA, 'Seedee/seedee.exe') : mac ? '/Applications/Seedee.app' : path.join(home, 'Apps/Seedee player.AppImage') };

const run = (file, ...args) => execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 });
const maybe = (job) => { try { return job(); } catch { return ''; } };
/** By number and command: the app, its server, an installer. */
export function programs() {
  const lines = (windows ? run('powershell', '-NoProfile', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.Name) $($_.ExecutablePath) $($_.CommandLine)" }') : run('ps', '-Awwo', 'pid=,args=')).split('\n').map((l) => l.trim());
  const is = (what) => lines.filter((l) => what.test(l)).map((l) => ({ pid: Number(l.split(' ')[0]), line: l }));
  return { app: is(windows ? /^\d+ seedee\.exe /i : mac ? /^\d+ \S.*\/Contents\/MacOS\/seedee/ : /^\d+ (\S*\/)?seedee( |$)/), server: is(/bin\/server\.js/), installer: windows ? is(/^\d+ Seedee-\S*installer\S*\.exe /i) : [] };
}
/** The version whose server runs. Its folder is named after it. */
export function runs() {
  const { server } = programs();
  if (server.length > 1) throw new Error(`More than one server: ${JSON.stringify(server)}`);
  if (!server.length) return null;
  const where = mac ? maybe(() => run('lsof', '-a', '-p', String(server[0].pid), '-d', 'cwd', '-Fn')) : server[0].line;
  return where.match(/server[\\/](\d+\.\d+\.\d+)-[0-9a-f]{12}/)?.[1] ?? null;
}
const answers = async () => (await fetch('http://127.0.0.1:5190/api/server')).ok;
export const comesUp = (version, ms = 180_000) => until(`Seedee ${version} to run`, async () => await answers() && runs() === version, ms); // looking at what runs takes Windows seconds

/** What the installed app is made of, in one word: any change to a file of it gives another. */
export function made(of = at.place) {
  const hash = createHash('sha256'), add = (f) => {
    const s = fs.lstatSync(f); hash.update(path.relative(of, f));
    if (s.isSymbolicLink()) hash.update(fs.readlinkSync(f)); else if (s.isDirectory()) for (const n of fs.readdirSync(f).sort()) add(path.join(f, n)); else hash.update(fs.readFileSync(f));
  };
  add(of);
  return hash.digest('hex').slice(0, 12);
}
/** Puts a version there by hand, over what is there: an AppImage, the .tar.gz of a Mac app, or an installer. */
export function put(from) {
  if (windows) return execFileSync(from, ['/S']);
  fs.mkdirSync(path.dirname(at.place), { recursive: true });
  fs.rmSync(at.place, { recursive: true, force: true });
  if (mac) return run('tar', '-xzf', from, '-C', path.dirname(at.place));
  fs.copyFileSync(from, at.place); fs.chmodSync(at.place, 0o755);
}
export function start() {
  if (mac) return run('open', '-n', at.place);
  spawn(at.place, [], { stdio: 'ignore', detached: true }).unref();
}
/** As if the computer went off. */
export function cutOff() { const { app, installer } = programs(); for (const { pid } of [...installer, ...app]) maybe(() => process.kill(pid, 'SIGKILL')); }
const press = () => {
  if (mac) maybe(() => run(env.AX, 'close'));
  else if (windows) maybe(() => run('powershell', '-NoProfile', '-Command', 'Get-Process seedee | ForEach-Object { [void]$_.CloseMainWindow() }'));
  else maybe(() => run('wmctrl', '-c', 'Seedee'));
};
/** The red button, or whatever closes a window here. `AX` is mac.swift’s program. There may be no window for a moment yet. */
export async function shut() {
  let pressed = 0;
  await until('everything to stop', () => {
    const p = programs();
    if (p.app.length && Date.now() - pressed > 3000) { press(); pressed = Date.now(); }
    return !p.app.length && !p.server.length && !p.installer.length;
  }, 40_000);
}

const beside = () => (windows ? path.join(path.dirname(at.place), 'seedee.new') : path.join(path.dirname(at.place), `.${path.basename(at.place)}.new`));
/** Whether the new version is being put in right now, and isn’t in yet. */
export const goingIn = () => fs.existsSync(beside());
/** What is still lying about: nothing, after any start. */
export function leftovers() {
  const temp = windows ? fs.readdirSync(env.TEMP).filter((n) => /^Seedee-.*-updater-/.test(n)) : [];
  const servers = windows ? fs.readdirSync(path.dirname(at.place)).filter((n) => /^server.*\.tar\.gz$/.test(n)) : []; // its own belongs there, and no other
  return [beside(), path.join(folder, 'part'), path.join(folder, 'ready'), ...temp, ...(servers.length > 1 ? servers : [])].filter((f) => temp.includes(f) || servers.includes(f) || fs.existsSync(f));
}
/** Windows doesn’t let go of the installer before it has ended, which is after it has opened Seedee. */
export const tidy = () => until('nothing to be left over', () => !leftovers().length, windows ? 60_000 : 1500).then(() => true, () => false);
/** What the app would have fetched, ready for its next start. */
export function ready(offers, change) {
  const list = JSON.parse(fs.readFileSync(path.join(offers, 'ok.json'), 'utf8')), files = JSON.parse(fs.readFileSync(path.join(offers, 'files.json'), 'utf8'));
  const target = Object.keys(list.platforms).find((t) => (windows ? /^windows/ : mac ? /^darwin/ : /appimage$/).test(t)), bytes = fs.readFileSync(path.join(offers, files[path.basename(list.platforms[target].url)]));
  change?.(bytes);
  fs.rmSync(folder, { recursive: true, force: true }); fs.mkdirSync(path.join(folder, 'ready'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'ready/package'), bytes);
  fs.writeFileSync(path.join(folder, 'ready/about.json'), JSON.stringify({ version: list.version, target, list }));
}
