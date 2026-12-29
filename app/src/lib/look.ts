// The look that is worn: the one place that puts it on, for the page here and for the room by those who follow it.
// It is one of somebody's preferences. This device writes it down too, for a guest and for the first moment (public/look.js).
import { contrast, inkFor, lum, mix } from './colour.ts';
import { Live } from './live.ts';
import { isOwn, paper, readLook, tones, type Look } from './looks.ts';
import { prefer, preferences } from './preferences.ts';

// The typefaces titles can have: what fetches each, what stands in for the letters it lacks, and what else it takes to set it.
const FACES = {
  'Young Serif': { fetch: () => import('@fontsource/young-serif/index.css'), or: 'Georgia, serif' },
  // It leans, and its accents are tall: more room between the lines and around them. What stands in for it should be as heavy as that can be.
  'Seedee Nunito': { fetch: () => import('./nunito.css'), or: 'ui-rounded, system-ui, sans-serif', needs: { '--heading-line': '1.08', '--heading-weight': '800', '--heading-over': '.12em' } },
};

const NAME = 'seedee.look', MOST = 5, root = document.documentElement;
// It is written down as codes: the look that is worn, and those that somebody made or was given. `later`: what this app can't read, as a newer one on another device may have written it. It isn't shown, but stays where it is.
const read = (kept: string) => { const codes = kept.split(' '), [look, ...rest] = codes.map(readLook); return { look: look ?? readLook('studio')!, mine: rest.filter((l, i, all): l is Look => !!l && isOwn(l) && all.findIndex((m) => m?.code === l.code) === i), later: codes.filter((c, i) => i && !rest[i - 1] && /^[a-z]+(-[a-z0-9]+)+$/.test(c) && c.length <= 60 && codes.indexOf(c, 1) === i) }; };
const remembered = () => { try { const { kept = '', whose = '' } = JSON.parse(localStorage.getItem(NAME)!); return { look: String(kept), whose: String(whose) }; } catch { return {}; } };

preferences.set(remembered());
let { look: kept } = preferences.now, chosen = read(kept), trying: Look | null = null;
// `record` is the colour of the one that is playing.
export const worn = new Live({ look: chosen.look, mine: chosen.mine, record: null as string | null });
// What is written on the room keeps its colours until another room is behind it: it is `much` of the way from those it `was` in to its new ones.
// The room says how far that is (cd/engine.js). As long as there is none, they are there at once.
type Styles = Record<string, string>;
let was: Styles = {}, is: Styles = {}, shown: Styles = {}, much = 1;
paint(); worn.follow(paint);

export function turn(to: number) { if (to !== much) { much = to; write(); } }
export function fill(record: string | null) { worn.set({ record }); }
// Wear one for as long as somebody looks at it; null goes back.
export function tryOn(look: Look | null) { trying = look; put(); }
// Wear one for good. One that isn't as Seedee comes stays among one's own.
export async function keep(look: Look, mine = worn.now.mine) {
  if (isOwn(look) && !mine.some((m) => m.code === look.code)) mine = [look, ...mine].slice(0, MOST);
  await prefer({ look: [look.code, ...[...mine.map((l) => l.code), ...chosen.later].slice(0, MOST)].join(' ') });
}
preferences.follow(put);

function put() {
  const { look: all, whose } = preferences.now;
  if (all !== kept) chosen = read(kept = all); // otherwise it is the same one, and the room needn't change
  const { look, mine } = chosen;
  worn.set({ look: trying ?? look, mine });
  if (!kept || kept === 'studio') localStorage.removeItem(NAME); else localStorage.setItem(NAME, JSON.stringify({ kept, whose, first: styles(look, null) }));
}

// How much ink the lyrics that wait take: just enough to be read in this room, so that the line that is sung stands out.
function waiting(room: string, ink: string) { let n = 60; while (n < 84 && contrast(room, mix(ink, room, n / 100)) < 3.5) n++; return `${n}%`; }

// How soft what is softer than the rest may be, where it couldn't be read as it is elsewhere. The lamp makes the room lighter around it than its colour is, so there a little to spare.
function hard(room: string, ink: string) { return contrast(room, mix(ink, room, 0.86)) < 4.5; }
function softly(room: string, ink: string) { let n = 88; while (n < 100 && contrast(room, mix(ink, room, n / 100)) < 5.3) n += 2; return `${n}%`; }

// The red of a heart that is on, one that can be told from this room. Where no red can, as on pink, it is white, or else the ink.
function heart(room: string, ink: string) { return ['#e0243b', '#ff6b7d', '#a3001a', '#ffffff'].find((red) => contrast(room, red) >= 3) ?? ink; }

// Everything a look says to the page. The look Seedee comes with says next to nothing: its colours are in styles.css.
function styles(look: Look, record: string | null): Styles {
  const { room, ink } = tones(look, record), out: Styles = { '--room': room, '--ink': ink, '--waiting': waiting(room, ink) }, red = heart(room, ink);
  if (red !== '#e0243b') out['--heart'] = red;
  if (lum(ink) > 0.4) Object.assign(out, { '--lift': '#000000', '--on-ink': room }); // by what the room wears now, as a dark record makes a light one dark
  if (hard(room, ink)) {
    out['--softly'] = softly(room, ink);
    if (!look.marks) out['--marked'] = lum(ink) > 0.4 ? '#000000' : '#ffffff'; // marked with the ink itself, what is chosen would come too close to its letters
  }
  if (look.code === 'studio') return out;
  if (lum(look.ink ?? inkFor(look.room)) > 0.4) Object.assign(out, { 'color-scheme': 'only dark', '--alarm': contrast(room, '#ffa89e') > 4.5 ? '#ffa89e' : '#ffe1dc' });
  for (const [k, v] of Object.entries(paper(look))) out[`--sheet-${k}`] = v;
  out['--panel'] = look.room; // of this room, not of the record
  if (look.heading) {
    const face: { or: string; needs?: Styles } = FACES[look.heading];
    out['--heading'] = out['--sheet-heading'] = `'${look.heading}', ${face.or}`;
    Object.assign(out, face.needs);
  }
  if (look.marks) out['--tint'] = look.marks;
  if (look.pop) out['--title-pop'] = '0.8';
  return out;
}
function paint() {
  const { look, record } = worn.now;
  was = shown; is = styles(look, record); write();
  if (look.heading) void FACES[look.heading].fetch();
}
function write() {
  shown = { ...is };
  if (much < 1) for (const k in { ...was, ...is }) if (!k.startsWith('--sheet-')) { // the pages have theirs at once
    const [a, b] = [was[k], is[k]], v = a?.[0] === '#' && b?.[0] === '#' ? mix(b, a, much) : much < 0.5 ? a : b;
    if (v) shown[k] = v; else delete shown[k];
  }
  for (const k of [...root.style]) if (!(k in shown)) root.style.removeProperty(k);
  for (const k in shown) root.style.setProperty(k, shown[k]!);
  document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = shown['--room']!;
}
