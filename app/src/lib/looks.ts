// The looks Seedee can have. A look is a room, which player stands in it, what that is made of, and the colours of the
// pages; how things are arranged and what they do is always the same. To add one, add it to THEMES, or a player to MODELS
// and to cd/models, and run scripts/look-pictures.mjs for its picture.
import { contrast, hexOf, inkFor, lch } from './colour.ts';

export type Finish = 'aluminium' | 'black' | 'white' | 'walnut' | 'concrete' | 'jelly' | 'piano' | 'cobalt' | 'ivory' | 'grey' | 'mint' | 'yellow' | 'red';
export const FINISHES: Record<Finish, string> = { aluminium: 'Aluminium', black: 'Black', white: 'White', walnut: 'Walnut', concrete: 'Concrete', jelly: 'Clear', piano: 'Piano black', cobalt: 'Cobalt', ivory: 'Ivory', grey: 'Grey', mint: 'Mint', yellow: 'Yellow', red: 'Red' };

// The players, each with the finish it is at its best in. What they look like is in cd/models. A name here is a part of codes, so it is of plain letters, and no finish has it.
export const MODELS = {
  classic: { name: 'Classic', finish: 'aluminium' },
  atelier: { name: 'Atelier', finish: 'white' },
  turntable: { name: 'Turntable', finish: 'walnut' },
  suitcase: { name: 'Suitcase', finish: 'mint' },
  component: { name: 'Component', finish: 'aluminium' },
  tripod: { name: 'Tripod', finish: 'aluminium' },
  valve: { name: 'Valve', finish: 'black' },
  frame: { name: 'Frame', finish: 'jelly' },
  monolith: { name: 'Monolith', finish: 'concrete' },
  sport: { name: 'Sport', finish: 'yellow' },
  puck: { name: 'Puck', finish: 'aluminium' },
  boombox: { name: 'Boombox', finish: 'red' },
  toy: { name: 'Toy', finish: 'red' },
  console: { name: 'Console', finish: 'grey' },
  booth: { name: 'Booth', finish: 'piano' },
  jukebox: { name: 'Jukebox', finish: 'walnut' },
  field: { name: 'Field', finish: 'aluminium' },
  mascot: { name: 'Seedee', finish: 'piano' },
  saucer: { name: 'Saucer', finish: 'ivory' },
  fan: { name: 'Fan', finish: 'white' },
  wireless: { name: 'Wireless', finish: 'red' },
} satisfies Record<string, { name: string; finish: Finish }>;
export type ModelId = keyof typeof MODELS;
export const MODEL_IDS = Object.keys(MODELS) as ModelId[];

type Tone = string | number; // a colour, or a grey as an amount of light
type Point = [number, number, number];
type Lightbox = [width: number, height: number, at: Point, strength: number, colour?: string];
// In OKLCH. With a hue, the colour of a record also stays within so many degrees of the room's own, and the room keeps its colour under a grey one.
type Bounds = { light: [number, number]; colour: [number, number]; hue?: [number, number] };

export interface Theme {
  name: string;
  scene: 'paper' | 'lamp' | 'window' | 'parlour' | 'acrylic' | 'concrete' | 'city' | 'fizz'; // the room itself: cd/rooms.js
  room: string;                 // its colour while nothing plays
  takes?: Bounds;               // how far it goes along with the colour of a record; without this, all the way
  lamp: string;                 // the colour of what gives light in it, for the rooms that show it
  glows?: Bounds;               // the same for that light; without this it stays as it is
  ink?: string;                 // what is written on the room; without this, whatever can be read best
  walls: [Tone, Tone];          // what shiny things reflect, low and high …
  boxes: Lightbox[];            // … and the lights in it
  sun: { from: Point; power: number; colour?: string; blur: number; shade: number; shadow?: string; reach?: number };
  floor: { shine: number; blur: number };
  model: ModelId;
  finish: Finish;
  display: string;              // its letters
  plate?: string;               // the glass they are behind; without this they shine through holes
  seam?: string; pool?: number; // the light under the player, and how much of it falls on the floor
  dark?: boolean;               // the pages: dark, or light
  tint: [colour: number, hue: number]; // and the colour of their paper, as in oklch()
  marks?: string;               // what a mark on the room is tinted with, as under a song that is playing; without this, the ink
  pageInk?: string;             // what light pages are printed in; without this, a very dark one of the paper's hue
  heading?: 'Young Serif' | 'Seedee Nunito'; // a typeface of its own for titles; lib/look.ts fetches it
  pop?: boolean;                // the title beside the player comes up like a bubble
}

