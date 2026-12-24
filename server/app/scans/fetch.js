// Polite fetching: every service gets its own queue, a gap between requests, and a rest when it says no.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const UA = 'cd-player-demo/0.2';

// Asks a service that anybody may have written to. Its answer has an end (what LRCLIB knows about the wordiest
// songs comes to 2 MB), and it can't send us on to another address, such as one inside the network here.
const MOST = 4 << 20;
export async function ask(url, { headers, ...init } = {}) {
  const r = await fetch(url, { ...init, redirect: 'error', headers: { 'user-agent': UA, ...headers } }), parts = [];
  let size = 0;
  for await (const b of r.body ?? []) { if ((size += b.length) > MOST) throw new Error(`Too much from ${new URL(url).host}`); parts.push(b); }
  return { ok: r.ok, status: r.status, headers: r.headers, text: Buffer.concat(parts).toString() };
}

export async function get(url, { tries = 3, timeout = 20000 } = {}) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(timeout) });
      if (r.ok) return Buffer.from(await r.arrayBuffer());
      throw Object.assign(new Error(`${r.status} from ${new URL(url).host}`), { status: r.status, final: r.status < 500 && r.status !== 429 });
    } catch (e) {
      if (e.final || i >= tries) throw e;
      await sleep(1500 * i);
    }
  }
}

function lane(gap, options) {
  let free = Promise.resolve();
  return (url) => {
    const mine = free.then(() => get(url, options)).then((b) => JSON.parse(b));
    free = mine.catch(() => {}).then(() => sleep(gap));
    return mine;
  };
}
export const musicbrainz = lane(1100, { tries: 4, timeout: 9000 }); // they allow one a second
