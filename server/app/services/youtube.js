// Reads YouTube Music's catalogue: search, artists, album track lists, covers. Audio is audio/stream.js.
import { COPY, NOISE, core, fold, lead, likeness, words } from './names.js';

const FILTER = {
  songs: 'EgWKAQIIAWoKEAkQChAFEAMQBA==',
  videos: 'EgWKAQIQAWoKEAkQChAFEAMQBA==',
  albums: 'EgWKAQIYAWoKEAkQChAFEAMQBA==',
  artists: 'EgWKAQIgAWoKEAkQChAFEAMQBA==',
};
// Who asks: the web player of YouTube Music, youtube.com itself for the few things that one doesn't tell, or
// its app for phones, the only one that gets lyrics with their times.
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const CLIENTS = {
  music: { number: '67', agent: UA, client: { clientName: 'WEB_REMIX', clientVersion: '1.20250219.01.00' } },
  web: { number: '1', agent: UA, client: { clientName: 'WEB', clientVersion: '2.20250219.01.00' } },
  phone: { number: '21', agent: 'com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 11) gzip', client: { clientName: 'ANDROID_MUSIC', clientVersion: '7.27.52', androidSdkVersion: 30 } },
};

// Few requests at a time, with a gap between them. When YouTube says no, everything stops for a while.
const QUEUE = { width: 2, gap: 120, rest: 90_000 };
// Plain values may outlive a request on Workers; promises and connections may not.
const shared = { visitor: '', restUntil: 0 };
const resting = () => Object.assign(new Error('YouTube Music asked for a pause'), { status: 503, retry: Math.ceil((shared.restUntil - Date.now()) / 1000), final: true });

// The line to YouTube Music. What is `patient` goes when nobody else is there, and one at a time.
class Line {
  #running = 0; #nextAt = 0; #waiting = []; #patient = []; #visitor = null;
  constructor(base, ask) { this.base = base; this.ask = ask; }

  async #turn(patient) {
    if (this.#running >= (patient ? 1 : QUEUE.width)) await new Promise((ok) => (patient ? this.#patient : this.#waiting).push(ok)); // done() hands over its place
    else this.#running++;
  }
  async #gap() {
    const wait = Math.max(0, this.#nextAt - Date.now());
    this.#nextAt = Date.now() + wait + QUEUE.gap;
    if (wait) await new Promise((ok) => setTimeout(ok, wait));
  }
  #done() { const next = this.#waiting.shift() ?? (this.#running === 1 ? this.#patient.shift() : null); if (next) next(); else this.#running--; }

  #post(endpoint, body, visitor, as = 'music', signal = AbortSignal.timeout(8000)) {
    const { number, agent, client } = CLIENTS[as], there = (url) => (as === 'web' ? url.replace('//music.', '//www.') : url), home = there('https://music.youtube.com');
    return this.ask(`${there(this.base)}/youtubei/v1/${endpoint}?prettyPrint=false`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': agent, origin: home, referer: `${home}/`, 'x-youtube-client-name': number, 'x-youtube-client-version': client.clientVersion, ...(visitor && { 'x-goog-visitor-id': visitor }) },
      body: JSON.stringify({ context: { client: { ...client, hl: 'en', ...(visitor && { visitorData: visitor }) } }, ...body }),
      signal,
    });
  }
  // It introduces itself with a visitor id first; YouTube is noticeably kinder to requests that carry one.
  #introduce() {
    return shared.visitor || (this.#visitor ??= this.#post('visitor_id', {}, '').then((r) => (r.ok ? r.json() : {})).then((d) => (shared.visitor = d.responseContext?.visitorData ?? '')).catch(() => ''));
  }
  async call(endpoint, body, { as = 'music', tries = 2, patient = false, signal = /** @type {AbortSignal | undefined} */ (undefined) } = {}) {
    for (let i = 1; ; i++) {
      await this.#turn(patient);
      try {
        signal?.throwIfAborted(); // nobody waits for it any more
        await this.#gap();
        if (Date.now() < shared.restUntil) throw resting();
        const r = await this.#post(endpoint, body, await this.#introduce(), as, signal);
        if (r.ok) {
          const d = await r.json();
          shared.visitor ||= d.responseContext?.visitorData ?? '';
          return d;
        }
        await r.body?.cancel();
        if (r.status === 429 || (r.status === 403 && as !== 'phone')) { // that app may be too old one day, which is no reason for the rest to stop
          shared.restUntil = Date.now() + QUEUE.rest; throw resting();
        }
        throw Object.assign(new Error(`YouTube Music answered ${r.status}`), { final: r.status < 500 });
      } catch (e) {
        if (e.final || i >= tries) throw e;
      } finally { this.#done(); }
    }
  }
}

