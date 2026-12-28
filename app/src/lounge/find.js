// Finding a piece: what each goes by, in the words people use, and what comes close to what there isn't. How the pieces are laid out follows from here too, by kind. Nothing
// is counted on: there may be any number of pieces, of kinds, and of tastes.
import { KINDS, PARTS, PIECES } from './pieces.js';

// The tastes, and what else they are called.
export const STYLES = {
  library: ['Library', 'classic', 'old', 'english'], cabin: ['Cabin', 'rustic', 'mountain', 'winter'], deco: ['Art deco', 'twenties', 'elegant', 'gatsby'], white: ['White studio', 'modern', 'minimal', 'office'], tearoom: ['Tearoom', 'japanese', 'zen'],
  fifties: ['Fifties', 'retro', 'vintage', 'mid century'], loft: ['Loft', 'industrial', 'factory'], pop: ['Pop', 'colourful', 'fun'], neon: ['Neon', 'gaming', 'cyber'], seventies: ['Seventies', 'retro', 'vintage', 'disco'], boho: ['Boho', 'bohemian', 'hippie'],
};
export const styleOf = (def) => (def.style ? STYLES[def.style]?.[0] ?? def.style : 'Basics');
// What people look for and there is none of, and what comes closest. A piece that goes by such a word one day is found by it, and this is no longer asked.
const NEAR = {
  bed: ['lounger', 'modular', 'cushion', 'sofa'], mattress: ['cushion', 'tatami', 'modular'], curtain: ['screen', 'weaving', 'macrame'], blind: ['screen', 'weaving'], window: ['poster', 'frame', 'wavymirror', 'sunburst'], door: ['screen', 'bookcase'],
  piano: ['synth', 'guitar'], drum: ['guitar', 'synth', 'speaker'], flower: ['pots', 'monstera', 'trailing', 'bonsai'], vase: ['pots', 'teaset', 'plinth'], dresser: ['bookcase', 'pipeshelf', 'crate'], drawer: ['desk', 'bookcase', 'crate'], wardrobe: ['bookcase', 'screen', 'pipeshelf'],
  cabinet: ['bookcase', 'pipeshelf', 'wallshelf'], cupboard: ['bookcase', 'pipeshelf', 'wallshelf'], chest: ['crate', 'logbasket', 'bookcase'], animal: ['hiderug', 'cactus'], cat: ['cushion', 'hiderug'], dog: ['cushion', 'hiderug'], fan: ['starlamp', 'factorylamp'], kitchen: ['barcart', 'teaset', 'desk'], radio: ['speaker', 'gramophone', 'tvset'],
};

const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), split = (s) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// One of several, and several of one: sofas, shelves, bodies.
const one = (w) => (w.length < 4 ? w : w.replace(/ies$/, 'y').replace(/ves$/, 'f').replace(/([^s])s$/, '$1'));
const begins = (word, q) => word.startsWith(q) || one(word).startsWith(one(q));
// Whether it begins as `q` does, but for one letter that is wrong, missing, too many, or has changed places with the next.
export function nearly(word, q) {
  let i = 0; while (i < q.length && word[i] === q[i]) i++; if (i >= q.length) return true;
  const rest = (a, b) => word.startsWith(q.slice(b), a); return rest(i + 1, i + 1) || rest(i, i + 1) || rest(i + 1, i) || (word[i] === q[i + 1] && word[i + 1] === q[i] && rest(i + 2, i + 2));
}

// All the words of a piece, those that say most first: its name, what else it's called, its kind, its taste. Its colours are apart, as the picture shows only one of them.
const known = new WeakMap();
function wordsOf(def) {
  let w = known.get(def); if (!w) known.set(def, w = { by: [split(def.name), (def.also ?? []).flatMap(split), split(`${KINDS[def.kind] ?? ''} ${def.part ?? ''}`), (def.style ? STYLES[def.style] ?? [def.style] : ['Basics']).flatMap(split)], tints: Object.values(def.tints).flatMap(([name]) => split(name)) });
  return w;
}
const FAR = 9, rank = (def, q, same) => { const at = wordsOf(def).by.findIndex((words) => words.some((w) => same(w, q))); return at < 0 ? FAR : at; };

