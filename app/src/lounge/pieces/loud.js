// Colour: pop, neon, the seventies and a house full of plants.
import { stuff } from '../stuff.js';
import { hue, isColour } from '../tints.js';
import { bulb } from './first.js';
import * as pop from './loud_pop.js';
import * as neon from './loud_neon.js';
import * as prints from './loud_prints.js';
import { boucle, halo, lacquer, lantern, lazy, mirror, screen, tube, turned } from './loud_kit.js';

const floor = { floor: true }, wall = { wall: true };
// Pieces of several colours: a tint is the name and the first of them, `more` the others. With a colour of one's own the others follow from it.
const several = (tints, more, own) => (t) => (isColour(t) ? [t, ...own(t)] : [tints[t][1], ...more[t]]);

const LOUD = { bubblegum: ['Bubblegum', '#e8799c'], cobalt: ['Cobalt', '#2a48b8'], tomato: ['Tomato', '#d4432c'], butter: ['Butter', '#edc55a'], lilac: ['Lilac', '#a990d6'], jade: ['Jade', '#2f9478'] };
const SOFA = { sherbet: ['Sherbet', '#d93a63'], poolside: ['Poolside', '#2b57c4'], garden: ['Garden', '#2c8f70'], sundae: ['Sundae', '#efb6c1'] };
const sofaOf = several(SOFA, { sherbet: ['#f0803a', '#b7a0e0'], poolside: ['#ea5a3c', '#f2c659'], garden: ['#f0a3b8', '#5b2b6e'], sundae: ['#7a2f3a', '#f0dfc0'] }, (t) => [turned(t, 0.09, 0.06), turned(t, 0.62, 0.05, -0.1)]);
const CHECKS = { cream: ['Cream and ink', '#23232b'], cherry: ['Cherry and pink', '#c9303a'], lagoon: ['Blue and butter', '#2c50b4'], lilac: ['Lilac and olive', '#ab93d8'] };
const checksOf = several(CHECKS, { cream: ['#efe6d4', '#23232b'], cherry: ['#f0b3bd', '#c9303a'], lagoon: ['#f0d488', '#2c50b4'], lilac: ['#6d6b2f', '#ab93d8'] }, (t) => ['#efe6d4', t]), checks = lazy((t) => prints.checks(checksOf(t)));
const STACK = { primary: ['Primary', '#d8452e'], sorbet: ['Sorbet', '#f0a0b4'], night: ['Night', '#24305c'] };
const stackOf = several(STACK, { primary: ['#2a4fc0', '#f0c04a', '#efe8da'], sorbet: ['#8fc7b2', '#c3aee6', '#f3d483'], night: ['#d9603a', '#e8dcc4', '#24305c'] }, (t) => [turned(t, 0.45), turned(t, 0.12, 0.08), '#efe8da']);
const CAPS = { tangerine: ['Tangerine', '#ff7a2e'], rose: ['Rose', '#ff6d8e'], honey: ['Honey', '#ffb545'], mint: ['Mint', '#7fd6ae'] };
const SMILES = { sunny: ['Sunny', '#f2c02e'], pink: ['Pink', '#ee8fae'], sky: ['Sky', '#7db2e6'], lime: ['Lime', '#b4cf45'] };
const CACTI = { green: ['Green', '#3f8a52'], pink: ['Pink', '#e4779a'], cobalt: ['Cobalt', '#2f50be'], ochre: ['Ochre', '#d99a2e'] };

