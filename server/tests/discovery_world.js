// The made-up YouTube Music's radios, and a made-up Shazam (see youtube.js). A radio plays songs by
// twelve artists nobody has heard of, who have forty each.
import { createHash } from 'node:crypto';

export const ARTISTS = ['Amber', 'Birch', 'Cedar', 'Dune', 'Ember', 'Fjord', 'Grove', 'Harbor', 'Iris', 'Juniper', 'Kelp', 'Lagoon'], name = (n) => ARTISTS[n];
export const channel = (n) => `UC${String.fromCharCode(97 + n).repeat(22)}`;
const words = (seed) => createHash('sha256').update(seed).digest();
const row = (id, title, artist, artistId, album, length) => ({ playlistPanelVideoRenderer: {
  videoId: id, title: { runs: [{ text: title }] }, lengthText: { runs: [{ text: length }] }, thumbnail: { thumbnails: [{ url: 'https://yt3.ggpht.com/cover=w120-h120-l90-rj' }] },
  longBylineText: { runs: [{ text: artist, navigationEndpoint: { browseEndpoint: { browseId: artistId } } }, { text: ' • ' }, ...(album ? [{ text: album, navigationEndpoint: { browseEndpoint: { browseId: `MPREb_${artist.toLowerCase()}00` } } }, { text: ' • ' }, { text: '2020' }] : [{ text: '9M views' }])] },
} });

// Idioteque's begins with itself, as they really do. Which others come, and in what order, follows from that one.
export function radio({ videoId, playlistId }) {
  const roll = words(playlistId), others = Array.from({ length: 40 }, (_, i) => {
    const n = (roll[i % 32] + i) % 12, k = (roll[(i * 7) % 32] + i) % 40;
    return row(...songs(n)[k], name(n), channel(n), `${name(n)} record`, '3:20');
  });
  // the same recording may come twice, and some are only a video
  const list = [...new Map(others.map((s) => [s.playlistPanelVideoRenderer.videoId, s])).values(), row('justavideo0', 'A film about it', 'Somebody', channel(11), null, '12:00')];
  if (videoId === 'svwJTnZOaco') list.unshift(row(videoId, 'Idioteque', 'Radiohead', 'UCr_iyUANcn9OX_yy9piYoLw', 'Kid A', '5:10'));
  return { contents: { playlistPanelRenderer: { contents: list } } };
}
const songs = (n) => Array.from({ length: 40 }, (_, k) => [`${name(n).toLowerCase().slice(0, 5).padEnd(5, '-')}song${String(k).padStart(2, '0')}`, `${name(n)} song ${k}`]);
// The page of one of those artists, whose only record came out this year, or of that record.
export function pageOf(id, { record, track, artistPage, two }) {
  for (let n = 0; n < 12; n++) {
    const recordId = `MPREb_${name(n).toLowerCase()}00`, title = `${name(n)} record`, year = new Date().getFullYear();
    if (id === recordId) return record(title, name(n), channel(n), year, songs(n).map(([song, called]) => track(song, called, '3:20')));
    if (id === channel(n)) return artistPage(name(n), [two(recordId, title, `Album • ${year}`)], [1, 2, 3].map((d) => [channel((n + d) % 12), name((n + d) % 12)]));
  }
}
// People go back to the middle of a song most: 60 seconds into 200.
export const replayed = () => ({ frameworkUpdates: { markersList: { markerType: 'MARKER_TYPE_HEATMAP', markers: Array.from({ length: 100 }, (_, i) => ({ startMillis: String(i * 2000), durationMillis: '2000', intensityScoreNormalized: i < 2 ? 1 : i >= 30 && i < 45 ? 0.9 : 0.3 })) } } });

// It knows one song, and hears it in anything that has peaks at all.
export function shazam({ signature }) {
  const bytes = Buffer.from(signature.uri.split(',')[1], 'base64');
  return bytes.length > 200 ? { matches: [{ offset: 12.5 }], track: { title: 'Idioteque', subtitle: 'Radiohead' } } : { matches: [], retryms: 3000 };
}