/** Everything that can be put into a room, by kind, and in the order the kinds have. */
export function pieces() { const order = Object.keys(KINDS), at = (is) => order.indexOf(PIECES[is].kind); return Object.keys(PIECES).filter((is) => !PIECES[is].fixed).sort((a, b) => at(a) - at(b)); }

const MANY = 30; // pieces of a kind, and with more of them it is laid out in parts
/** Under headings: `list` is of pieces, or of whatever has one, as `of` says. */
export function byKind(list, of = (x) => PIECES[x]) {
  const out = []; for (const [kind, name] of Object.entries(KINDS)) {
    const mine = list.filter((x) => of(x).kind === kind); if (!mine.length) continue; const parts = mine.length > MANY ? PARTS[kind] ?? [] : [];
    if (!parts.length) { out.push({ kind, name, list: mine }); continue; }
    for (const p of [...parts, undefined]) { const those = mine.filter((x) => (p ? of(x).part === p : !parts.includes(of(x).part))); if (those.length) out.push({ kind, name: p ?? `More ${name.toLowerCase()}`, list: those }); }
  }
  return out;
}

/**
 * What goes by these words, whatever its kind. There is always something: `none` says of what there is nothing, and then the rest is what comes close, or simply all.
 * With a `style` only that is looked through, unless there is nothing in it.
 */
export function find(text, style = '') {
  const typed = split(text), every = pieces(), all = style ? every.filter((is) => styleOf(PIECES[is]) === style) : every; if (!typed.length) return { groups: byKind(all) };
  const look = (list) => {
    // One wrong letter is forgiven, but only in a word that nothing begins with.
    const same = typed.map((q) => (q.length < 5 || every.some((is) => rank(PIECES[is], q, begins) < FAR || wordsOf(PIECES[is]).tints.includes(q)) ? begins : nearly));
    const found = list.map((is) => ({ is, ranks: typed.map((q, i) => rank(PIECES[is], q, same[i])) })), sum = (f) => f.ranks.reduce((a, b) => a + b, 0), right = found.filter((f) => f.ranks.every((r) => r < FAR)).sort((a, b) => sum(a) - sum(b)).map((f) => f.is);
    const hues = typed.filter((q) => every.some((is) => wordsOf(PIECES[is]).tints.includes(q))), dyed = hues.length ? found.filter((f) => !right.includes(f.is) && f.ranks.every((r, i) => r < FAR || wordsOf(PIECES[f.is]).tints.includes(typed[i]))).map((f) => f.is) : [];
    return [right.length && { name: 'Found', list: right }, dyed.length && { name: `${right.length ? 'Also in' : 'In'} ${hues.join(' and ')}`, list: dyed }].filter(Boolean);
  };
  let groups = look(all); if (groups.length) return { groups };
  if (style && (groups = look(every)).length) return { none: `Nothing like that in ${style}. Elsewhere there is:`, groups };
  // Of what there isn't, or not in so many words.
  const said = text.trim(), close = [...new Set(typed.flatMap((q) => NEAR[one(q)] ?? NEAR[Object.keys(NEAR).find((k) => q.length > 3 && (k.startsWith(q) || (q.length > 4 && nearly(k, q))))] ?? []))].filter((is) => PIECES[is] && !PIECES[is].fixed), some = typed.length > 1 ? every.filter((is) => typed.some((q) => rank(PIECES[is], q, begins) < FAR)) : [], list = [...new Set([...close, ...some])];
  return list.length ? { none: `No ${said} yet. These come close:`, groups: [{ name: 'Close to it', list }] } : { none: `No ${said} here. This is what there is:`, groups: byKind(every) };
}

/** What goes with a piece: a few of the same taste that aren't in the room (`have`), of as many kinds as there are, and at first not of its own. */
export function goesWith(is, have, most = 6) {
  const def = PIECES[is], order = Object.keys(KINDS), from = order.indexOf(def.kind), kinds = [...order.slice(from + 1), ...order.slice(0, from), def.kind].map((kind) => pieces().filter((o) => PIECES[o].kind === kind && PIECES[o].style === def.style && o !== is && !have.has(o)));
  const out = []; for (let i = 0; out.length < most && kinds.some((k) => k.length > i); i++) for (const k of kinds) if (k[i] && out.length < most) out.push(k[i]); return out;
}
