// What the pages ask the server.
import { ask, getHome as home, letGo, setPass } from './server.ts';
import { monday } from './spans.ts';
import type { Album, Around, Artist, Disc, DownloadState, Found, Front, Home, Lead, Lyrics, Play, Preferences, Profile, ProfileChange, Replay, Rewind, Room, Scrobbling, Somebody, Span } from './types.ts';

const query = (q: Record<string, string | undefined>) => new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => !!e[1])).toString();
const post = <T = { ok: true }>(path: string, body?: unknown, method = 'POST') => ask<T>(path, { method, body: body ?? {} });

export const getHome: () => Promise<Home> = home;

// ---------- the store ----------
export const getFront = () => ask<Front>('/api/store/front');
export const getFound = (q: string) => ask<Found>(`/api/store/search?${query({ q })}`);
export const getArtist = ({ id, name }: Partial<Lead>) => ask<Artist>(`/api/store/artist?${query(id ? { id } : { name })}`);
export const getAlbum = (id: string, seen?: Pick<Disc, 'title' | 'artist'>) => ask<Album>(`/api/store/album/${encodeURIComponent(id)}?${query({ title: seen?.title, artist: seen?.artist })}`);

// ---------- the collection ----------
export const addDisc = (id: string, seen?: { title?: string; artist?: string }) => post<{ at: number; album: Album | null }>('/api/shelf', { id, title: seen?.title, artist: seen?.artist });
// `gone` says which time this was, for putBack: the server knows what the disc had. It says none if it can't be put back, as when it is older than this app.
export const removeDisc = (id: string) => post<{ gone?: number }>(`/api/shelf/${encodeURIComponent(id)}`, undefined, 'DELETE');
export const putBack = (id: string, gone: number) => post<{ at: number; favourite: boolean }>(`/api/shelf/${encodeURIComponent(id)}/back`, { gone });
export const loveDisc = (id: string, favourite: boolean) => post(`/api/shelf/${encodeURIComponent(id)}`, { favourite }, 'PATCH');
// A disc somebody burns holds songs that are on other discs. All that is said of a song is where it was seen: the server knows the rest.
export interface From { disc: string; song: string; title?: string }
export const burnDisc = (name: string, from: From, day: string) => post<Album>('/api/discs', { name, from, day });
export const addSong = (id: string, from: From) => post<Album>(`/api/discs/${encodeURIComponent(id)}/songs`, from);
// The heart of a song. Each answers with the disc of loved songs as it is now, which is null once nothing is on it.
export const loveSong = (from: From) => post<{ disc: Album }>('/api/loved', from);
export const unloveSong = (song: string) => post<{ disc: Album | null }>(`/api/loved/${encodeURIComponent(song)}`, undefined, 'DELETE');
export const takeSong = (id: string, song: string) => post<Album>(`/api/discs/${encodeURIComponent(id)}/songs/${encodeURIComponent(song)}`, undefined, 'DELETE');
export const editDisc = (id: string, change: { title?: string; room?: string; order?: string[] }) => post<Album>(`/api/discs/${encodeURIComponent(id)}`, change, 'PATCH');
// Which discs are saved for offline listening, and how far saving has got.
export const getDownloads = () => ask<DownloadState>('/api/downloads');
export const retryDownload = (id: string) => post(`/api/downloads/${encodeURIComponent(id)}`);

// Puts a file in the server's music folder, and gives the record it belongs to.
export const sendSong = (file: File) => ask<Disc>(`/api/music?${query({ name: file.webkitRelativePath || file.name })}`, { method: 'POST', file });

// ---------- what was listened to ----------
export const sendPlays = (user: string, plays: Play[]) => post('/api/plays', { user, plays });
export const forgetPlays = () => post('/api/plays', undefined, 'DELETE');
// Days, weeks and years are those of where the listener is.
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const getReplay = (by: Span, on?: string) => ask<Replay>(`/api/replay?${query({ by, on, zone: zone(), monday: String(monday()) })}`);
export const getRewind = (year: string) => ask<Rewind>(`/api/rewind/${encodeURIComponent(year)}?${query({ zone: zone() })}`);

// The lyrics of song `n` on a record. With `to`, a language, each line has its translation, and with `say` how it sounds in Latin letters.
export function lyricsAt(a: Album, n: number, { to = '', say = false } = {}) {
  const t = a.tracks[n];
  return `/api/lyrics?${query({ id: t.yt[0], title: t.title, artist: t.by ?? a.artist, album: a.kind === 'Mix' ? t.on?.title : a.title, s: String(Math.round(t.ms / 1000)), to, say: say ? '1' : '' })}`;
}
export const getLyrics = (...which: Parameters<typeof lyricsAt>) => ask<Lyrics>(lyricsAt(...which));

// ---------- people ----------
/** The others on this server that fit what was typed, and the discs they burned and show. */
export const getPeople = (q: string, signal?: AbortSignal) => ask<Around>(`/api/people?${query({ q })}`, { signal });
export const getProfile = (handle: string) => ask<Profile>(`/api/people/${encodeURIComponent(handle)}`);
// What is changed of one's own. Each answers with the profile as others now see it.
type Mine = Somebody & { seen: boolean };
export const changeProfile = (change: ProfileChange) => post<Mine>('/api/profile', change, 'PATCH');
/** The handles somebody gave up while this window was open, and whose they were. *Back* can still lead to them. */
export const former = new Map<string, string>();
export const putRoom = (doc: Room) => ask('/api/profile/room', { method: 'PUT', body: doc, keepalive: true });
export const putPicture = (file: Blob) => ask<Mine>('/api/profile/picture', { method: 'PUT', file });
export const removePicture = () => post<Mine>('/api/profile/picture', undefined, 'DELETE');

// ---------- scrobbling ----------
// Each answers with how things stand. A token goes to the server and never comes back.
export const getScrobbling = () => ask<Scrobbling>('/api/scrobbling');
export const connectListenbrainz = (token: string) => post<Scrobbling>('/api/scrobbling/listenbrainz', { token });
export const startLastfm = () => post<{ url: string }>('/api/scrobbling/lastfm');
export const finishLastfm = () => post<Scrobbling>('/api/scrobbling/lastfm/finish');
export const disconnectScrobbler = (service: keyof Scrobbling) => post<Scrobbling>(`/api/scrobbling/${service}`, undefined, 'DELETE');

// ---------- the account ----------
const device = () => (/iPhone|iPad|Android|Mac|Windows|Linux/.exec(navigator.userAgent)?.[0] ?? 'Seedee');
type Pass = { token: string; key: string };
export const signUp = async (d: { name: string; email: string; password: string }) => setPass(await post<Pass>('/api/sign-up', { ...d, device: device() }));
export const signIn = async (d: { email: string; password: string }) => setPass(await post<Pass>('/api/sign-in', { ...d, device: device() }));
export const signOut = async () => { await post('/api/sign-out').catch((e) => { if (e.status !== 401) throw e; }); await letGo(); };
export const rename = (name: string) => post('/api/account', { name }, 'PATCH');
export const savePreferences = (change: Preferences) => post('/api/account/preferences', change, 'PATCH');
export const changePassword = (now: string, fresh: string) => post('/api/account/password', { now, new: fresh });
export const deleteAccount = async (password: string) => { await post('/api/account/delete', { password }); await letGo(); };
export const letOthersIn = (signups: boolean) => post('/api/server', { signups }, 'PATCH');