// ---------- reading the answers ----------
function all(node, key, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (node[key]) { out.push(node[key]); return out; }
  for (const v of Object.values(node)) all(v, key, out);
  return out;
}
const text = (t) => (t?.runs ?? []).map((r) => r.text).join('');
const page = (run) => run?.navigationEndpoint?.browseEndpoint?.browseId ?? '';
const seconds = (s) => (/^\d+(:\d\d)+$/.test(s ?? '') ? s.split(':').reduce((a, b) => a * 60 + +b, 0) : 0);
const plays = (s) => { const [, n, unit] = /^([\d.]+)([KMB]?) plays/.exec(s ?? '') ?? []; return n ? n * { '': 1, K: 1e3, M: 1e6, B: 1e9 }[unit] : 0; };
// covers are sized by the end of their address, which api.mjs adds
const cover = (node) => all(node, 'thumbnails').flat().map((t) => t.url).filter((u) => /(googleusercontent|ggpht)\.com\/.+=w\d+/.test(u)).at(-1)?.replace(/=w\d+.*$/, '') ?? null;
const column = (row, i) => row.flexColumns?.[i]?.musicResponsiveListItemFlexColumnRenderer?.text;
const rows = (answer) => all(answer, 'musicResponsiveListItemRenderer');

function songRow(row) {
  const runs = column(row, 1)?.runs ?? [];
  const album = runs.find((r) => page(r).startsWith('MPREb_'));
  const cut = runs.findIndex((r) => r.text === ' • ');
  const id = row.playlistItemData?.videoId ?? column(row, 0)?.runs?.[0]?.navigationEndpoint?.watchEndpoint?.videoId;
  return {
    id,
    title: text(column(row, 0)),
    artist: runs.slice(0, cut < 0 ? 1 : cut).map((r) => r.text).join(''),
    lead: runs[0]?.text ?? '',
    plays: plays(text(column(row, 2))),
    album: album && { id: page(album), title: album.text },
    s: seconds(runs.at(-1)?.text),
    explicit: JSON.stringify(row.badges ?? '').includes('EXPLICIT'),
    // Video results use i.ytimg.com thumbnails; /api/img crops those to a square.
    art: cover(row.thumbnail) ?? (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null),
  };
}
function albumRow(row) {
  const parts = text(column(row, 1)).split(' • ');
  return { id: page(row), title: text(column(row, 0)), kind: parts[0], artist: parts.length > 2 ? parts[1] : '', year: +parts.at(-1) || null, art: cover(row.thumbnail) };
}
function trackRow(row) {
  const run = column(row, 0)?.runs?.[0], watch = run?.navigationEndpoint?.watchEndpoint;
  return {
    id: row.playlistItemData?.videoId ?? watch?.videoId,
    title: run?.text ?? '',
    s: seconds(text(row.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text)),
    explicit: JSON.stringify(row.badges ?? '').includes('EXPLICIT'),
  };
}