const LIGHTS = { pink: ['Pink', '#ff2f7e'], blue: ['Blue', '#2f7dff'], violet: ['Violet', '#8a3dff'], amber: ['Amber', '#ff8a1f'], mint: ['Mint', '#1fe0a0'], red: ['Red', '#ff2a2a'] };
const glow = lazy((kind) => prints.glowOf(neon.SIGNS[kind])), colour = (t) => hue(LIGHTS, t);
const sign = (kind, name, make) => ({ name, style: 'neon', kind: 'wall', any: true, ...wall, size: neon.SIGNS[kind].size, make, lamp: { at: [0, 0, 1.4], power: 60, up: -2, down: -2, reach: 2, colour }, tints: LIGHTS, stuff: (t, lit) => ({ bulb: tube(colour(t)), shade: tube(turned(colour(t), t === 'pink' ? 0.55 : 0.14)), fringe: halo(glow(kind), colour(t), lit), dark: stuff.painted('#0d0d10', 0.5), metal: stuff.steel('#8b8d92') }) });
const FADES = { dusk: ['Dusk', '#ff4fa0'], ice: ['Ice', '#38b6ff'], ember: ['Ember', '#ff6a2a'], aurora: ['Aurora', '#35e0a0'] };
const fadeOf = several(FADES, { dusk: ['#a044ff', '#3a5cff'], ice: ['#7a6bff', '#d04fff'], ember: ['#ff3d5a', '#b52aff'], aurora: ['#28b4e8', '#6a4bff'] }, (t) => [t, turned(t, 0.12)]), fade = lazy((t) => prints.fade(fadeOf(t)));
const CABINETS = { violet: ['Violet', '#2a1a4c'], red: ['Red', '#7c1f28'], teal: ['Teal', '#12494e'], black: ['Black', '#1a1a1f'] }, EDGES = { violet: ['#f0457e', '#f2b04a'], red: ['#f2c04e', '#efe4d0'], teal: ['#f0764a', '#efdcae'], black: ['#38c6d0', '#e8468c'] };
const RACERS = { red: ['Red', '#b3262e'], violet: ['Violet', '#6a3fb0'], blue: ['Blue', '#2457b8'], white: ['White', '#dcdad6'], lime: ['Lime', '#9bbf2e'] };
const SACKS = { plum: ['Plum', '#4a2a55'], cobalt: ['Cobalt', '#27409c'], black: ['Black', '#1f1f23'], coral: ['Coral', '#d2604c'], sand: ['Sand', '#b59a78'] };
const BODIES = { ink: ['Ink', '#23242a'], cream: ['Cream', '#d9d0bd'], mint: ['Mint', '#7fb8a6'], red: ['Red', '#a8302c'] };

