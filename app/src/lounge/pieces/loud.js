// Colour: pop, neon, the seventies and a house full of plants.
import { DoubleSide } from 'three';
import { stuff } from '../stuff.js';
import { CLAYS, LEATHERS, WOODS, hue, isColour, wood } from '../tints.js';
import { bulb } from './first.js';
import * as pop from './loud_pop.js';
import * as neon from './loud_neon.js';
import * as prints from './loud_prints.js';
import * as boho from './loud_boho.js';
import * as disco from './loud_seventies.js';
import { boucle, corduroy, foliage, glass, halo, lacquer, lantern, lazy, mirror, rattan, screen, tube, turned } from './loud_kit.js';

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

const CORDS = { caramel: ['Caramel', '#a9672c'], tobacco: ['Tobacco', '#5f3a24'], tangerine: ['Tangerine', '#c4521f'], olive: ['Olive', '#6a6a35'], cream: ['Cream', '#d8c7a6'] }, SCATTER = { caramel: '#c8501f', tobacco: '#d18a2c', tangerine: '#e6c07a', olive: '#c9762c', cream: '#b5552a' };
const SHELLED = { orange: ['Orange', '#d0561d'], red: ['Red', '#b02a26'], cream: ['Cream', '#dccdb0'], teal: ['Teal', '#1f6468'], black: ['Black', '#232326'] };
const SHAGS = { cream: ['Cream', '#e0d2b6'], tangerine: ['Tangerine', '#cc5f22'], ochre: ['Ochre', '#c08a2c'], cocoa: ['Cocoa', '#6d4630'], avocado: ['Avocado', '#76803c'] };
const LAVAS = { orange: ['Orange', '#ff5a1c'], pink: ['Pink', '#ff3f8a'], green: ['Green', '#58d63c'], blue: ['Blue', '#3f7bff'] }, WATERS = { orange: '#ffc04a', pink: '#7a4bff', green: '#2fc0c8', blue: '#7fe0ff' };
const HOODS = { orange: ['Orange', '#f2641c'], red: ['Red', '#d8281f'], white: ['White', '#f4ead6'], yellow: ['Yellow', '#f5b324'], green: ['Green', '#5f9a4a'] };
const SPLASH = { sunset: ['Sunset', '#5a2c1c'], harbour: ['Harbour', '#1d3b4c'], grove: ['Grove', '#3c4425'], sorbet: ['Sorbet', '#a5384c'] };
const splashOf = several(SPLASH, { sunset: ['#a5401f', '#d9702a', '#eca544', '#f0d9a8'], harbour: ['#2f6f78', '#8db5a2', '#ecd9ac', '#d9743a'], grove: ['#76803c', '#c3a13c', '#e9d6a4', '#c25a2a'], sorbet: ['#de6a55', '#f0a070', '#f4d3a4', '#7fae9c'] }, (t) => [turned(t, 0.03, 0.14), turned(t, 0.07, 0.28), turned(t, 0.1, 0.42), '#f0e2c4']);
const SETS = { walnut: WOODS.walnut, orange: ['Orange', '#d2581f'], white: WOODS.white };
const CORDAGE = { cotton: ['Cotton', '#e8dcc2'], ochre: ['Ochre', '#c2913e'], rust: ['Rust', '#a85a34'], charcoal: ['Charcoal', '#3b3836'] };

