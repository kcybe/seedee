// Finding a piece: what each goes by, in the words people use, and what comes close to what there isn't. How the pieces are laid out follows from here too, by kind. Nothing
// is counted on: there may be any number of pieces, of kinds, and of tastes.
import { KINDS, PARTS, PIECES } from './pieces.js';
import { GLASS } from './windows.js';

/** All that is chosen from, pieces and windows. */
export const CHOICE = { ...PIECES, ...GLASS };

// The tastes, and what else they are called.
export const STYLES = {
  library: ['Library', 'classic', 'old', 'english'], cabin: ['Cabin', 'rustic', 'mountain', 'winter'], deco: ['Art deco', 'twenties', 'elegant', 'gatsby'], white: ['White studio', 'modern', 'minimal', 'office'], tearoom: ['Tearoom', 'japanese', 'zen'],
  fifties: ['Fifties', 'retro', 'vintage', 'mid century'], loft: ['Loft', 'industrial', 'factory'], pop: ['Pop', 'colourful', 'fun'], neon: ['Neon', 'gaming', 'cyber'], seventies: ['Seventies', 'retro', 'vintage', 'disco'], boho: ['Boho', 'bohemian', 'hippie'],
};
export const styleOf = (def) => (def.style ? STYLES[def.style]?.[0] ?? def.style : 'Basics');
// What people look for and there is none of, and what comes closest. A piece that goes by such a word one day is found by it, and this is no longer asked.
const NEAR = {
  bed: ['lounger', 'modular', 'cushion', 'sofa'], mattress: ['cushion', 'tatami', 'modular'], loveseat: ['sofa', 'popsofa', 'modular', 'chesterfield'], chaise: ['lounger', 'modular'], curtain: ['screen', 'weaving', 'macrame'], blind: ['screen', 'weaving'], skylight: ['window-round', 'window-picture'], door: ['window-tall', 'screen', 'bookcase'],
  piano: ['synth', 'guitar'], drum: ['guitar', 'synth', 'speaker'], jukebox: ['arcade', 'gramophone', 'radio', 'speaker'], monitor: ['laptop', 'tvset', 'arcade'], flower: ['pots', 'monstera', 'trailing', 'bonsai'], vase: ['pots', 'teaset', 'plinth'], dresser: ['bookcase', 'pipeshelf', 'crate'], drawer: ['desk', 'bookcase', 'crate'], wardrobe: ['bookcase', 'screen', 'pipeshelf'],
  cabinet: ['bookcase', 'pipeshelf', 'wallshelf'], cupboard: ['bookcase', 'pipeshelf', 'wallshelf'], chest: ['crate', 'logbasket', 'bookcase'], sideboard: ['bookcase', 'barcart', 'crate'], radiator: ['fireplace', 'lantern'], fridge: ['barcart'], dog: ['cushion', 'hiderug'], wallpaper: ['bands', 'weaving', 'macrame'],
};
// What is there already, and what is chosen elsewhere.
const THERE = { sideboard: 'Every room has its sideboard, with the CD player on it.' }, WALLS = ['wallpaper', 'parquet', 'floorboard', 'wainscot'];
// What says nothing of a thing.
const FILLER = new Set('a an the my your our some any of for with and in on to this that i want need new another more please'.split(' ')), SHADES = new Set(['light', 'dark', 'pale', 'bright', 'deep']);
// What a rug or a window can be made once it is there, so of those it says nothing either, if there is another word.
const SIZES = new Set('big large huge small little tiny'.split(' ')), sized = (def) => def.lies || def.glass;
// The colours people ask for: how each looks on what takes any colour, and what else it's called.
const HUES = {
  red: ['#a8322a', 'crimson', 'burgundy', 'maroon'], orange: ['#d4712f'], yellow: ['#dfb23f'], green: ['#4c7a52'], blue: ['#2f5f93', 'navy'], purple: ['#6c4a8c', 'violet', 'lilac', 'plum', 'mauve', 'lavender'], pink: ['#e08fae', 'magenta'], brown: ['#6d452c'], black: ['#1d1a19'],
  white: ['#ebe8e1', 'ivory'], grey: ['#8b8d91', 'gray', 'charcoal', 'graphite'], beige: ['#cdbc9c', 'cream'], turquoise: ['#2f8f93', 'teal', 'aqua', 'cyan'], gold: ['#c9a13f', 'golden', 'brass'], silver: ['#b9bcbf', 'chrome', 'steel'],
};