// A song in the line of a radio: "Artist • Album • Year", or "Channel • 9M views" for a video.
function radioRow(row) {
  const runs = row.longBylineText?.runs ?? [], album = runs.find((r) => page(r).startsWith('MPREb_')), cut = runs.findIndex((r) => r.text === ' • '), by = page(runs[0]);
  return {
    id: row.videoId, title: text(row.title), artist: runs.slice(0, cut < 0 ? undefined : cut).map((r) => r.text).join(''), ...(by.startsWith('UC') && { artistId: by }),
    album: album && { id: page(album), title: album.text }, s: seconds(text(row.lengthText)), explicit: JSON.stringify(row.badges ?? '').includes('EXPLICIT'), art: cover(row.thumbnail) ?? `https://i.ytimg.com/vi/${row.videoId}/hqdefault.jpg`,
  };
}
const artistRow = (row) => ({ id: page(row), name: text(column(row, 0)), art: cover(row.thumbnail) });

// ---------- what the app asks for ----------
// Every result is a disc: an album that matched, or the album a matching song is on.
// `named`: the search was somebody's name, so the discs are their records.
const EDITION = new Set('deluxe edition expanded remaster remastered version explicit anniversary special collectors'.split(' '));
const SMALL = new Set('by the a an album song and'.split(' '));
export function shelfFor(q, albums, songs) {
  if (!COPY.test(q)) { const real = (r) => !COPY.test(`${r.title} ${r.artist} ${r.album?.title ?? ''}`); albums = albums.filter(real); songs = songs.filter(real); }
  const want = words(q).filter((w, _, all) => all.length < 2 || !SMALL.has(w));
  const has = (w, x) => w.some((y) => y.startsWith(x)) || (x.length > 3 && w.join('').includes(x));
  const covers = (name) => { const w = words(name); return want.filter((x) => has(w, x)).length; };
  const extra = (name) => words(core(name)).filter((w) => !EDITION.has(w) && !want.some((x) => w.startsWith(x))).length;
  const by = (r) => want.length > 0 && covers(r.artist) === want.length;
  const hit = (r) => covers(`${r.title} ${r.artist}`) === want.length && covers(r.title) > 0;
  const best = (list) => list.slice(0, 8).filter(hit).sort((x, y) => extra(x.title) - extra(y.title))[0];
  const kindOf = new Map(albums.map((r) => [r.id, r]));
  const discOf = (r) => ({ id: r.album.id, title: r.album.title, artist: kindOf.get(r.album.id)?.artist || r.lead, year: kindOf.get(r.album.id)?.year ?? null, art: r.art, kind: kindOf.get(r.album.id)?.kind ?? (fold(r.album.title) === fold(r.title) ? 'Single' : 'Album') });

  // one disc per record, even when it exists in several pressings
  const out = new Map();
  const add = (r, pick) => { const key = fold(`${r.title}|${r.artist}`); if (!out.has(key)) out.set(key, { id: r.id, title: r.title, artist: r.artist, year: r.year, kind: r.kind, art: r.art, ...(pick && { pick: { id: pick.id, title: pick.title } }) }); };
  const addSongs = (list) => list.forEach((r) => add(discOf(r), r));

  const record = best(albums.filter((r) => r.kind !== 'Single')), song = best(songs);
  const named = songs.slice(0, 8).filter(by).length >= 4 || ([...albums, ...songs].filter(by).length >= 4 && !(record && !by(record) && extra(record.title) === 0));
  if (named) {
    // somebody's name: their best known albums, then EPs, then singles, then where they guest
    const order = { Album: 0, EP: 1 }, place = (r) => (order[r.kind] ?? 2) + (covers(r.artist) === want.length ? 0 : 3);
    [...songs.filter(by).map(discOf), ...albums.filter(by)].sort((x, y) => place(x) - place(y)).forEach((r) => add(r));
    return { named: true, discs: [...out.values()].slice(0, 24) };
  }
  // the same words can name a record and a song: closest title wins, then a record by the same artist, then a hit
  const songFirst = song && (!record || extra(song.title) < extra(record.title) || (extra(song.title) === extra(record.title) && fold(song.lead) !== fold(record.artist) && song.plays > 5e7));
  if (record && !songFirst) { add(record); addSongs(songs.filter(hit)); albums.filter(hit).forEach((r) => add(r)); }
  if (song) { add(discOf(song), song); addSongs(songs.filter(by)); }
  addSongs(songs); albums.forEach((r) => add(r));
  return { named: false, discs: [...out.values()].slice(0, 16) };
}