const STUDIO: Lightbox[] = [[9, 5, [-1, 11, 1], 4.2], [3, 9, [-11, 4, 4], 3.4], [1.6, 9, [11, 3, 2], 4], [12, 1.2, [0, 5, -11], 4], [3.5, 7, [-6, 2, -10], 0.03], [3.5, 7, [7, 2, -9], 0.03], [16, 1.1, [0, 4.4, 12], 2.2], [16, 1.6, [0, -2.6, 12], 0.16]];

export const THEMES = {
  studio: {
    name: 'Studio', scene: 'paper', room: '#e8e8eb', lamp: '#ffffff',
    walls: [0.42, 0.86], boxes: STUDIO, sun: { from: [-2.6, 6.2, 3.4], power: 1.5, blur: 3.5, shade: 0.2 }, floor: { shine: 0.3, blur: 1.6 },
    model: 'classic', finish: 'aluminium', display: '#ffffff', tint: [0.003, 286],
  },
  daylight: {
    name: 'Daylight', scene: 'window', room: '#f3f1ec', takes: { light: [0.86, 0.94], colour: [0, 0.075] }, lamp: '#fff3dc', ink: '#26241f',
    walls: ['#a5a29b', '#f3f2ee'], boxes: [[7, 9, [-11, 6, 5], 6, '#fff6e8'], [14, 6, [2, 12, 0], 1.6, '#eef3ff'], [16, 1.1, [0, 4.4, 12], 1.4], [3, 7, [8, 2, -9], 0.2]],
    sun: { from: [-5, 3.9, 2.7], power: 2.3, colour: '#fff6e6', blur: 1.6, shade: 0.2, shadow: '#1b2438', reach: 1.5 }, floor: { shine: 0.1, blur: 2.2 },
    model: 'atelier', finish: 'white', display: '#2a2a2c', plate: '#c9ccc2', tint: [0.006, 85],
  },
  walnut: {
    name: 'Walnut', scene: 'parlour', room: '#7b492a', takes: { light: [0.38, 0.48], colour: [0.02, 0.085] }, lamp: '#ffc37a', ink: '#fdf4e4',
    walls: ['#2a1e16', '#86705c'], boxes: [[6, 5, [5, 9, 4], 7, '#fff0dd'], [2, 9, [-11, 3, 3], 3, '#fff5e9'], [14, 1, [0, 5, -11], 2.6, '#ffecd4'], [12, 4, [0, 3, 12], 1.7, '#fff4e6']],
    sun: { from: [3.2, 5.4, 3.6], power: 1.9, colour: '#fff0dd', blur: 4.5, shade: 0.55, shadow: '#0b0400' }, floor: { shine: 0.22, blur: 2 },
    model: 'turntable', finish: 'walnut', display: '#ffb347', plate: '#140a04', seam: '#ffb866', pool: 0.3, tint: [0.014, 78], heading: 'Young Serif',
  },
  jelly: {
    name: 'Jelly', scene: 'acrylic', room: '#eef3f6', takes: { light: [0.9, 0.945], colour: [0, 0.035] }, lamp: '#12a5c4', glows: { light: [0.6, 0.72], colour: [0.13, 0.2] }, ink: '#1b2329',
    walls: ['#c9ced4', '#f7f9fb'], boxes: [[8, 5, [-1, 11, 1], 4.6], [2.4, 9, [-11, 4, 4], 4], [1.2, 9, [11, 3, 2], 4], [16, 1, [0, 4.4, 12], 2.6]],
    sun: { from: [-2.2, 6.6, 2.8], power: 1.7, blur: 4, shade: 0.42, shadow: 'lamp' }, floor: { shine: 0.55, blur: 1.2 },
    model: 'frame', finish: 'jelly', display: '#f4fbff', plate: '#1a2126', seam: 'lamp', tint: [0.008, 230],
  },
  soda: {
    name: 'Soda', scene: 'fizz', room: '#fede2d', takes: { light: [0.88, 0.905], colour: [0.175, 0.18], hue: [-5, 1] }, lamp: '#ffffff', ink: '#1d1ff2', marks: '#e07800',
    walls: ['#858178', '#d8d6ce'], boxes: [[8, 5, [-1, 11, 1], 3.4], [2.4, 9, [-11, 4, 4], 3.4], [1.2, 9, [11, 3, 2], 3.6], [12, 1.2, [0, 5, -11], 1.6], [16, 1, [0, 4.4, 12], 2.4]],
    sun: { from: [-2.3, 5.2, 4.3], power: 2, blur: 3, shade: 0.3, shadow: '#7a3a00' }, floor: { shine: 0.12, blur: 1.5 },
    model: 'toy', finish: 'cobalt', display: '#fede2d', plate: '#0e1070', seam: '#fff3b0', pool: 0.25, tint: [0.05, 96], pageInk: '#1d1ff2', heading: 'Seedee Nunito', pop: true,
  },
  bubblegum: { // the brand's own three colours: brand/README.md
    name: 'Bubblegum', scene: 'fizz', room: '#ff4aa2', takes: { light: [0.68, 0.69], colour: [0.22, 0.23], hue: [-3, 4] }, lamp: '#ffffff', ink: '#0a0a0a',
    walls: ['#1c1c1c', '#6a6a6a'], boxes: [[8, 5, [-1, 11, 1], 1.1], [3, 9, [-11, 4, 5], 8], [3, 9, [11, 3, 5], 8], [12, 1.2, [0, 5, -11], 0.3], [16, 3, [0, 5, 12], 3.2]],
    sun: { from: [-2.3, 5.2, 4.3], power: 2, blur: 3, shade: 0.3, shadow: '#5a0030' }, floor: { shine: 0.12, blur: 1.5 },
    model: 'mascot', finish: 'piano', display: '#ff4aa2', plate: '#0a0a0a', seam: '#ffd3e7', pool: 0.25, tint: [0.03, 355], pageInk: '#0a0a0a', heading: 'Seedee Nunito', pop: true,
  },
  concrete: {
    name: 'Concrete', scene: 'concrete', room: '#5f5d5a', takes: { light: [0.42, 0.5], colour: [0, 0.02] }, lamp: '#dfe6ee', glows: { light: [0.7, 0.82], colour: [0.02, 0.13] }, ink: '#ffffff',
    walls: ['#2a2a2a', '#8a8a8c'], boxes: [[7, 5, [0, 11, -2], 6], [1.6, 9, [-11, 4, 3], 3], [12, 4, [0, 3.4, 12], 1.9], [4, 7, [9, 2, 5], 0.03]],
    sun: { from: [-1.6, 6.6, 2.6], power: 2.1, blur: 2.4, shade: 0.5 }, floor: { shine: 0.1, blur: 2.6 },
    model: 'monolith', finish: 'concrete', display: '#ff5a3c', plate: '#0d0d0e', tint: [0.003, 80],
  },
  night: {
    name: 'Night', scene: 'lamp', room: '#121317', takes: { light: [0.17, 0.21], colour: [0, 0.03] }, lamp: '#ffbf7d', glows: { light: [0.62, 0.78], colour: [0.03, 0.13] }, ink: '#f3efe8',
    walls: ['#060607', '#1b1c20'], boxes: [[3.4, 3.4, [0.6, 10, 1], 9, '#fff1e0'], [0.7, 9, [-11, 4, 3], 3, '#eef3ff'], [0.5, 9, [11, 4, 1], 2, '#fff1e0'], [9, 3.4, [0, 4.4, 12], 2.6, '#fff3e6'], [10, 3, [-3, 6, -11], 0.9, '#fff1e0']],
    sun: { from: [0.7, 6.6, 3], power: 2.5, colour: '#ffecd6', blur: 5, shade: 0.75 }, floor: { shine: 0.42, blur: 1.4 },
    model: 'valve', finish: 'black', display: '#f6e7d2', seam: '#ffd9ac', pool: 0.35, dark: true, tint: [0.006, 270],
  },
  rain: {
    name: 'Rain', scene: 'city', room: '#0f1722', takes: { light: [0.18, 0.24], colour: [0.01, 0.045] }, lamp: '#ff9a55', glows: { light: [0.62, 0.76], colour: [0.06, 0.15] }, ink: '#edf2f6',
    walls: ['#04070b', '#141d28'], boxes: [[1, 6, [-10, 3, -6], 5, '#ffb27c'], [0.8, 7, [10, 3, -7], 4, '#ff8a78'], [9, 0.7, [-1, 4, -11], 5, '#cfe6f0'], [4, 1.2, [-2, 11, 2], 2.4, '#e4edf7'], [12, 4, [0, 3.6, 12], 1.5, '#e6eff8'], [3, 5, [9, 4, 7], 1.2, '#e6eff8']],
    sun: { from: [-1.8, 5.8, 4], power: 1.7, colour: '#e6eefa', blur: 5, shade: 0.6 }, floor: { shine: 0.5, blur: 1 },
    model: 'booth', finish: 'piano', display: '#8ff0dc', plate: '#04090a', seam: '#a9d8ff', pool: 0.25, dark: true, tint: [0.018, 245],
  },
} satisfies Record<string, Theme>;
export type ThemeId = keyof typeof THEMES;
export const THEME_IDS = Object.keys(THEMES) as ThemeId[];

