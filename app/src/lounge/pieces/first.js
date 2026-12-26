// What the first lounges are furnished with.
import * as THREE from 'three';
import { stuff } from '../stuff.js';
import * as chairs from './chairs.js';
import * as things from './things.js';
import * as prints from '../prints.js';
import { CLAYS, CLOTHS, LEATHERS, WOODS, hue, wood } from '../tints.js';

const pillow = { petrol: '#c98a3f', rust: '#e0cfae', oat: '#8a4a34', plum: '#c08a55', moss: '#d9c9a4' };
const lazy = (f) => { const kept = {}; return (t) => (kept[t] ??= f(t)); };
const rugPrint = { persian: lazy(prints.persian), stripes: lazy(prints.stripes), round: lazy(prints.round_) }, posters = lazy(prints.posterTexture);
const rug = (kind, tints, more) => ({ kind: 'rug', floor: true, lies: true, size: things.RUGS[kind], high: 0.4, make: things[kind], tints, stuff: (t) => ({ rug: stuff.rug(rugPrint[kind](t), things.RUGS[kind], kind === 'round'), fringe: stuff.linen('#d8c8a6') }), ...more });

export const PIECES = {
  armchair: { name: 'Leather armchair', kind: 'seat', any: true, floor: true, size: [9.0, 9.2], high: 8.3, make: chairs.armchair, tints: LEATHERS, stuff: (t) => ({ leather: stuff.leather(hue(LEATHERS, t)), cord: stuff.cord(hue(LEATHERS, t)), wood: stuff.walnut('#4a2d1c'), brass: stuff.brass(), dark: stuff.painted('#120d0a', 0.9) }) },
  sofa: { name: 'Sofa', kind: 'seat', any: true, floor: true, size: [19.6, 9.2], high: 8.2, make: chairs.sofa, tints: CLOTHS, stuff: (t) => { const cloth = t === 'oat' ? stuff.linen : stuff.velvet; return { cloth: cloth(hue(CLOTHS, t)), cord: cloth(hue(CLOTHS, t)), pillow: stuff.linen(pillow[t] ?? '#e6ddcb'), metal: stuff.steel(), dark: stuff.painted('#0c0b0b', 0.9) }; } },
  bench: { name: 'Bench', kind: 'seat', any: true, floor: true, size: [12.2, 4.0], high: 4.9, make: chairs.bench, tints: WOODS, stuff: (t) => ({ wood: wood(t), cloth: stuff.linen('#d6cbb6'), cord: stuff.linen('#d6cbb6') }) },
  cushion: { name: 'Floor cushion', kind: 'seat', any: true, floor: true, size: [6, 6], round: true, high: 1.9, make: chairs.cushion, tints: CLOTHS, stuff: (t) => ({ cloth: stuff.linen(hue(CLOTHS, t)), cord: stuff.linen(hue(CLOTHS, t)) }) },
  persian: rug('persian', { madder: ['Madder', '#7a2620'], indigo: ['Indigo', '#22304a'], moss: ['Moss', '#4c5540'] }, { name: 'Patterned rug' }),
  stripes: rug('stripes', { chalk: ['Chalk', '#ddd5c4'], clay: ['Clay', '#c98d6b'], slate: ['Slate', '#69767c'] }, { name: 'Flat-woven rug' }),
  round: rug('round', { cream: ['Cream', '#e4dac8'], ink: ['Ink', '#2c3644'], rust: ['Rust', '#a4552f'] }, { name: 'Round rug', round: true }),
  floorlamp: { name: 'Floor lamp', kind: 'light', floor: true, size: [4.6, 4.6], round: true, high: 15.6, make: things.floorlamp, lamp: { at: [0, 13.6, 0], power: 230, up: 0.68, down: 0.50, reach: 1.9 }, tints: { linen: ['Linen', '#e6d3b0'], olive: ['Olive', '#7a7550'], rust: ['Rust', '#b5613a'] }, stuff: (t, lit) => ({ shade: stuff.shade({ linen: '#ead9ba', olive: '#8a8556', rust: '#c06a40' }[t], lit, { bulb: 13.6, reach: 1.9, power: t === 'linen' ? 0.95 : 0.7, warm: { linen: '#ffb765', olive: '#d6b04e', rust: '#ff8a45' }[t] }), wood: stuff.walnut('#5d3a24'), brass: stuff.brass(), metal: stuff.brass(), dark: stuff.painted('#15110e', 0.7), bulb: bulb(lit) }) },
  tablelamp: { name: 'Table lamp', kind: 'light', any: true, floor: true, tops: true, size: [3.0, 3.0], round: true, high: 5.1, make: things.tablelamp, lamp: { at: [0, 3.9, 0], power: 95, up: 0.70, down: 0.45, reach: 1.1 }, tints: CLAYS, stuff: (t, lit) => ({ body: stuff.glazed(hue(CLAYS, t)), shade: stuff.shade('#efe1c6', lit, { bulb: 3.9, reach: 1.15, power: 0.95 }), brass: stuff.brass(), metal: stuff.brass(), bulb: bulb(lit) }) },
  hanginglamp: { name: 'Paper lantern', kind: 'light', floor: true, hangs: 17.2, size: [3, 3], round: true, high: 3, make: things.hanginglamp, lamp: { at: [0, 0, 0], power: 210, up: -2, down: -2, reach: 2.6 }, tints: { white: ['White', '#f4ecdc'], honey: ['Honey', '#e8b870'] }, stuff: (t, lit) => ({ shade: stuff.shade({ white: '#f6efe2', honey: '#f0c988' }[t], lit, { reach: 3.0, power: 0.72, ribs: true, warm: { white: '#ffc98a', honey: '#ffa850' }[t] }), metal: stuff.steel(), dark: stuff.painted('#15110e', 0.7), bulb: bulb(lit) }) },
  frame: { name: 'Frame', kind: 'wall', any: true, wall: true, size: [things.FRAME, things.FRAME], make: things.frame, tints: WOODS, holds: true, stuff: (t, lit, map) => ({ wood: wood(t), card: stuff.painted('#f1ebdf', 0.9), print: stuff.print(map ?? bare(), [things.PRINTED, things.PRINTED]) }) },
  poster: { name: 'Poster', kind: 'wall', wall: true, size: [things.POSTER[0] + 0.4, things.POSTER[1] + 0.3], make: things.poster, tints: { shapes: ['Side A', '#d4552f'], waves: ['Waves', '#16324a'], sun: ['Sunday', '#e8804a'] }, stuff: (t) => ({ print: stuff.print(posters(t), things.POSTER), wood: stuff.oak('#c79a68'), dark: stuff.painted('#2a221c', 0.8) }) },
  sidetable: { name: 'Side table', kind: 'table', any: true, floor: true, size: [4.5, 4.5], round: true, high: 4.7, top: 4.63, make: things.sidetable, tints: WOODS, stuff: (t) => ({ wood: wood(t) }) },
  monstera: { name: 'Monstera', kind: 'plant', any: true, floor: true, size: [4.2, 4.2], round: true, high: 12, make: things.monstera, tints: CLAYS, stuff: (t) => ({ body: stuff.clay(hue(CLAYS, t)), soil: stuff.soil(), stem: stuff.leaf('#4f6b35', '#7f9a55'), leaf: stuff.leaf('#1f4a2a', '#79a05a') }) },
  snakeplant: { name: 'Snake plant', kind: 'plant', any: true, floor: true, tops: true, size: [2.4, 2.4], round: true, high: 6, make: things.snakeplant, tints: CLAYS, stuff: (t) => ({ body: stuff.glazed(hue(CLAYS, t)), soil: stuff.soil(), blade: made_blade() }) },
  crate: { name: 'Record crate', kind: 'storage', any: true, floor: true, size: [4.0, 5.4], high: 2.4, make: things.crate, tints: { oak: WOODS.oak, walnut: WOODS.walnut, black: WOODS.black }, stuff: (t) => ({ wood: wood(t), metal: stuff.steel('#6a6660'), discs: stuff.inked() }) },
  sideboard: { name: 'Sideboard', kind: 'storage', any: true, floor: true, fixed: true, size: [15.6, 4.9], high: 6.3, top: 6.3, make: things.sideboard, tints: WOODS, stuff: (t) => ({ wood: wood(t), brass: stuff.brass(), dark: stuff.painted('#0e0a08', 0.9), discs: stuff.inked(), clay: stuff.clay('#c9bfae') }) },
};
const bare = lazy(() => { const t = new THREE.DataTexture(new Uint8Array([226, 220, 208, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }); // a frame with nothing in it yet
export function bulb(lit) { const m = new THREE.MeshBasicMaterial({ color: '#fff0d2' }); m.userData.lit = lit; return m; }
function made_blade() { const m = stuff.leaf('#3f6b45', '#c9bb62'); m.side = THREE.DoubleSide; return m; }
