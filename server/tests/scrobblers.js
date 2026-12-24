// A made-up ListenBrainz and a made-up Last.fm, as their documentation describes them, for the two calls and
// the three that Seedee makes. The server under test reaches them through FAKE_SCROBBLERS (offline.js).
import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';

export const KEY = 'a'.repeat(32), SECRET = 'b'.repeat(32), LASTFM = { SEEDEE_LASTFM_KEY: KEY, SEEDEE_LASTFM_SECRET: SECRET };

export async function scrobblers() {
  const made = {
    users: { 'token-ada': 'ada_lb', 'token-bea': 'bea_lb' }, // user tokens ListenBrainz knows
    sessions: {},                                           // Last.fm session keys and whose they are
    asked: new Map(),                                       // Last.fm tokens, and who said yes to them
    plays: [],                                              // what arrived: { to, user, at, artist, title, album, ms }
    calls: [],                                              // every request: { to, what, at, plays }
    down: false, hang: false, limit: 0, poison: null, error: 0,
    /** Somebody says yes at Last.fm. */
    allow(token, name) { made.asked.set(token, name); },
  };
  const send = (res, status, body, headers) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(body)); };

  function listenbrainz(req, res, u, body) {
    const token = /^Token (.+)$/.exec(req.headers.authorization ?? '')?.[1], user = made.users[token];
    if (!/^Seedee\/[\d.]+ \( https:\/\/\S+ \)$/.test(req.headers['user-agent'] ?? '')) return send(res, 403, { error: 'say who you are' });
    if (u.pathname.endsWith('/1/validate-token')) return send(res, 200, user ? { code: 200, message: 'Token valid.', valid: true, user_name: user } : { code: 200, message: 'Token invalid.', valid: false });
    if (!u.pathname.endsWith('/1/submit-listens') || req.method !== 'POST') return send(res, 404, {});
    if (made.limit) return send(res, 429, { code: 429, error: 'Too many requests' }, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset-in': String(made.limit) });
    if (!user) return send(res, 401, { code: 401, error: 'Invalid authorization token.' });
    const { listen_type: type, payload } = JSON.parse(body), call = made.calls.at(-1);
    call.plays = payload.length;
    if (!['single', 'import'].includes(type) || (type === 'single' && payload.length !== 1) || payload.length > 1000) return send(res, 400, { error: 'bad type' });
    if (payload.some((p) => p.track_metadata.track_name === made.poison)) return send(res, 400, { code: 400, error: 'invalid listen' });
    for (const { listened_at: at, track_metadata: { artist_name: artist, track_name: title, release_name: album = null, additional_info: info } } of payload)
      made.plays.push({ to: 'listenbrainz', user, at, artist, title, album, ms: info.duration_ms });
    send(res, 200, { status: 'ok' });
  }

  function lastfm(req, res, u, body) {
    const params = Object.fromEntries(new URLSearchParams(req.method === 'POST' ? body : u.search)), error = (code, message = 'no') => send(res, code === 29 ? 429 : 403, { error: code, message });
    const { api_sig: given, format, ...signed } = params, call = made.calls.at(-1);
    call.what = params.method;
    if (params.api_key !== KEY) return error(10);
    if (given !== createHash('md5').update(Object.keys(signed).sort().map((k) => k + signed[k]).join('') + SECRET).digest('hex') || format !== 'json') return error(13, 'Invalid method signature supplied');
    if (params.method === 'auth.getToken') { const token = randomBytes(16).toString('hex'); made.asked.set(token, null); return send(res, 200, { token }); }
    if (params.method === 'auth.getSession') {
      if (!made.asked.has(params.token)) return error(4);
      const name = made.asked.get(params.token), key = randomBytes(16).toString('hex');
      if (!name) return error(14);
      made.asked.delete(params.token); made.sessions[key] = name;
      return send(res, 200, { session: { name, key, subscriber: 0 } });
    }
    if (params.method !== 'track.scrobble' || req.method !== 'POST') return error(3);
    if (made.error) return error(made.error);
    const user = made.sessions[params.sk];
    if (!user) return error(9, 'Invalid session key - Please re-authenticate');
    const list = [];
    for (let i = 0; params[`artist[${i}]`] !== undefined; i++) {
      const of = (name) => params[`${name}[${i}]`];
      list.push({ to: 'lastfm', user, at: Number(of('timestamp')), artist: of('artist'), title: of('track'), album: of('album') ?? null, ms: of('duration') * 1000 });
    }
    call.plays = list.length;
    if (!list.length || list.length > 50) return error(6);
    if (list.some((p) => p.title === made.poison)) return error(6, 'Invalid parameters');
    made.plays.push(...list);
    const all = list.map((p) => ({ artist: { '#text': p.artist, corrected: '0' }, track: { '#text': p.title, corrected: '0' }, timestamp: String(p.at), ignoredMessage: { code: '0', '#text': '' } }));
    send(res, 200, { scrobbles: { '@attr': { accepted: list.length, ignored: 0 }, scrobble: all.length > 1 ? all : all[0] } });
  }

  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), to = u.pathname.startsWith('/api.listenbrainz.org/') ? 'listenbrainz' : 'lastfm';
    let body = '';
    req.setEncoding('utf8').on('data', (d) => { body += d; }).on('end', () => {
      made.calls.push({ to, what: u.pathname.split('/').at(-1), at: Date.now() });
      if (made.hang) return;
      if (made.down) return send(res, 503, { error: 'down' });
      (to === 'listenbrainz' ? listenbrainz : lastfm)(req, res, u, body);
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return Object.assign(made, { url: `http://127.0.0.1:${server.address().port}`, close() { server.closeAllConnections(); server.close(); } });
}