const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), split = (s) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// One of several, and several of one: sofas, shelves, bodies.
const ones = new Map(), one = (w) => { let o = ones.get(w); if (o === undefined) { if (ones.size > 4000) ones.clear(); ones.set(w, o = w.length < 4 ? w : w.replace(/ies$/, 'y').replace(/ves$/, 'f').replace(/(ch|sh|ss|x)es$/, '$1').replace(/([^s])s$/, '$1')); } return o; };
const begins = (word, q) => word.startsWith(q) || one(word).startsWith(one(q));
// Whether it begins as `q` does, one or several, but for one letter that is wrong, missing, too many, or has changed places with the next.
export function nearly(word, q) {
  if (one(q) !== q && nearly(word, one(q))) return true; let i = 0; while (i < q.length && word[i] === q[i]) i++; if (i >= q.length) return true;
  const rest = (a, b) => word.startsWith(q.slice(b), a); return rest(i + 1, i + 1) || rest(i, i + 1) || rest(i + 1, i) || (word[i] === q[i + 1] && word[i + 1] === q[i] && rest(i + 2, i + 2));
}

// Which of the colours one is, by how it looks.
function hueOf(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), v = Math.max(r, g, b), c = v - Math.min(r, g, b), l = v - c / 2, h = !c ? 0 : v === r ? (((g - b) / c + 6) % 6) * 60 : v === g ? ((b - r) / c + 2) * 60 : ((r - g) / c + 4) * 60;
  if (l < 0.15 || (c < 0.07 && l < 0.22)) return 'black'; if (l > 0.84 && c < 0.12) return 'white'; if (c < 0.07) return 'grey';
  if (h < 14 || h >= 345) return l > 0.66 ? 'pink' : 'red'; if (h < 68) return l > 0.6 && c < 0.42 ? 'beige' : l < 0.4 || c < 0.4 ? (h > 48 ? 'green' : 'brown') : h < 36 ? 'orange' : 'yellow';
  return h < 165 ? 'green' : h < 200 ? 'turquoise' : h < 255 ? 'blue' : h < 312 ? 'purple' : 'pink';
}

// All the words of a piece, those that say most first: its name, what else it's called, its kind, its taste. What is of two words is also there as one. Its colours are apart, as the picture shows only one of them.
const known = new WeakMap(), NONE = 99, together = (all) => all.flatMap((s) => { const w = split(s); return w.length > 1 ? [...w, w.join('')] : w; });
function wordsOf(def) {
  let w = known.get(def); if (!w) known.set(def, w = { by: [together([def.name]), together(def.also ?? []), split(`${KINDS[def.kind] ?? ''} ${def.part ?? ''}`), together(def.style ? STYLES[def.style] ?? [def.style] : ['Basics'])], tints: Object.entries(def.tints).map(([key, [name, hex]]) => ({ key, words: split(name), hue: hueOf(hex) })) });
  return w;
}
const at = (def, q, same) => { const i = wordsOf(def).by.findIndex((words) => words.some((w) => same(w, q))); return i < 0 ? NONE : i; }, whole = (word, q) => one(word) === one(q);
// How well a word fits a piece, the less the better: any that is the word itself before one that only begins like it.
const rank = (def, q) => { const r = at(def, q, whole); return r < NONE ? r : Math.min(NONE, at(def, q, begins) + 4); };

// Of a word that is a colour, which one it is. It may also be what only some piece has, as petrol.
const hueNamed = (q) => Object.keys(HUES).find((k) => k === q || HUES[k].includes(q)) ?? (q.length > 2 && !pieces().some((is) => rank(CHOICE[is], q) < NONE) ? Object.keys(HUES).find((k) => k.startsWith(q)) : undefined);
const colourOf = (q) => { const hue = hueNamed(q); return hue || pieces().some((is) => wordsOf(CHOICE[is]).tints.some((t) => t.words.includes(q))) ? { q, hue } : null; };
// The tint in which a piece is of these colours: one that is called so, one that looks so, or if `any` will do and it takes every colour, that colour itself.
function dye(def, colours, any) {
  const fits = (t) => Math.max(...colours.map(({ q, hue }) => (t.words.includes(q) ? 0 : hue && t.words.some((w) => w === hue || HUES[hue].includes(w)) ? 1 : t.hue === hue ? 2 : NONE)));
  const best = wordsOf(def).tints.map((t) => ({ tint: t.key, off: fits(t) })).sort((a, b) => a.off - b.off)[0]; if (best?.off < NONE) return best;
  return any && def.any && colours.length === 1 && colours[0].hue ? { tint: HUES[colours[0].hue][0], off: 3 } : null;
}

