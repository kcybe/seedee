// The real server for a test: a process of its own on an empty folder, with a made-up YouTube behind it.
import { spawn } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { youtube } from './youtube.js';

const root = path.resolve(import.meta.dirname, '..');
// PACKED=<folder> tries what scripts/pack.mjs made instead of the source, with the Node in it if there is one.
const packed = process.env.PACKED && path.resolve(process.env.PACKED), own = packed && path.join(packed, process.platform === 'win32' ? 'node.exe' : 'node');
const [node, start, cwd] = packed ? [fsSync.existsSync(own) ? own : process.execPath, ['bin/server.js'], packed] : [process.execPath, ['--import', '@poppinss/ts-exec', 'bin/server.ts'], root];

// With the SEEDEE_HOME and PORT of one that was stopped, it is that one again.
export async function stack(env = {}, how = {}) {
  const [home, yt] = await Promise.all([fs.mkdtemp(path.join(os.tmpdir(), 'seedee-test-')), youtube()]);
  const server = spawn(node, ['--no-warnings', '--import', pathToFileURL(path.join(root, 'tests/offline.js')).href, ...start], {
    cwd, stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
    env: { ...process.env, ...(packed && { PACKED: packed }), NODE_ENV: 'test', LOG_LEVEL: 'warn', HOST: '127.0.0.1', PORT: 0, SEEDEE_HOME: home, SEEDEE_MUSIC: '', APP_KEY: '', FAKE_YOUTUBE: yt.url, YTDLP_PATH: '/nowhere', SEEDEE_DOWNLOADS: '0', SEEDEE_LASTFM_KEY: '', SEEDEE_LASTFM_SECRET: '', ...env }, ...how,
  });
  let said = '';
  for (const out of [server.stdout, server.stderr]) out?.on('data', (b) => { said += b; });
  const gone = new Promise((ok) => server.on('exit', ok));
  const port = await Promise.race([new Promise((ok) => server.once('message', (m) => ok(m.port))), gone.then(() => null)]), url = `http://127.0.0.1:${port}`;
  if (!port || !(await fetch(`${url}/api/server`).catch(() => null))?.ok) { yt.close(); await fs.rm(home, { recursive: true, force: true }); throw new Error(`The server didn't start:\n${said}`); }
  // Ask as somebody: `call.as(pass)`. Gives { status, data, headers }.
  const asking = (pass) => Object.assign(async (target, { method = 'GET', body, headers } = {}) => {
    const r = await fetch(url + target, { method, headers: { ...(pass && { authorization: `Bearer ${pass.token}` }), ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
    const raw = Buffer.from(await r.arrayBuffer());
    return { status: r.status, headers: r.headers, data: r.headers.get('content-type')?.includes('json') ? JSON.parse(raw) : raw };
  }, { as: asking });
  const call = asking(null);
  let people = 0;
  // Somebody with an account. The first one owns the server; it lets the others in.
  async function member(name = 'Ada') {
    const person = { name, email: `${name.toLowerCase().replace(/[^a-z]/g, '')}${++people}@example.com`, password: 'correct horse' };
    if (people > 1) await asking(owner)('/api/server', { method: 'PATCH', body: { signups: true } });
    const { status, data } = await call('/api/sign-up', { method: 'POST', body: person });
    if (status !== 201) throw new Error(data.error);
    owner ??= data;
    return { ...person, ...data };
  }
  let owner = null;
  // asks for a job (offline.js) and waits to hear that it is done; the framework sends messages of its own
  const doing = (job) => new Promise((ok) => { const heard = (m) => { if (m.done === job) { server.off('message', heard); ok(); } }; server.on('message', heard); server.send(job); });
  return {
    url, yt, home, call, member, process: server, gone, said: () => said,
    tidy: () => doing('tidy'), // what it does once a day
    send: () => doing('send'), // and a turn at sending scrobbles
    async close() { server.kill(); await gone; yt.close(); await fs.rm(home, { recursive: true, force: true, maxRetries: 10 }); }, // Windows lets go of files a moment late
  };
}