// ---------- a look of one's own ----------
// A look is written down as a theme and what was changed about it: "night", or "night-r7a3b2c-walnut-dffb347-light". Another player comes before what it is made of.
// That is what an account keeps, and what is given to somebody else. Codes with a change are older than the players of the themes: one that names no
// player has the classic one, so that what somebody made stays as they made it. A theme by itself has its own.
export interface Changes { room?: string; model?: ModelId; finish?: Finish; display?: string; dark?: boolean }
export type Look = Theme & { theme: ThemeId; code: string; changes: Changes };

const same = (t: Theme, k: keyof Changes, v: unknown) => (k === 'dark' ? !!t.dark : t[k]) === v;
export function codeOf(theme: ThemeId, { room, model, finish, display, dark }: Changes) {
  const t: Theme = THEMES[theme], parts: string[] = [], one = model ?? t.model;
  if (finish && !same(t, 'finish', finish)) parts.push(finish);
  if (display && !same(t, 'display', display)) parts.push(`d${display.slice(1)}`);
  if (dark !== undefined && !same(t, 'dark', dark)) parts.push(dark ? 'dark' : 'light');
  const walls = room && !same(t, 'room', room) ? [`r${room.slice(1)}`] : [];
  if (one !== (parts.length || walls.length ? 'classic' : t.model)) parts.unshift(one);
  return [theme, ...walls, ...parts].join('-');
}
// Reads one. It may come from anybody, so whatever isn't exactly as above is no look at all.
export function readLook(code: unknown): Look | null {
  if (typeof code !== 'string' || code.length > 60) return null;
  const [theme, ...parts] = code.split('-') as [ThemeId, ...string[]], changes: Changes = {};
  if (!Object.hasOwn(THEMES, theme)) return null;
  for (const p of parts) {
    const [k, v]: [keyof Changes, unknown] | [] = /^r[0-9a-f]{6}$/.test(p) ? ['room', `#${p.slice(1)}`] : /^d[0-9a-f]{6}$/.test(p) ? ['display', `#${p.slice(1)}`]
      : p === 'dark' || p === 'light' ? ['dark', p === 'dark'] : Object.hasOwn(FINISHES, p) ? ['finish', p] : Object.hasOwn(MODELS, p) ? ['model', p] : [];
    if (!k || k in changes) return null;
    Object.assign(changes, { [k]: v });
  }
  if (!changes.model && codeOf(theme, changes) !== theme) changes.model = 'classic';
  const t: Theme = THEMES[theme], look: Look = { ...t, ...changes, theme, changes, code: codeOf(theme, changes) };
  if (changes.room) { look.room = suited(changes.room, t); if (t.glows) look.lamp = bound(changes.room, t.glows); }
  if (changes.finish || changes.display) look.plate = plateFor(look, t);
  return look;
}
// Another player comes in the finish it is at its best in, unless somebody chose one: that is, one the player they have now doesn't come in. The classic one comes in that of the room.
export function withModel(look: Look, model: ModelId): Changes {
  const t: Theme = THEMES[look.theme], comes = (m: ModelId): Finish => { const { finish } = MODELS[m]; return m === t.model || m === 'classic' ? t.finish : finish; };
  return { model, ...(look.finish === comes(look.model) && { finish: comes(model) }) };
}
export const isOwn = ({ code, theme }: Look) => code !== theme;
export const nameOf = (look: Look) => (isOwn(look) ? `Your ${look.name}` : look.name);