export const PIECES = {
  // ---------- pop ----------
  blobchair: { name: 'Blob armchair', style: 'pop', kind: 'seat', any: true, ...floor, size: [9.2, 9.2], high: 7.6, make: pop.blobchair, tints: LOUD, stuff: (t) => ({ cloth: boucle(hue(LOUD, t)), cord: stuff.linen(hue(LOUD, t)) }) },
  popsofa: { name: 'Shell sofa', style: 'pop', kind: 'seat', any: true, ...floor, size: [20.4, 8.8], high: 7.6, make: pop.popsofa, tints: SOFA, stuff: (t) => { const [one, two, three] = sofaOf(t); return { one: stuff.velvet(one), two: stuff.velvet(two), three: lacquer(three), cord: stuff.velvet(three) }; } },
  wavymirror: { name: 'Wavy mirror', style: 'pop', kind: 'wall', any: true, ...wall, size: [6, 8.8], make: pop.wavymirror, tints: LOUD, stuff: (t) => ({ frame: lacquer(hue(LOUD, t)), mirror: mirror() }) },
  checkrug: { name: 'Checkerboard rug', style: 'pop', kind: 'rug', any: true, ...floor, lies: true, size: pop.CHECKS, high: 0.5, make: pop.checkrug, tints: CHECKS, stuff: (t) => ({ rug: stuff.rug(checks(t), pop.CHECKS, true) }) },
  stacktable: { name: 'Stacked table', style: 'pop', kind: 'table', any: true, ...floor, size: [4.5, 4.5], round: true, high: 4.8, top: 4.73, make: pop.stacktable, tints: STACK, stuff: (t) => { const [one, two, three, four] = stackOf(t).map((k) => lacquer(k)); return { one, two, three, four }; } },
  mushroomlamp: { name: 'Mushroom lamp', style: 'pop', kind: 'light', any: true, ...floor, size: [6.8, 6.8], round: true, high: 8.3, make: pop.mushroomlamp, lamp: { at: [0, 6.6, 0], power: 150, up: 2, down: 0.32, reach: 1.9 }, tints: CAPS, stuff: (t, lit) => ({ stem: lacquer('#efe6d6'), shade: lantern(hue(CAPS, t), lit, { bulb: 5.7, reach: 2.1, power: 0.62 }), spots: stuff.shade('#fbf0dc', lit, { bulb: 6.6, reach: 2.6, power: 0.8, ribs: true }), bulb: bulb(lit) }) },
  smile: { name: 'Smile', style: 'pop', kind: 'wall', any: true, ...wall, size: [7.2, 7.2], make: pop.smile, tints: SMILES, stuff: (t) => ({ one: stuff.velvet(hue(SMILES, t)), two: lacquer('#1d1a1c') }) },
  cactus: { name: 'Stuffed cactus', style: 'pop', kind: 'plant', any: true, ...floor, size: [6.4, 4.2], high: 13.6, make: pop.cactus, tints: CACTI, stuff: (t) => ({ body2: stuff.velvet(hue(CACTI, t)), body: lacquer(t === 'pink' ? '#e9e0cf' : '#efb6c1'), soil: stuff.soil(), cord: stuff.linen('#f3ead6'), flower: stuff.velvet(t === 'pink' ? '#e2582f' : '#e8557f') }) },
  // ---------- neon ----------
  arcade: { name: 'Arcade machine', style: 'neon', kind: 'thing', any: true, ...floor, size: [6.6, 7.6], high: 17.3, make: neon.arcade, lamp: { at: [0, 11.4, 3.2], power: 34, up: -2, down: -2, reach: 2, colour: () => '#c86adf' }, tints: CABINETS, stuff: (t) => { const [one, two] = EDGES[t] ?? [turned(t, 0.45, 0.1), turned(t, 0.12, 0.2)]; return { side: stuff.painted(hue(CABINETS, t), 0.4), trim: lacquer(one), two: lacquer(two), dark: stuff.painted('#131317', 0.55), metal: stuff.steel('#9a9ba0'), screen: screen(prints.game(), 1.25) }; } },
  neonnote: sign('note', 'Neon note', neon.note),
  neonheart: sign('heart', 'Neon heart', neon.love),
  neondisc: sign('disc', 'Neon disc', neon.disc),
  neonbolt: sign('bolt', 'Neon lightning', neon.bolt),
  lightbars: { name: 'Light bars', style: 'neon', kind: 'light', any: true, ...floor, size: [3.8, 2.4], high: 14.3, make: neon.lightbars, lamp: { at: [0, 6.5, 1], power: 90, up: -2, down: -2, reach: 4, colour: (t) => hue(FADES, t) }, tints: FADES, stuff: (t) => ({ dark: stuff.painted('#101013', 0.45), metal: stuff.steel(), bulb: screen(fade(t), 1.7) }) },
  gamingchair: { name: 'Gaming chair', style: 'neon', kind: 'seat', any: true, ...floor, size: [7.8, 7.8], round: true, high: 14.4, make: neon.gamingchair, tints: RACERS, stuff: (t) => ({ one: stuff.leather('#1a1a1d'), two: stuff.leather(hue(RACERS, t)), cord: stuff.cord(hue(RACERS, t)), metal: stuff.steel('#8d8f95'), dark: stuff.painted('#17171a', 0.5) }) },
  synth: { name: 'Synthesiser', style: 'neon', kind: 'thing', any: true, ...floor, size: [10.8, 4.0], high: 9.8, make: neon.synth, tints: BODIES, stuff: (t) => ({ body: stuff.painted(hue(BODIES, t), 0.4), wood: stuff.walnut(), discs: stuff.inked(), metal: stuff.steel(), dark: stuff.painted('#121214', 0.6), screen: screen(prints.scope(), 1.3) }) },
  beanbag: { name: 'Beanbag', style: 'neon', kind: 'seat', any: true, ...floor, size: [8.6, 8.8], round: true, high: 6.2, make: neon.beanbag, tints: SACKS, stuff: (t) => ({ one: stuff.leather(hue(SACKS, t)), cord: stuff.cord(hue(SACKS, t)) }) },
  glowcube: { name: 'Cube of light', style: 'neon', kind: 'light', any: true, ...floor, size: [4.4, 4.4], high: 4.5, make: neon.glowcube, lamp: { at: [0, 3.2, 0], power: 60, up: -2, down: -2, reach: 2, colour }, tints: LIGHTS, stuff: (t, lit) => ({ shade: lantern(colour(t), lit, { bulb: 1.6, reach: 3.2, power: 0.8, core: 0.45 }), dark: stuff.painted('#0c0c0e', 0.7) }) },
};
