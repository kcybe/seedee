import net from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Loaded before the server in a test, so that nothing it does leaves this computer: what is meant for
// YouTube goes to the made-up one at FAKE_YOUTUBE, and everything else has no answer.
const YOUTUBE = /(^|\.)(youtube\.com|ytimg\.com|ggpht\.com|googleusercontent\.com|googlevideo\.com|shazam\.com)$/, real = globalThis.fetch;
const SCROBBLERS = /^(api\.listenbrainz\.org|ws\.audioscrobbler\.com)$/;
globalThis.fetch = (to, init) => {
  const u = new URL(to?.url ?? to);
  if (['127.0.0.1', 'localhost'].includes(u.hostname)) return real(to, init);
  if (process.env.FAKE_YOUTUBE && YOUTUBE.test(u.hostname)) return real(new URL(u.pathname + u.search, process.env.FAKE_YOUTUBE), init);
  if (process.env.FAKE_SCROBBLERS && SCROBBLERS.test(u.hostname)) return real(new URL(`/${u.hostname}${u.pathname}${u.search}`, process.env.FAKE_SCROBBLERS), init); // tests/scrobblers.js
  if (process.env.FAKE_LYRICS) return real(new URL(`/${u.hostname}${u.pathname}${u.search}`, process.env.FAKE_LYRICS), init); // tests/lyrics.js
  return Promise.reject(new TypeError(`fetch failed: ${u.hostname} is out of reach in a test`));
};

// It listens wherever there is room and tells the test where that is (stack.js). A port chosen beforehand
// can be somebody else's by the time the server gets there, and then the test talks to the wrong one.
const { listen } = net.Server.prototype;
net.Server.prototype.listen = function (...how) { this.once('listening', () => process.send?.({ port: this.address().port })); return listen.apply(this, how); };

// What the server does once a day, or whenever something is due to be sent, when a test asks for it.
// A packed server has its own of everything (scripts/pack.mjs), so it is asked for them.
const packed = process.env.PACKED && pathToFileURL(path.resolve(process.env.PACKED, 'app/server.js')).href;
const part = async (name) => (packed ? (await import(packed)).parts[`app/services/${name}.js`]() : import(`#services/${name}`));
process.on('message', async (job) => {
  if (job === 'tidy') { const { tidy } = await part('tidy'); await tidy(); }
  else { const { send } = await part('scrobbling'); await send(); }
  process.send({ done: job });
});
