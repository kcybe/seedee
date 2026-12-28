// Calm and light: the white studio, the tearoom, the house of the fifties and the loft.
import { larger } from '../shape.js';
import { stuff } from '../stuff.js';
import { CLAYS, LEATHERS, WOODS, hue, wood } from '../tints.js';
import { bulb } from './first.js';
import * as white from './modern_white.js';
import * as tea from './modern_tea.js';
import * as fifties from './modern_fifties.js';
import * as loft from './modern_loft.js';
import * as prints from './modern_prints.js';

const PALE = { white: WOODS.white, oak: WOODS.oak, walnut: WOODS.walnut, black: WOODS.black };
const WOODS_ = { oak: WOODS.oak, walnut: WOODS.walnut, black: WOODS.black, white: WOODS.white };
const INDIGO = { indigo: ['Indigo', '#2e3f5c'], rice: ['Rice', '#d8cfba'], persimmon: ['Persimmon', '#b5522c'], moss: ['Moss', '#66704a'] };
const HIDES = { black: LEATHERS.black, cognac: LEATHERS.cognac, olive: ['Olive', '#50502c'], cream: ['Cream', '#cbbb9d'] };
const ply = (t) => ({ wood: stuff.walnut('#76482b', 0.4), woodedge: stuff.oak('#b98a56'), leather: stuff.leather(hue(HIDES, t)), cord: stuff.cord(hue(HIDES, t)) });
const CLAYS_ = { white: CLAYS.white, ink: CLAYS.ink, ochre: CLAYS.ochre, terracotta: CLAYS.terracotta };
const TANS = { tan: ['Tan', '#8f5a30'], black: LEATHERS.black, oxblood: LEATHERS.oxblood, olive: ['Olive', '#50502c'] };
const PAINTS = { black: ['Black', '#1f2022'], green: ['Green', '#2f4a3d'], red: ['Red', '#9c2f22'], cream: ['Cream', '#ddd3bd'] };
const raw = (t) => (t === 'oak' ? stuff.walnut('#a87b50', 0.12) : wood(t));
const SEATS = { fog: ['Fog', '#aab0b3'], ink: ['Ink', '#2b323b'], sage: ['Sage', '#83917c'], coral: ['Coral', '#d1583c'] };
const LIGHT = { chalk: ['Chalk', '#dedbd3'], fog: ['Fog', '#a7adb0'], sand: ['Sand', '#c8b294'], ink: ['Ink', '#343b45'] };
const SHELLS = { white: ['White', '#ecebe6'], sage: ['Sage', '#8c9c86'], mustard: ['Mustard', '#cf9a34'], ink: ['Ink', '#262b32'] };
const METALS = { chrome: ['Chrome', '#c9ccd0'], black: ['Black', '#1c1d1f'], brass: ['Brass', '#c79a55'] };
const metal = (t) => (t === 'black' ? stuff.painted('#1c1d1f', 0.42) : stuff.brass(METALS[t][1])), chrome = () => stuff.brass('#c9ccd0'), black = () => stuff.painted('#17181a', 0.5), enamel = (c = '#eceae5') => stuff.painted(c, 0.42);
const floor = (kind, name, size, high, make, tints, how, more) => ({ kind, name, floor: true, size, high, make, tints, stuff: how, ...more }), any = { any: true }, round = { round: true };