/** Everything that can be put into a room, by kind, and in the order the kinds have. */
export function pieces() { const order = Object.keys(KINDS), at = (is) => order.indexOf(CHOICE[is].kind); return Object.keys(CHOICE).filter((is) => !CHOICE[is].fixed).sort((a, b) => at(a) - at(b)); }

const MANY = 30; // pieces of a kind, and with more of them it is laid out in parts
/** Under headings: `list` is of pieces, or of whatever has one, as `of` says. */
export function byKind(list, of = (x) => CHOICE[x]) {
  const out = []; for (const [kind, name] of Object.entries(KINDS)) {
    const mine = list.filter((x) => of(x).kind === kind); if (!mine.length) continue; const parts = mine.length > MANY ? PARTS[kind] ?? [] : [];
    if (!parts.length) { out.push({ kind, name, list: mine }); continue; }
    for (const p of [...parts, undefined]) { const those = mine.filter((x) => (p ? of(x).part === p : !parts.includes(of(x).part))); if (those.length) out.push({ kind, name: p ?? `More ${name.toLowerCase()}`, list: those }); }
  }
  return out;
}

/**
 * What goes by these words, whatever its kind. There is always something: `none` says of what there is nothing, and then the rest is what comes close, or simply all.
 * `tints` has the colour of whatever was found by one. `there` is a thing that every room has already, and `walls` is true of what is chosen with the walls and the floor.
 * With a `style` only that is looked through, unless there is nothing in it.
 */