const SEATS = { cream: ['Cream', '#e3d8c1'], terracotta: ['Terracotta', '#b0583a'], mustard: ['Mustard', '#c4922f'], sage: ['Sage', '#8a9a72'], indigo: ['Indigo', '#33446c'] };
const FLATWOVEN = { madder: ['Madder', '#9c4028'], indigo: ['Indigo', '#2c3f5e'], saffron: ['Saffron', '#c58a2c'] }, FLATS = { madder: { dark: '#2a211f', light: '#e4d3ae', two: '#2f4f5e', three: '#c98a33' }, indigo: { dark: '#1a1f2b', light: '#e2d5b8', two: '#a2452c', three: '#c79a4a' }, saffron: { dark: '#33241d', light: '#ecdcb6', two: '#8f3a28', three: '#4c6455' } };
const kilims = lazy((t) => prints.kilim({ ...(FLATS[t] ?? FLATS.madder), field: hue(FLATWOVEN, t) }));
const WOVEN = { dusk: ['Dusk', '#c9785a'], meadow: ['Meadow', '#8f9a68'], coast: ['Coast', '#5f8590'] };
const wovenOf = several(WOVEN, { dusk: ['#f0dfba', '#a34b32', '#6b2f2a', '#d9a44a'], meadow: ['#f0e4c4', '#6d7a45', '#3f4e33', '#c9963f'], coast: ['#efe4cc', '#34586a', '#22394c', '#c98456'] }, (t) => ['#f0e2c4', turned(t, 0.01, -0.12), turned(t, 0.02, -0.24), turned(t, 0.1, 0.05)]), hills = lazy((t) => prints.hills(wovenOf(t))), sparks = lazy(() => prints.spots(boho.bulbsAt, boho.THROWN, 1.6));
const STRINGS = { warm: ['Warm', '#ffb65c'], rose: ['Rose', '#ff7f8a'], cool: ['Cool', '#a9c8ff'] };
const CANES = '#c99c62';