// The glass its display needs: light letters can shine through dark metal or bare aluminium, and are lost on anything else.
const isLight = (hex: string) => lch(hex)[0] > 0.58;
function plateFor({ display, finish }: Look, { plate }: Theme) {
  if (!isLight(display)) return '#c9ccc2';
  if (plate && !isLight(plate)) return plate;
  return ['aluminium', 'black', 'piano'].includes(finish) ? undefined : '#101113';
}

// ---------- its colours ----------
const within = ([low, high]: [number, number], v: number) => Math.min(high, Math.max(low, v));
function bound(hex: string, { light, colour, hue }: Bounds, room?: string) {
  const [l, c, h] = lch(hex);
  if (!hue || !room) return hexOf([within(light, l), c < 0.02 ? Math.min(c, colour[1]) : within(colour, c), h]); // grey stays grey
  const [, own, at] = lch(room), turn = c < 0.02 ? 0 : Math.atan2(Math.sin(h - at), Math.cos(h - at)) * (180 / Math.PI); // the short way round
  return hexOf([within(light, l), Math.min(own, within(colour, c)), at + within(hue, turn) * (Math.PI / 180)]); // and a grey room stays grey
}
// A colour somebody chose for a room, made light or dark enough to read on.
function suited(hex: string, t: Theme) {
  if (t.takes) return bound(hex, t.takes);
  const [l, c, h] = lch(hex), ink = inkFor(hex), way = ink === '#ffffff' ? -0.01 : 0.01;
  let out = hex; for (let n = 1; contrast(out, ink) < 6 && n < 40; n++) out = hexOf([l + way * n, c, h]);
  return out;
}
// The room of a look while a record of this colour plays, or none.
export function tones(look: Look, record?: string | null) {
  const room = !record ? look.room : look.takes ? bound(record, look.takes, look.room) : record;
  return { room, lamp: record && look.glows ? bound(record, look.glows) : look.lamp, ink: look.ink ?? inkFor(room) };
}
// What the pages are drawn with; the names are those in styles.css. Fixed steps of light, so it can be read in any hue.
// A slab is a big surface that stands out. On light pages that is the ink; on dark ones it would be a lamp in the face.
export function paper({ dark, tint: [c, paperHue], pageInk }: Look): Record<string, string> {
  const black = pageInk && lch(pageInk)[1] < 0.02 ? pageInk : undefined; // dark pages are of that ink: its hue, or its very black
  const h = dark && pageInk && !black ? Math.round(lch(pageInk)[2] * (180 / Math.PI) + 360) % 360 : paperHue;
  const at = (l: number, k = 1) => `oklch(${l} ${+(c * k).toFixed(4)} ${h})`;
  const pale = (share: number) => `color-mix(in oklab, ${pageInk} ${share}%, ${at(0.972)})`; // of the ink that is its own
  return dark
    ? { ink: at(0.955, 0.6), room: black ?? at(0.205), soft: at(0.745), hair: at(0.33), fill: at(0.275), 'on-ink': black ?? at(0.205), raised: at(0.44), pressed: at(0.345), blank: at(0.33), faint: at(0.7), slab: at(0.305), 'on-slab': at(0.955, 0.6), alarm: 'oklch(0.77 0.13 25)', heart: '#ff5a6e', card: at(0.275), chosen: at(0.37), scheme: 'only dark' }
    : { ink: pageInk ?? at(0.235), room: at(0.972), soft: pageInk ? pale(84) : at(0.465), hair: at(0.895), fill: at(pageInk ? 0.945 : 0.932), 'on-ink': at(0.99, 0.5), raised: at(0.995, 0.4), pressed: at(0.885), blank: at(0.87), faint: pageInk ? pale(76) : at(0.555), alarm: '#b3261e', scheme: 'only light' };
}