// Somebody's name, or a search that has a name in it ("frank ocean blonde").
export function artistsFor(q, artists) {
  const want = words(q), inside = (a, b) => a.length > 0 && a.every((w) => b.some((x) => x.startsWith(w)));
  return artists.filter((a) => a.name && a.art && (inside(want, words(a.name)) || inside(words(a.name), want))).slice(0, 6);
}

const NO_DISC = /1 hour|mega ?mix|top \d+ (songs|hits)|playlist|compilation|reaction|tutorial|reverb/i;
function sameSong(disc, video) {
  const have = words(`${video.title} ${video.artist}`), joined = have.join('');
  const title = words(core(disc.pick?.title ?? disc.title)).filter((w) => !NOISE.has(w)), who = words(disc.artist.split(/,|&/)[0]);
  return title.length > 0 && title.every((w) => joined.includes(w)) && (!who.length || who.some((w) => have.includes(w)));
}

// Make one for each request: its calls wait for each other, and end with it.
export class YouTube {
  #line;
  // `ask` is a fetch that takes another way there.
  constructor(base = 'https://music.youtube.com', ask = (url, init) => fetch(url, init)) { this.#line = new Line(base, ask); }

  async album(id) {
    const answer = await this.#line.call('browse', { browseId: id });
    const head = all(answer, 'musicResponsiveHeaderRenderer')[0];
    if (!head) throw Object.assign(new Error('No such album'), { status: 404 });
    const shown = rows(answer).map(trackRow).filter((t) => t.title);
    // The page often links to music videos. The album's playlist has the album recordings themselves.
    const list = JSON.stringify(answer).match(/OLAK5uy_[\w-]+/)?.[0];
    const audio = list ? await this.#line.call('browse', { browseId: `VL${list}` }).then((a) => rows(a).map(trackRow), () => []) : [];
    const used = new Set();
    const tracks = shown.map((t, i) => {
      const same = (a) => a?.id && !used.has(a) && fold(a.title) === fold(t.title) && Math.abs(a.s - t.s) < 3;
      const a = same(audio[i]) ? audio[i] : audio.find(same);
      if (a) used.add(a);
      return { title: t.title, ms: t.s * 1000, x: t.explicit ? 1 : 0, yt: [...new Set([a?.id, t.id].filter(Boolean))] };
    });
    const by = head.straplineTextOne?.runs?.find((r) => page(r).startsWith('UC'));
    return {
      id, title: text(head.title), artist: text(head.straplineTextOne), ...(by && { lead: { id: page(by), name: by.text } }), year: +(text(head.subtitle).match(/\d{4}/)?.[0] ?? 0) || null, art: cover(head.thumbnail),
      link: list ? `https://music.youtube.com/playlist?list=${list}` : `https://music.youtube.com/browse/${id}`, tracks,
    };
  }

  // { artists, discs }
  async search(q) {
    const [a, s, p] = await Promise.all([this.#line.call('search', { query: q, params: FILTER.albums }), this.#line.call('search', { query: q, params: FILTER.songs }), this.#line.call('search', { query: q, params: FILTER.artists }).catch(() => null)]);
    const songs = rows(s).map(songRow), artists = artistsFor(q, rows(p).map(artistRow).filter((r) => r.id.startsWith('UC')));
    const { named, discs } = shelfFor(q, rows(a).map(albumRow).filter((r) => r.id.startsWith('MPREb_') && r.art && r.artist), songs.filter((r) => r.id && r.album && r.art));
    if (named || COPY.test(q)) return { artists, discs };
    // Mixtapes, live sets and remixes that only exist as videos: the best few that are not here already.
    const videos = await this.#line.call('search', { query: q, params: FILTER.videos }).then((v) => rows(v).map(songRow), () => []);
    const known = new Set(songs.map((r) => r.id));
    const extra = videos.filter((v) => v.id && v.title && v.lead && !known.has(v.id) && known.add(v.id)
      && !COPY.test(`${v.title} ${v.artist}`) && !NO_DISC.test(v.title) && !discs.some((d) => sameSong(d, v)));
    return { artists, discs: [...discs, ...extra.slice(0, 3).map((v) => ({ id: `yt:${v.id}`, title: v.title, artist: v.lead, year: null, art: v.art, kind: 'Video' }))] };
  }

  // The artist with exactly this name, or else the closest one YouTube offers. null when there is none.
  async artistNamed(name) {
    const found = rows(await this.#line.call('search', { query: name, params: FILTER.artists })).map(artistRow).filter((r) => r.id.startsWith('UC')), want = words(name);
    return found.find((r) => fold(r.name) === fold(name)) ?? found.find((r) => want.length > 0 && want.every((w) => words(r.name).includes(w))) ?? null;
  }

  // Somebody's records, and who else their listeners play.
  async artist(id) {
    const answer = await this.#line.call('browse', { browseId: id }), h = answer.header ?? {};
    const head = h.musicImmersiveHeaderRenderer ?? h.musicVisualHeaderRenderer ?? h.musicHeaderRenderer;
    if (!head) throw Object.assign(new Error('No such artist'), { status: 404 });
    const name = text(head.title), items = (node) => all(node, 'musicTwoRowItemRenderer');
    const shelves = all(answer, 'musicCarouselShelfRenderer').map((s) => ({ items: items(s.contents), more: all(s.header, 'browseEndpoint').find((e) => e.browseId?.startsWith('MPAD')) }));
    // the page shows ten of each; the whole list is one more request
    const lists = await Promise.all(shelves.filter((s) => s.items.some((r) => page(r).startsWith('MPREb_')))
      .map((s) => (s.more ? this.#line.call('browse', { browseId: s.more.browseId, params: s.more.params }).then(items).then((all) => (all.length ? all : s.items), () => s.items) : s.items)));
    const discs = new Map();
    for (const r of lists.flat()) {
      const parts = text(r.subtitle).split(' • '), title = text(r.title), year = +parts.at(-1) || null, key = `${fold(title)}|${year}`, explicit = JSON.stringify(r.subtitleBadges ?? '').includes('EXPLICIT');
      if (!page(r).startsWith('MPREb_') || (discs.has(key) && !explicit)) continue; // the clean pressing of a record that is here already
      discs.set(key, { id: page(r), title, artist: name, year, kind: parts.length > 1 ? parts[0] : 'Album', art: cover(r) });
    }
    const related = shelves.flatMap((s) => s.items).filter((r) => page(r).startsWith('UC')).map((r) => ({ id: page(r), name: text(r.title), art: cover(r) }));
    return { id, name, art: cover(head), discs: [...discs.values()], related, radio: JSON.stringify(h).match(/"playlistId":"(RDEM[\w-]+)"/)?.[1] };
  }

  // Songs that go together, the best first: with a song, or with an artist or a record by their `list`.
  async radio({ song, list }) {
    const answer = await this.#line.call('next', { ...(song && { videoId: song }), playlistId: list ?? `RDAMVM${song}`, isAudioOnly: true, enablePersistentPlaylistPanel: true });
    return (all(answer, 'playlistPanelRenderer')[0]?.contents ?? []).map((c) => c.playlistPanelVideoRenderer ?? c.playlistPanelVideoWrapperRenderer?.primaryRenderer?.playlistPanelVideoRenderer)
      .filter((r) => r?.videoId).map(radioRow).filter((r) => r.title && r.artist);
  }

  // How often each part of a song is played again, in a hundred steps from 0 to 1. null when too few people heard it.
  async replayed(id) {
    const answer = await this.#line.call('next', { videoId: id }, { as: 'web' });
    const marks = all(answer, 'markersList').find((l) => l.markerType === 'MARKER_TYPE_HEATMAP')?.markers ?? [];
    return marks.length < 10 ? null : { step: +marks[1].startMillis - +marks[0].startMillis, heat: marks.map((m) => m.intensityScoreNormalized ?? 0) };
  }

  // The words of an upload: lines with their times, or else a text. null when it has none. Everything else goes first.
  async lyrics(id, signal) {
    const ask = (endpoint, body, as) => this.#line.call(endpoint, body, { as, signal, tries: 1, patient: true });
    const browseId = all(await ask('next', { videoId: id, isAudioOnly: true }, 'music'), 'browseId').find((b) => b.startsWith('MPLYt'));
    if (!browseId) return null;
    const answer = await ask('browse', { browseId }, 'phone');
    return { lines: all(answer, 'timedLyricsData')[0], text: text(all(answer, 'musicDescriptionShelfRenderer')[0]?.description) };
  }

  // The record a song is on, when only their names are known.
  async songNamed({ artist, title }) {
    const like = rows(await this.#line.call('search', { query: `${lead(artist)} ${core(title)}`, params: FILTER.songs })).map(songRow).filter((r) => r.id && r.album)
      .map((r) => ({ r, score: likeness({ artist, title }, r) })).filter((x) => x.score > 0).sort((x, y) => y.score - x.score)[0]?.r;
    return like ? { id: like.album.id, title: like.album.title, artist: like.lead, art: like.art, pick: { id: like.id, title: like.title } } : null;
  }

  // The YouTube Music album for a known track list (used when building the shelf).
  async findAlbum({ artist, title, tracks }) {
    const answer = await this.#line.call('search', { query: `${artist} ${title}`, params: FILTER.albums });
    const name = words(core(title)).join(' ');
    const close = rows(answer).map(albumRow).filter((r) => r.id.startsWith('MPREb_') && r.kind !== 'Single' && words(core(r.title)).join(' ').startsWith(name.slice(0, 18))).slice(0, 3);
    let best = null;
    for (const c of close) {
      const a = await this.album(c.id), used = new Set();
      const ids = tracks.map((t) => {
        const same = (u) => !used.has(u) && Math.abs(u.ms - t.ms) < 6000 && words(core(u.title)).join('').slice(0, 12) === words(core(t.title)).join('').slice(0, 12);
        const u = a.tracks.find(same);
        if (u) used.add(u);
        return u?.yt ?? [];
      });
      const hits = ids.filter((x) => x.length).length;
      if (!best || hits > best.hits) best = { hits, ids, link: a.link, id: a.id };
      if (hits === tracks.length) break;
    }
    return best;
  }

  // Other uploads of one recording, for when a track's own upload will not play in an embedded player.
  async match({ artist, title, s = 0, explicit = false, not = /** @type {string[]} */ ([]) }) {
    const query = `${artist} ${core(title)}`;
    const [a, b] = await Promise.all([this.#line.call('search', { query, params: FILTER.songs }), this.#line.call('search', { query, params: FILTER.videos })]);
    const found = [...rows(a).map((r) => ({ ...songRow(r), song: true })), ...rows(b).map(songRow)];
    const seen = new Set(not);
    return found.filter((r) => r.id && !seen.has(r.id) && seen.add(r.id))
      .map((r) => ({ id: r.id, title: r.title, artist: r.artist, s: r.s, score: likeness({ artist, title, s, explicit }, r) }))
      .filter((r) => r.score > 0).sort((x, y) => y.score - x.score).slice(0, 6);
  }
}

/** The one that everything here asks, so that there is one line. */
export const youtube = new YouTube();