export const PIECES = {
  // ---------- pop ----------
  blobchair: { name: 'Blob armchair', style: 'pop', kind: 'seat', any: true, ...floor, size: [9, 9.6], high: 7.6, make: pop.blobchair, tints: LOUD, stuff: (t) => ({ cloth: boucle(hue(LOUD, t)), cord: stuff.linen(hue(LOUD, t)) }) },
  popsofa: { name: 'Shell sofa', style: 'pop', kind: 'seat', any: true, ...floor, size: [15, 8.8], high: 7.6, make: pop.popsofa, tints: SOFA, stuff: (t) => { const [one, two, three] = sofaOf(t); return { one: stuff.velvet(one), two: stuff.velvet(two), three: lacquer(three), cord: stuff.velvet(three) }; } },
  wavymirror: { name: 'Wavy mirror', style: 'pop', kind: 'wall', any: true, ...wall, size: [6, 8.8], make: pop.wavymirror, tints: LOUD, stuff: (t) => ({ frame: lacquer(hue(LOUD, t)), mirror: mirror() }) },
  checkrug: { name: 'Checkerboard rug', style: 'pop', kind: 'rug', any: true, ...floor, lies: true, size: pop.CHECKS, high: 0.5, make: pop.checkrug, tints: CHECKS, stuff: (t) => ({ rug: stuff.rug(checks(t), pop.CHECKS, true) }) },
  stacktable: { name: 'Stacked table', style: 'pop', kind: 'table', any: true, ...floor, size: [4.5, 4.5], round: true, high: 4.8, top: 4.73, make: pop.stacktable, tints: STACK, stuff: (t) => { const [one, two, three, four] = stackOf(t).map((k) => lacquer(k)); return { one, two, three, four }; } },
  mushroomlamp: { name: 'Mushroom lamp', style: 'pop', kind: 'light', any: true, ...floor, size: [6.8, 6.8], round: true, high: 8.3, make: pop.mushroomlamp, lamp: { at: [0, 6.6, 0], power: 150, up: 2, down: 0.32, reach: 1.9 }, tints: CAPS, stuff: (t, lit) => ({ stem: lacquer('#efe6d6'), shade: lantern(hue(CAPS, t), lit, { bulb: 5.7, reach: 2.1, power: 0.62 }), spots: stuff.shade('#fbf0dc', lit, { bulb: 6.6, reach: 2.6, power: 0.8, ribs: true }), bulb: bulb(lit) }) },
  smile: { name: 'Smile', style: 'pop', kind: 'wall', any: true, ...wall, size: [7.2, 7.2], make: pop.smile, tints: SMILES, stuff: (t) => ({ one: stuff.velvet(hue(SMILES, t)), two: lacquer('#1d1a1c') }) },
  cactus: { name: 'Stuffed cactus', style: 'pop', kind: 'plant', any: true, ...floor, size: [7.2, 4.2], high: 13.9, make: pop.cactus, tints: CACTI, stuff: (t) => ({ body2: stuff.velvet(hue(CACTI, t)), body: lacquer(t === 'pink' ? '#e9e0cf' : '#efb6c1'), soil: stuff.soil(), cord: stuff.linen('#f3ead6'), flower: stuff.velvet(t === 'pink' ? '#e2582f' : '#e8557f') }) },
  // ---------- neon ----------
  arcade: { name: 'Arcade machine', style: 'neon', kind: 'thing', any: true, ...floor, size: [6.6, 7.6], high: 17.3, make: neon.arcade, lamp: { at: [0, 11.4, 3.2], power: 34, up: -2, down: -2, reach: 2, colour: () => '#c86adf' }, tints: CABINETS, stuff: (t) => { const [one, two] = EDGES[t] ?? [turned(t, 0.45, 0.1), turned(t, 0.12, 0.2)]; return { side: stuff.painted(hue(CABINETS, t), 0.4), trim: lacquer(one), two: lacquer(two), dark: stuff.painted('#131317', 0.55), metal: stuff.steel('#9a9ba0'), screen: screen(prints.game(), 1.25) }; } },
  neonnote: sign('note', 'Neon note', neon.note),
  neonheart: sign('heart', 'Neon heart', neon.love),
  neondisc: sign('disc', 'Neon disc', neon.disc),
  neonbolt: sign('bolt', 'Neon lightning', neon.bolt),
  lightbars: { name: 'Light bars', style: 'neon', kind: 'light', any: true, ...floor, size: [3.8, 2.4], high: 14.3, make: neon.lightbars, lamp: { at: [0, 6.5, 1], power: 90, up: -2, down: -2, reach: 4, colour: (t) => hue(FADES, t) }, tints: FADES, stuff: (t) => ({ dark: stuff.painted('#101013', 0.45), metal: stuff.steel(), bulb: screen(fade(t), 1.7) }) },
  gamingchair: { name: 'Gaming chair', style: 'neon', kind: 'seat', any: true, ...floor, size: [8.2, 8.2], round: true, high: 14.4, make: neon.gamingchair, tints: RACERS, stuff: (t) => ({ one: stuff.leather('#1a1a1d'), two: stuff.leather(hue(RACERS, t)), cord: stuff.cord(hue(RACERS, t)), metal: stuff.steel('#8d8f95'), dark: stuff.painted('#17171a', 0.5) }) },
  synth: { name: 'Synthesiser', style: 'neon', kind: 'thing', any: true, ...floor, size: [10.8, 4.0], high: 9.8, make: neon.synth, tints: BODIES, stuff: (t) => ({ body: stuff.painted(hue(BODIES, t), 0.4), wood: stuff.walnut(), discs: stuff.inked(), metal: stuff.steel(), dark: stuff.painted('#121214', 0.6), screen: screen(prints.scope(), 1.3) }) },
  beanbag: { name: 'Beanbag', style: 'neon', kind: 'seat', any: true, ...floor, size: [8.6, 8.8], round: true, high: 5, make: neon.beanbag, tints: SACKS, stuff: (t) => ({ one: stuff.leather(hue(SACKS, t)), cord: stuff.cord(hue(SACKS, t)) }) },
  glowcube: { name: 'Cube of light', style: 'neon', kind: 'light', any: true, ...floor, size: [4.4, 4.4], high: 4.5, make: neon.glowcube, lamp: { at: [0, 3.2, 0], power: 60, up: -2, down: -2, reach: 2, colour }, tints: LIGHTS, stuff: (t, lit) => ({ shade: lantern(colour(t), lit, { bulb: 1.6, reach: 3.2, power: 0.8, core: 0.45 }), dark: stuff.painted('#0c0c0e', 0.7) }) },
  // ---------- the seventies ----------
  cordsofa: { name: 'Corduroy sofa', style: 'seventies', kind: 'seat', any: true, ...floor, size: [15, 8.8], high: 6.3, make: disco.cordsofa, tints: CORDS, stuff: (t) => ({ cloth: corduroy(hue(CORDS, t)), pillow: stuff.velvet(SCATTER[t] ?? turned(t, 0.08, 0.12)) }) },
  globechair: { name: 'Globe chair', style: 'seventies', kind: 'seat', any: true, ...floor, size: [9.6, 9.6], round: true, high: 11.1, make: disco.globechair, tints: SHELLED, stuff: (t) => ({ shell: lacquer('#eee9de'), foot: lacquer('#eee9de'), cloth: stuff.velvet(hue(SHELLED, t)), pillow: stuff.velvet(turned(hue(SHELLED, t), 0.02, 0.05)) }) },
  shagrug: { name: 'Shaggy rug', style: 'seventies', kind: 'rug', any: true, ...floor, lies: true, size: disco.SHAG, high: 0.8, make: disco.shagrug, tints: SHAGS, stuff: (t) => ({ rug: stuff.wool(turned(hue(SHAGS, t), 0, -0.12)), fringe: Object.assign(stuff.wool(hue(SHAGS, t)), { side: DoubleSide }) }) },
  lavalamp: { name: 'Lava lamp', style: 'seventies', kind: 'light', any: true, ...floor, tops: true, size: [2, 2], round: true, high: 5.1, make: disco.lavalamp, lamp: { at: [0, 2.8, 0], power: 15, up: -2, down: -2, reach: 1, colour: (t) => hue(LAVAS, t) }, tints: LAVAS, stuff: (t, lit) => ({ metal: stuff.brass('#b9bcc0'), shade: glass(WATERS[t] ?? turned(hue(LAVAS, t), 0.1), lit, 0.34), lava: lantern(hue(LAVAS, t), lit, { bulb: 1.7, reach: 2.6, power: 1.0, core: 0.25 }), dark: stuff.painted('#15110e', 0.7) }) },
  domelamp: { name: 'Plastic lamp', style: 'seventies', kind: 'light', any: true, ...floor, tops: true, size: [4.3, 4.3], round: true, high: 3.6, make: disco.domelamp, lamp: { at: [0, 3.0, 0], power: 75, up: 2, down: 0.2, reach: 1.2 }, tints: HOODS, stuff: (t, lit) => ({ body: lacquer(hue(HOODS, t)), shade: lantern(hue(HOODS, t), lit, { bulb: 2.2, reach: 0.95, power: 0.7, core: 0.4 }), bulb: bulb(lit), dark: stuff.painted('#15110e', 0.7) }) },
  bands: { name: 'Painted bands', style: 'seventies', kind: 'wall', any: true, ...wall, size: disco.BANDS, make: disco.bands, tints: SPLASH, stuff: (t) => { const [one, two, three, four, five] = splashOf(t).map((k) => stuff.painted(k, 0.75)); return { one, two, three, four, five }; } },
  tvset: { name: 'Television', style: 'seventies', kind: 'thing', any: true, ...floor, size: [7.6, 4.4], high: 11.9, make: disco.tvset, lamp: { at: [-0.8, 5.4, 3.4], power: 14, up: -2, down: -2, reach: 2, colour: () => '#b9d4dc' }, tints: SETS, stuff: (t) => ({ wood: isColour(hue(SETS, t)) && t !== 'walnut' ? lacquer(hue(SETS, t)) : wood(t), dark: stuff.painted('#1b1816', 0.5), body: stuff.painted('#d8cdb4', 0.4), screen: screen(prints.testcard(), 1.1), metal: stuff.brass('#b9bcc0') }) },
  macrame: { name: 'Macramé', style: 'seventies', kind: 'wall', any: true, ...wall, size: [6.4, 9.4], make: disco.macrame, tints: CORDAGE, stuff: (t) => ({ cord: stuff.linen(hue(CORDAGE, t)), wood: stuff.oak('#b98d5e') }) },
  // ---------- boho ----------
  peacock: { name: 'Peacock chair', style: 'boho', kind: 'seat', any: true, ...floor, size: [10.4, 8.4], high: 14.4, make: boho.peacock, tints: SEATS, stuff: (t) => ({ cane: stuff.clay(CANES), weave: rattan('#cfa468'), cloth: stuff.linen(hue(SEATS, t)) }) },
  hangingchair: { name: 'Hanging chair', style: 'boho', kind: 'seat', any: true, ...floor, size: [9.2, 8.8], round: true, high: boho.CEILING, make: boho.hangingchair, tints: SEATS, stuff: (t) => ({ cane: stuff.clay(CANES), weave: rattan('#cfa468'), cloth: stuff.linen(hue(SEATS, t)), rope: stuff.linen('#d9c8a4'), metal: stuff.steel('#8b8d92') }) },
  kilim: { name: 'Layered kilim', style: 'boho', kind: 'rug', any: true, ...floor, lies: true, size: prints.KILIM.sheet, high: 0.3, make: boho.kilim, tints: FLATWOVEN, stuff: (t) => ({ rug: stuff.rug(kilims(t), prints.KILIM.sheet), fringe: stuff.linen('#ddcba4') }) },
  pouf: { name: 'Pouf', style: 'boho', kind: 'seat', any: true, ...floor, size: [6.1, 6.1], round: true, high: 3.5, make: boho.pouf, tints: { ...LEATHERS, white: ['White', '#dcd3c2'] }, stuff: (t) => { const k = t === 'white' ? '#dcd3c2' : hue(LEATHERS, t); return { leather: stuff.leather(k), cord: stuff.linen(t === 'white' ? '#b9a98c' : '#e6d3a8') }; } },
  figtree: { name: 'Fiddle-leaf fig', style: 'boho', kind: 'plant', any: true, ...floor, size: [6.4, 6.4], round: true, high: 17.6, make: boho.figtree, tints: CLAYS, stuff: (t) => ({ body: stuff.clay(hue(CLAYS, t)), soil: stuff.soil(), green: foliage() }) },
  pots: { name: 'Three potted plants', style: 'boho', kind: 'plant', any: true, ...floor, size: [7.4, 6.0], high: 5.2, make: boho.pots, tints: CLAYS, stuff: (t) => ({ body: stuff.clay(hue(CLAYS, t)), two: stuff.glazed(t === 'white' ? '#b9754f' : '#d9cfb9'), three: stuff.glazed(t === 'ink' ? '#c0863c' : '#33505a'), soil: stuff.soil(), green: foliage() }) },
  trailing: { name: 'Hanging plant', style: 'boho', kind: 'plant', any: true, ...floor, hangs: 15.6, size: [4.4, 4.4], round: true, high: 3, make: boho.trailing, tints: CLAYS, stuff: (t) => ({ body: stuff.glazed(hue(CLAYS, t)), soil: stuff.soil(), green: foliage(), cord: stuff.linen('#e0d2b2') }) },
  fairylights: { name: 'String of lights', style: 'boho', kind: 'light', any: true, ...wall, size: boho.STRING, make: boho.fairylights, lamp: { at: [0, 0, 1.6], power: 40, up: -2, down: -2, reach: 6, colour: (t) => hue(STRINGS, t) }, tints: STRINGS, stuff: (t, lit) => ({ dark: stuff.painted('#1f2a22', 0.7), metal: stuff.brass(), bulb: tube(hue(STRINGS, t), 1.6), fringe: halo(sparks('all'), hue(STRINGS, t), lit, 0.8) }) },
  weaving: { name: 'Woven hanging', style: 'boho', kind: 'wall', any: true, ...wall, size: [6.2, 9.2], make: boho.weaving, tints: WOVEN, stuff: (t) => { const [, light, , , low] = wovenOf(t); return { print: stuff.print(hills(t), prints.HANGING), wood: stuff.oak('#b98d5e'), cord: stuff.wool(light), wool: stuff.wool(low) }; } },
  guitar: { name: 'Guitar on a stand', style: 'boho', kind: 'thing', any: true, ...floor, size: [4.2, 4.0], high: 11.8, make: boho.guitar, tints: { spruce: ['Spruce', '#d9a860'], cedar: ['Cedar', '#a8623a'], black: ['Black', '#1d1b1b'] }, stuff: (t) => ({ oak: t === 'spruce' || t === 'cedar' ? stuff.walnut({ spruce: '#e3b26a', cedar: '#b06a40' }[t], 0.6) : lacquer(t === 'black' ? '#1d1b1b' : t), walnut: stuff.walnut('#5a3220', 0.6), discs: stuff.inked(), dark: stuff.painted('#17130f', 0.6), metal: stuff.brass('#b9bcc0') }) },
};