export function find(text, style = '') {
  const every = pieces(), all = style ? every.filter((is) => styleOf(CHOICE[is]) === style) : every, said = text.trim().slice(0, 60), raw = split(said); if (!raw.length) return { tints: {}, groups: byKind(all) };
  const some = raw.filter((q, i) => !FILLER.has(q) && !(SHADES.has(q) && raw[i + 1] && colourOf(raw[i + 1]))).slice(0, 8), typed = some.length ? some : raw.slice(0, 8), colours = new Map(typed.map((q) => [q, colourOf(q)]));
  // Every word as it is, or two that follow each other as one: a fire place, hi-fi.
  const ways = [typed, ...typed.slice(1).map((q, i) => [...typed.slice(0, i), typed[i] + q, ...typed.slice(i + 2)])];
  const look = (list, plainly = false) => {
    const right = [], dyed = [], hues = new Set(); for (const is of list) {
      const def = CHOICE[is]; let best = null; for (const way of ways) {
        let sum = 0; const by = []; for (const [i, q] of way.entries()) { // a colour that is also the name of a taste, as white is, is meant as a colour if it can be one; and what is as short as two letters may only be a beginning if more is to come
          const r = rank(def, q), c = colours.get(q); if (way.length > 1 && r >= NONE && SIZES.has(q) && sized(def)) continue; if (r < NONE && !(r % 4 === 3 && c && !plainly && (way.length === 1 || dye(def, [c], false))) && (r < 4 || q.length > 2 || i === way.length - 1)) sum += r; else if (c) by.push(c); else { sum = NONE; break; }
        }
        if (sum >= NONE || (plainly && by.length === way.length)) continue; const d = by.length && !plainly ? dye(def, by, by.length < way.length) : null; if (by.length && !plainly && !d) continue;
        if (!best || sum < best.sum) best = { is, sum, ...d, by: plainly ? [] : by };
      }
      if (!best) continue; if (best.by.length) { dyed.push(best); for (const c of best.by) hues.add(c.q); } else right.push(best);
    }
    right.sort((a, b) => a.sum - b.sum); dyed.sort((a, b) => a.off - b.off || a.sum - b.sum); const of = [...hues].join(' and ');
    return { right, tints: Object.fromEntries(dyed.map((f) => [f.is, f.tint])), groups: [right.length && { name: 'Found', list: right.map((f) => f.is) }, dyed.length && { name: `${right.length ? 'Also in' : 'In'} ${of}`, list: dyed.map((f) => f.is) }].filter(Boolean) };
  };
  // What every room has isn't among the pieces.
  const joined = typed.filter((q) => !hueNamed(q)).join(''), there = joined.length > 4 ? Object.keys(THERE).find((is) => [CHOICE[is].name, ...CHOICE[is].also].some((s) => split(s).join('').startsWith(one(joined)))) : undefined;
  // A word there is something close to, and that no piece goes by, though one may begin like it: a chest isn't a Chesterfield.
  const near = new Map(typed.map((q) => [q, every.some((is) => at(CHOICE[is], q, whole) < NONE) ? undefined : Object.hasOwn(NEAR, one(q)) ? NEAR[one(q)] : undefined])), known_ = [...near.values()].some(Boolean), walls = typed.some((q) => WALLS.includes(one(q)));
  if (!known_ && !there) {
    const f = look(all); if (f.groups.length) return f;
    if (style) { const f = look(every); if (f.groups.length) return { ...f, none: `Nothing like that in ${style}. Elsewhere there is:` }; }
    const hues = typed.filter((q) => colours.get(q)); if (hues.length) { const f = look(every, true); if (f.groups.length) return { ...f, none: `Nothing like that in ${hues.join(' and ')}. In other colours there is:` }; }
  }
  // Of what there isn't, or not in so many words. What fits most of it comes first, and the last word says most: a hanging lamp is a lamp. One wrong letter is forgiven, but only in a word that nothing begins with.
  let forgiven = false; const guess = new Map(typed.map((q) => {
    if (near.get(q) || q.length < 5 || colours.get(q) || every.some((is) => rank(CHOICE[is], q) < NONE)) return [q, {}]; const key = Object.keys(NEAR).find((k) => k.startsWith(q)) ?? (every.some((is) => at(CHOICE[is], q, nearly) < NONE) ? undefined : Object.keys(NEAR).find((k) => nearly(k, q))); if (!key) forgiven = true; return [q, { list: key && NEAR[key], loose: !key }];
  }));
  const close = every.map((is) => {
    const def = CHOICE[is]; let sum = 0, off = 0; typed.forEach((q, i) => {
      const r = rank(def, q), n = (near.get(q) ?? guess.get(q).list)?.indexOf(is) ?? -1, fits = r < 4 ? 3 : n >= 0 ? 2.5 : r < NONE ? 2 : guess.get(q).loose && at(def, q, nearly) < NONE ? 1.5 : 0;
      sum += fits * (i === typed.length - 1 ? 1.5 : 1); off += fits === 2.5 ? n / 100 : fits === 1.5 ? at(def, q, nearly) / 100 : fits ? r / 100 : 0;
    }); return { is, sum, off };
  }).filter((f) => f.sum).sort((a, b) => b.sum - a.sum || a.off - b.off), by = typed.map((q) => colours.get(q)).filter(Boolean), tints = {}; if (by.length) for (const { is } of close) { const d = dye(CHOICE[is], by, true); if (d) tints[is] = d.tint; }
  if (!close.length && !some.length) return { tints: {}, groups: byKind(all) }; // the, my
  const none = there ? THERE[there] : walls ? 'That is chosen with the walls and the floor.' : close.length ? `No ${said} ${forgiven ? 'here' : 'yet'}. These come close:` : `No ${said} here. This is what there is:`;
  return { none, there, walls: walls && !there, tints, groups: close.length ? [{ name: 'Close to it', list: close.map((f) => f.is) }] : byKind(every) };
}

/** What goes with a piece: a few of the same taste that aren't in the room (`have`), of as many kinds as there are, and at first not of its own. */
export function goesWith(is, have, most = 6) {
  const def = CHOICE[is], order = Object.keys(KINDS), from = order.indexOf(def.kind), kinds = [...order.slice(from + 1), ...order.slice(0, from), def.kind].map((kind) => pieces().filter((o) => CHOICE[o].kind === kind && CHOICE[o].style === def.style && o !== is && !have.has(o)));
  const out = []; for (let i = 0; out.length < most && kinds.some((k) => k.length > i); i++) for (const k of kinds) if (k[i] && out.length < most) out.push(k[i]); return out;
}