export const PIECES = {
  // ---------- the white studio ----------
  desk: floor('table', 'Desk', [14.1, 6.9], 7.3, white.desk, PALE, (t) => ({ wood: wood(t), metal: t === 'white' || t === 'oak' ? enamel() : black(), dark: stuff.painted('#26272a', 0.9) }), { any: true, top: 7.3 }),
  taskchair: floor('seat', 'Office chair', [6.8, 6.8], 10, white.taskchair, SEATS, (t) => ({ cloth: stuff.linen(hue(SEATS, t)), frame: enamel(t === 'ink' ? '#1d1e21' : '#eceae5'), metal: chrome(), dark: black() }), { ...any, ...round }),
  shellchair: floor('seat', 'Shell chair', [5.0, 5.4], 8.5, white.shellchair, SHELLS, (t) => ({ shell: stuff.painted(hue(SHELLS, t), 0.36), wood: stuff.oak('#d0a878'), metal: black(), dark: black() }), any),
  modular: floor('seat', 'Low sofa', [19.6, 8.8], 6.6, white.modular, LIGHT, (t) => ({ cloth: stuff.linen(hue(LIGHT, t)), cord: stuff.linen(hue(LIGHT, t)), pillow: stuff.linen({ chalk: '#a9adab', fog: '#e3e0d8', sand: '#efe9dc', ink: '#b9b5aa' }[t] ?? '#e3e0d8'), dark: stuff.painted('#151517', 0.9) }), any),
  arclamp: floor('light', 'Arc lamp', [3.2, 3.2], 16.4, white.arclamp, METALS, (t, lit) => ({ stone: stuff.glazed(t === 'black' ? '#dcdad5' : '#26272a'), metal: metal(t), shade: stuff.shade('#f3efe6', lit, { bulb: 13.2, reach: 1.4, power: 0.8 }), bulb: bulb(lit) }), { ...round, over: white.ARC, lamp: { at: [white.ARC[0], 12.9, 0], power: 210, up: 2, down: 0.42, reach: 1.9 } }),
  plinth: floor('thing', 'Sculpture', [3.4, 3.4], 10.4, white.plinth, { plaster: ['Plaster', '#efece5'], ink: ['Ink', '#23262b'], ultramarine: ['Ultramarine', '#2438a8'], terracotta: CLAYS.terracotta }, (t) => ({ body: stuff.painted('#efede8', 0.6), dark: stuff.painted('#1a1a1c', 0.9), object: stuff.clay(hue({ plaster: ['', '#efece5'], ink: ['', '#23262b'], ultramarine: ['', '#2438a8'], terracotta: CLAYS.terracotta }, t)) }), any),
  laptop: floor('thing', 'Laptop', [3.4, 3.0], 2.3, white.laptop, { silver: ['Silver', '#c3c6ca'], graphite: ['Graphite', '#55585d'] }, (t) => ({ metal: stuff.steel(t === 'silver' ? '#c3c6ca' : '#55585d'), keys: stuff.painted(t === 'silver' ? '#e9e9ea' : '#2a2b2e', 0.6), dark: stuff.painted('#0c0d0f', 0.5), print: stuff.print(prints.hills('morning'), white.SCREEN) }), { tops: true }),
  wallshelf: { name: 'Wall shelf', kind: 'wall', any: true, wall: true, size: white.SHELF, make: white.wallshelf, tints: PALE, stuff: (t) => ({ wood: wood(t), discs: stuff.inked(), clay: stuff.clay('#e9e4da'), leaf: stuff.leaf('#4d7a3e', '#a9c27a') }) },

  // ---------- the tearoom ----------
  lowtable: floor('table', 'Low table', [12.4, 7], 3.4, tea.lowtable, WOODS_, (t) => ({ wood: wood(t), wedge: stuff.painted(t === 'black' ? '#8a6a48' : '#4a2f1f', 0.6) }), { any: true, top: 3.42 }),
  floorchair: floor('seat', 'Floor chair', [4.8, 6.4], 4.9, tea.floorchair, INDIGO, (t) => ({ wood: stuff.oak('#cfa673'), woodedge: stuff.oak('#a87c4c'), cloth: stuff.linen(hue(INDIGO, t)) }), any),
  tatami: floor('rug', 'Tatami', tea.MATS, 0.32, tea.tatami, { green: ['Green', '#b9b083'], straw: ['Straw', '#cdb27c'], ash: ['Ash', '#b8b1a1'] }, (t, lit, map, by) => ({ rug: stuff.rug(prints.mats(t, by), larger(tea.MATS, by), false) }), { lies: true }),
  andon: floor('light', 'Standing lantern', [3.3, 3.3], 8.6, tea.andon, { oak: WOODS.oak, walnut: WOODS.walnut, black: WOODS.black }, (t, lit) => ({ wood: wood(t), shade: stuff.shade('#f4ebd8', lit, { bulb: 4.4, reach: 3.2, power: 0.8, ribs: true, warm: '#ffc68c' }), bulb: bulb(lit) }), { any: true, lamp: { at: [0, 4.6, 0], power: 135, up: -2, down: -2, reach: 2.4 } }),
  screen: floor('thing', 'Slatted screen', [14.2, 2.2], 15.4, tea.screen, WOODS_, (t) => ({ wood: wood(t), brass: stuff.brass() }), any),
  bonsai: floor('plant', 'Bonsai', [4.6, 2.6], 5.2, tea.bonsai, { ink: CLAYS.ink, terracotta: CLAYS.terracotta, white: CLAYS.white, moss: ['Moss', '#5d6b4a'] }, (t) => ({ body: stuff.glazed(hue({ ...CLAYS, moss: ['', '#5d6b4a'] }, t)), soil: stuff.wool('#4a5a2c'), bark: stuff.clay('#6b5140'), leaf: stuff.leaf('#3a6236', '#8fae5c'), heart: stuff.wool('#2d4a2a') }), { any: true, tops: true }),
  teaset: floor('thing', 'Tea on a tray', [4.6, 3.3], 1.5, tea.teaset, { rust: ['Rust', '#8a4327'], ink: CLAYS.ink, celadon: ['Celadon', '#8fa893'], white: CLAYS.white }, (t) => ({ wood: stuff.walnut('#4c2f20', 0.3), clay: stuff.clay(hue({ rust: ['', '#8a4327'], ...CLAYS, celadon: ['', '#8fa893'] }, t)), cup: stuff.glazed('#e6e0d2'), tea: stuff.glazed('#8d8a34') }), { any: true, tops: true }),

  // ---------- the fifties ----------
  lounger: floor('seat', 'Lounge chair', [9.1, 9.0], 9.1, fifties.lounger, HIDES, (t) => ({ ...ply(t), metal: chrome() }), any),
  footstool: floor('seat', 'Footstool', [5.6, 4.4], 3.9, fifties.footstool, HIDES, ply, any),
  coffeetable: floor('table', 'Coffee table', [13, 5.8], 4.1, fifties.coffeetable, WOODS, (t) => ({ wood: wood(t), brass: stuff.brass(), discs: stuff.inked() }), { any: true, top: 4.1 }),
  starlamp: floor('light', 'Star lamp', [7.2, 7.2], 6.8, fifties.starlamp, { brass: METALS.brass, chrome: METALS.chrome, black: METALS.black }, (t, lit) => ({ brass: metal(t), dark: black(), bulb: bulb(lit) }), { ...round, hangs: 16.4, lamp: { at: [0, 0, 0], power: 230, up: -2, down: -2, reach: 3.4 } }),
  starclock: { name: 'Star clock', kind: 'wall', any: true, wall: true, size: [fifties.STAR, fifties.STAR], make: fifties.starclock, tints: WOODS, stuff: (t) => ({ wood: wood(t), brass: stuff.brass(), face: enamel(t === 'white' ? '#2a2c30' : '#efe9dc'), dark: t === 'white' ? stuff.painted('#efe9dc') : black() }) },
  atomrug: floor('rug', 'Wool rug', fifties.ATOM, 0.4, fifties.atomrug, { mustard: ['Mustard', '#c98f2b'], teal: ['Teal', '#2d5558'], charcoal: ['Charcoal', '#34363a'] }, (t, lit, map, by) => ({ rug: stuff.rug(prints.atoms(t, by), larger(fifties.ATOM, by), true) }), { lies: true }),
  rubberplant: floor('plant', 'Rubber plant', [4.2, 4.2], 12.8, fifties.rubberplant, CLAYS_, (t) => ({ body: stuff.glazed(hue(CLAYS, t)), wood: stuff.walnut('#76482b', 0.3), soil: stuff.soil(), bud: stuff.leaf('#8f2f2a', '#c25a48'), leaf: stuff.leaf('#1c4128', '#5e8a4a') }), { ...any, ...round }),

  // ---------- the loft ----------
  loftsofa: floor('seat', 'Steel-framed sofa', [19.4, 9.0], 7.6, loft.sofa, TANS, (t) => ({ leather: stuff.leather(hue(TANS, t), t === 'tan' ? '#bd8a58' : undefined), cord: stuff.cord(hue(TANS, t)), metal: stuff.steel('#2a2b2e'), strap: stuff.cord('#3b2417') }), any),
  pipeshelf: floor('storage', 'Pipe shelves', [12.6, 3.8], 18, loft.shelves, WOODS_, (t) => ({ wood: raw(t), metal: stuff.steel('#3a3b3e'), discs: stuff.inked(), clay: stuff.clay('#8d5a3c'), leaf: stuff.leaf('#47703a', '#9dba70') }), any),
  stool: floor('seat', 'Workshop stool', [3.8, 3.8], 6.5, loft.stool, PAINTS, (t) => ({ paint: stuff.painted(hue(PAINTS, t), 0.4), metal: stuff.steel('#5b5d61'), dark: black() }), { ...any, ...round, top: 6.5 }),
  tripod: floor('light', 'Studio spotlight', [6.0, 6.0], 13, loft.tripod, PAINTS, (t, lit) => ({ paint: stuff.painted(hue(PAINTS, t), 0.45), wood: stuff.walnut('#6d452c', 0.3), metal: stuff.brass('#b9bbbe'), dark: black(), shade: stuff.shade('#f6efdf', lit, { bulb: 10.6, reach: 2.2, power: 1.0, ribs: true, warm: '#ffd9a4' }) }), { ...any, ...round, lamp: { at: [0, 10.6, 1.9], power: 200, up: 2, down: 0.4, reach: 1.6 } }),
  factorylamp: floor('light', 'Factory lamp', [4.8, 4.8], 4, loft.factorylamp, PAINTS, (t, lit) => ({ paint: stuff.glazed(hue(PAINTS, t)), metal: stuff.steel('#8b8d90'), dark: black(), shade: stuff.shade('#f3efe4', lit, { bulb: 0, reach: 1.9, power: 0.85 }), bulb: bulb(lit) }), { ...any, ...round, hangs: 14.6, lamp: { at: [0, -0.3, 0], power: 220, up: 2, down: 0.38, reach: 2.2 } }),
  bicycle: { name: 'Bicycle', kind: 'wall', any: true, wall: true, size: loft.BIKE, make: loft.bicycle, tints: { red: PAINTS.red, green: PAINTS.green, cream: PAINTS.cream, black: PAINTS.black }, stuff: (t) => ({ paint: stuff.glazed(hue(PAINTS, t)), metal: stuff.brass('#c4c7ca'), dark: stuff.painted('#17181a', 0.75), leather: stuff.leather('#8f5a30') }) },
  speaker: floor('thing', 'Loudspeaker', [3.6, 3.8], 11, loft.speaker, WOODS_, (t) => ({ wood: wood(t), metal: stuff.steel('#26272a'), dark: stuff.painted('#141516', 0.8), cone: stuff.clay(t === 'white' ? '#d9d6cf' : '#5d6064'), brass: stuff.brass('#c4c7ca') }), any),
};
// what decorating sorts them by
for (const [style, all] of Object.entries({
  white: 'desk taskchair shellchair modular arclamp plinth laptop wallshelf', tearoom: 'lowtable floorchair tatami andon screen bonsai teaset',
  fifties: 'lounger footstool coffeetable starlamp starclock atomrug rubberplant', loft: 'loftsofa pipeshelf stool tripod factorylamp bicycle speaker',
})) for (const is of all.split(' ')) PIECES[is].style = style;
// what else they go by
for (const [is, also] of Object.entries({
  desk: ['work', 'writing', 'computer table'], taskchair: ['desk chair', 'swivel', 'computer', 'work'], shellchair: ['dining chair', 'plastic', 'kitchen'], modular: ['couch', 'sectional', 'lounge', 'fabric'], arclamp: ['floor lamp', 'light', 'bow', 'reading'], plinth: ['statue', 'art', 'figure', 'bust'], laptop: ['computer', 'PC', 'notebook', 'screen'], wallshelf: ['shelving', 'shelves', 'bookshelf', 'books', 'board'],
  lowtable: ['coffee table', 'tea table', 'wooden'], floorchair: ['cushion', 'low', 'legless'], tatami: ['carpet', 'rug', 'mat', 'straw'], andon: ['lamp', 'light', 'floor lamp', 'paper'], screen: ['room divider', 'partition', 'folding', 'wooden'], bonsai: ['tree', 'pot', 'small'], teaset: ['kitchen', 'teapot', 'cup', 'mug', 'kettle', 'drinks'],
  lounger: ['armchair', 'leather', 'recliner', 'wooden'], footstool: ['ottoman', 'pouffe', 'leather'], coffeetable: ['low', 'wooden', 'long'], starlamp: ['hanging lamp', 'light', 'chandelier', 'ceiling', 'pendant', 'sputnik'], starclock: ['time', 'watch', 'wooden'], atomrug: ['carpet', 'atoms'], rubberplant: ['tree', 'pot', 'ficus', 'green'],
  loftsofa: ['couch', 'leather', 'metal'], pipeshelf: ['shelving', 'bookshelf', 'bookcase', 'books', 'shelf', 'rack', 'metal'], stool: ['bar stool', 'metal'], tripod: ['lamp', 'light', 'floor lamp', 'film', 'photo'], factorylamp: ['hanging lamp', 'light', 'ceiling', 'pendant', 'metal'], bicycle: ['bike', 'cycle', 'sport', 'racer'], speaker: ['speaker', 'music', 'hifi', 'stereo', 'sound', 'box'],
})) PIECES[is].also = also;
for (const [part, all] of Object.entries({ Chairs: 'taskchair shellchair floorchair', Sofas: 'modular loftsofa', Armchairs: 'lounger', Stools: 'footstool stool' })) for (const is of all.split(' ')) PIECES[is].part = part;
