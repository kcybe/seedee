// What the store finds for somebody, and what they say about it (server/app/controllers/discovery_controller.ts).
import { ask } from './server.ts';
import type { Album, Disc, Sample, Track } from './types.ts';

const post = <T = { ok: true }>(path: string, body: unknown = {}, method = 'POST') => ask<T>(path, { method, body });
// A day begins at four in the morning, for those who are still up.
export const today = () => { const d = new Date(Date.now() - 4 * 36e5); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); };

export const getMixes = () => ask<Album[]>(`/api/store/mixes?day=${today()}`);

export type RadioFrom = { song: string; title: string; artist: string } | { artist?: string; name: string } | { disc: string };
export const startRadio = (from: RadioFrom) => post<Album>('/api/store/radio', { ...from, day: today() });
export const goOn = (id: string) => post<{ tracks: Track[] }>(`/api/store/radio/${id}`);

export const getSamples = () => post<Sample[]>('/api/store/samples');
export const bestOf = (d: Sample) => ask<{ s: number }>(`/api/store/best/${d.pick.id}?s=${Math.round(d.ms / 1000)}`);
export const judge = (d: Sample, refused: boolean) => post('/api/store/not-for-me', { song: d.pick.id, title: d.pick.title, artist: d.artist }, refused ? 'POST' : 'DELETE');

export interface Heard { heard: { title: string; artist: string } | null; disc: Disc | null }
export const recognize = (sound: Int16Array<ArrayBuffer>) => ask<Heard>('/api/store/listen', { method: 'POST', file: new Blob([sound]) });
