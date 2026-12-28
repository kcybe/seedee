// Toys and trinkets: what stands beside the player for no better reason than that somebody likes it. All of them fit on a table.
import * as THREE from 'three';
import { redraw, stuff } from '../stuff.js';
import { WOODS, hue, isColour, wood } from '../tints.js';
import { turned } from './loud_kit.js';
import { glass } from './classic_stuff.js';
import * as shapes from './toys_shapes.js';

// They are drawn as large as is handy and made `k` times that: next to the player, which is two units wide, a toy is a little thing.
const small = (name, also, style, k, size, high, make, tints, of, more) => ({ name, also, kind: 'toy', style, floor: true, tops: true, any: true, size, high, make: () => shapes.moved(make(), [0, 0, 0], k), tints, stuff: of, ...more }), round = { round: true };
// Paint, enamel, plastic and tin are all the program of `inked`, with another colour and another shine, so none of these has one of its own.
const coat = (color, roughness = 0.3, metalness = 0) => { const m = Object.assign(stuff.inked(), { roughness, metalness }); m.color.set(color); return m; };
const inks = (roughness = 0.4) => Object.assign(stuff.inked(), { roughness });
const chrome = () => stuff.steel('#c9ccd0');
const PINK = '#ff4aa2', INK = '#0a0a0a';

const BRIGHT = { red: ['Red', '#c2342a'], teal: ['Teal', '#2f7f86'], mustard: ['Mustard', '#d79a2b'], cream: ['Cream', '#eadfc6'] };
const DUCKS = { yellow: ['Yellow', '#f3bf27'], pink: ['Pink', '#ee8fae'], sky: ['Sky blue', '#6fb2d8'], black: ['Black', '#26262a'] };
const DINOS = { fern: ['Fern', '#6f9e52'], clay: ['Clay', '#d0744c'], lilac: ['Lilac', '#9d8ccb'], sea: ['Sea', '#3f8c93'] };
const SISTERS = { red: ['Red', '#b8322c'], blue: ['Blue', '#2d5688'], green: ['Green', '#2f7350'], ochre: ['Ochre', '#cf8f2c'] };
const SHELLACS = { oxblood: ['Oxblood', '#6a1d1a'], black: ['Black', '#1b191a'], jade: ['Jade', '#1f5a4a'], cream: ['Cream', '#e6dac0'] };
const CATS = { white: ['White', '#f1ece2'], gold: ['Gold', '#d2a13c'], sage: ['Sage', '#9db08c'], rose: ['Rose', '#eab0ae'] };
const CUPS = { mint: ['Mint', '#9cc4ae'], terracotta: ['Terracotta', '#b5623f'], butter: ['Butter', '#ecca74'], white: ['White', '#ece7dc'] };
const PHONES = { silver: ['Silver', '#b9bcbf'], black: ['Black', '#232326'], cognac: ['Cognac', '#8a4d28'], cream: ['Cream', '#e6dcc6'] };
const HIDES = { black: ['Black', '#1d1c1d'], cognac: ['Cognac', '#7a4322'], green: ['Green', '#2f4a3c'], cream: ['Cream', '#d9cbb0'] };
const TAPES = { violet: ['Violet', '#5b3fa8'], pink: ['Pink', '#e0487f'], teal: ['Teal', '#23848c'], smoke: ['Smoke', '#3b3b42'] };
const RADIOS = { orange: ['Orange', '#dd6a2c'], teal: BRIGHT.teal, red: BRIGHT.red, cream: BRIGHT.cream };
const CHESSMEN = { box: ['Boxwood', '#d3a665'], ebony: ['Ebony', '#2b2422'], rosewood: ['Rosewood', '#6a2f22'] };
const chessman = (t) => (t === 'box' ? stuff.oak('#d3a665') : stuff.walnut(isColour(t) ? t : { ebony: '#332a28', rosewood: '#7a3626' }[t], 0.6));

// The calendars show today. They share one sheet for good, which is written anew once the day has changed: whoever draws a calendar asks for that first.
// A room that stands still draws nothing, so it is woken for it, once, after midnight, and only while a calendar is in it.
const hung = new Set(); let sheet, day, bell;
function today() {
  const now = new Date(), key = now.toDateString(); if (day === key) return sheet; day = key;
  const [w, h] = shapes.SHEET, K = 384, e = sheet?.image ?? document.createElement('canvas'), g = e.getContext('2d'); e.width = w * K; e.height = h * K; g.fillStyle = '#ffffff'; g.fillRect(0, 0, e.width, e.height); g.translate(e.width / 2, e.height / 2); g.scale(K, -K); g.textAlign = 'center';
  const write = (text, x, y, size, ink, font) => { g.save(); g.translate(x, y); g.scale(size / 100, -size / 100); g.font = font; g.fillStyle = ink; g.fillText(text, 0, 0); g.restore(); };
  String(now.getDate()).padStart(2, '0').split('').forEach((d, i) => write(d, i ? 0.34 : -0.346, 0.655, 0.64, '#2a2523', '500 100px "Instrument Sans Variable", sans-serif')); write(now.toLocaleDateString('en', { month: 'long' }), 0, 0.265, 0.19, '#b8362a', '600 100px "Instrument Sans Variable", sans-serif');
  sheet ??= Object.assign(new THREE.CanvasTexture(e), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }); sheet.needsUpdate = true; return sheet;
}
function midnight() { clearTimeout(bell); if (!hung.size) return; const now = new Date(); bell = setTimeout(() => { redraw(); midnight(); }, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now + 50); }
function dated(size) {
  const m = Object.assign(stuff.print(today(), size), { onBeforeRender: today }); m.addEventListener('dispose', () => { hung.delete(m); midnight(); });
  hung.add(m); midnight(); return m;
}

export const PIECES = {
  figure: small('Seedee figure', ['figurine', 'statuette', 'mascot', 'logo', 'character', 'toy'], undefined, 0.48, [1.2, 0.65], 1, shapes.figure, { black: ['Black', INK], pink: ['Pink', PINK] }, (t) => { const black = t === 'black'; return { body: coat(black ? '#101010' : PINK, 0.26), disc: coat(black ? PINK : '#ffffff', 0.28), glint: coat(black ? '#ffffff' : PINK, 0.2), line: coat(black ? '#ffffff' : INK, 0.4), inks: inks(0.25) }; }, { any: false }),
  robot: small('Tin robot', ['toy', 'android', 'retro', 'wind-up', 'metal'], 'fifties', 0.54, [1.15, 0.55], 1.45, shapes.robot, BRIGHT, (t) => ({ body: coat(hue(BRIGHT, t), 0.3), metal: chrome(), brass: stuff.brass(), inks: inks(0.32) })),
  racer: small('Wooden racing car', ['toy', 'car', 'race car', 'vehicle', 'wood'], 'fifties', 0.49, [0.6, 1.2], 0.7, shapes.racer, BRIGHT, (t) => ({ body: coat(hue(BRIGHT, t), 0.34), wood: stuff.oak('#d9b17e'), metal: chrome(), inks: inks(0.5) })),
  top: small('Humming top', ['spinning top', 'toy', 'spinner', 'retro'], 'seventies', 0.5, [1, 1.05], 0.95, shapes.top, BRIGHT, (t) => ({ body: coat(hue(BRIGHT, t), 0.26), metal: chrome(), wood: stuff.painted('#26282e', 0.35), inks: inks(0.28) })),
  dolls: small('Nesting dolls', ['matryoshka', 'russian dolls', 'babushka', 'toy', 'wooden', 'figures'], 'boho', 0.56, [1.1, 1.1], 1, shapes.dolls, SISTERS, (t) => ({ body: coat(hue(SISTERS, t), 0.24), scarf: coat(isColour(t) ? turned(t, 0.09, 0.08) : { red: '#e0a02f', blue: '#c8473a', green: '#e7c9a0', ochre: '#7c2f3b' }[t], 0.24), inks: inks(0.26) })),
  duck: small('Duck with headphones', ['rubber duck', 'toy', 'bird', 'animal', 'bath'], 'pop', 0.48, [0.75, 1.1], 0.9, shapes.duck, DUCKS, (t) => ({ body: coat(hue(DUCKS, t), 0.36), set: coat(t === 'yellow' ? '#d8402f' : t === 'black' ? '#f3bf27' : '#f4efe4', 0.25), inks: inks(0.32) })),
  dinosaur: small('Dinosaur', ['dino', 'T-rex', 'toy', 'animal', 'monster', 'dragon'], 'pop', 0.43, [0.5, 1.3], 1, shapes.dinosaur, DINOS, (t) => ({ body: coat(hue(DINOS, t), 0.46), spots: coat(isColour(t) ? turned(t, 0.04, -0.16) : { fern: '#3f6a3d', clay: '#8c3f2c', lilac: '#5f4c97', sea: '#f0a35c' }[t], 0.46), inks: inks(0.35) })),
  snowglobe: small('Snow globe', ['glass ball', 'christmas', 'winter', 'souvenir'], 'cabin', 0.53, [0.95, 0.95], 1.1, shapes.snowglobe, { walnut: WOODS.walnut, red: ['Red', '#9c2f27'], black: WOODS.black, white: WOODS.white }, (t) => ({ wood: t === 'red' ? stuff.painted('#9c2f27', 0.35) : wood(t), brass: stuff.brass(), glass: glass('#eef6fa', 0.05), inks: inks(0.6) }), round),
  knight: small('Chess knight', ['horse', 'chess piece', 'game', 'figure', 'wooden'], 'library', 0.52, [0.75, 0.75], 1.1, shapes.knight, CHESSMEN, (t) => ({ wood: chessman(t), felt: stuff.wool('#2f5a45'), inks: inks(0.4) }), round),
  metronome: small('Metronome', ['pendulum', 'tempo', 'beat', 'music', 'clock'], 'library', 0.58, [0.9, 0.75], 1.4, shapes.metronome, { walnut: ['Walnut', '#5e3420'], oak: WOODS.oak, black: WOODS.black }, (t) => ({ wood: t === 'walnut' ? stuff.walnut('#6b3b24', 0.55) : wood(t), brass: stuff.brass(), inks: inks(0.6) })),
  musicbox: small('Music box', ['jewellery box', 'jewelry box', 'ballerina', 'trinket box'], 'deco', 0.5, [1.1, 0.9], 1, shapes.musicbox, SHELLACS, (t) => ({ body: coat(hue(SHELLACS, t), 0.16), cloth: stuff.velvet(isColour(t) ? turned(t, 0.45, -0.1) : { black: '#7c1f2b', oxblood: '#c39a5a', jade: '#8f3a3f', cream: '#274b46' }[t]), brass: stuff.brass(), metal: chrome() })),
  calendar: small('Block calendar', ['date', 'day', 'month', 'desk calendar', 'wooden'], 'white', 0.5, [0.95, 0.55], 0.6, shapes.calendar, { oak: WOODS.oak, walnut: WOODS.walnut, white: WOODS.white, black: WOODS.black }, (t) => ({ wood: wood(t), body: coat('#fbf8f1', 0.6), print: dated(shapes.SHEET.map((v) => v * 0.5)) })),
  cradle: small('Newton’s cradle', ['pendulum', 'balls', 'physics', 'desk toy', 'executive toy', 'swinging'], 'white', 0.6, [1.1, 0.75], 1, shapes.cradle, { black: ['Black', '#1b1a1c'], white: ['White', '#eeebe4'], red: BRIGHT.red }, (t) => ({ body: coat(hue({ black: ['', '#1b1a1c'], white: ['', '#eeebe4'], red: BRIGHT.red }, t), 0.2), metal: coat('#dfe2e6', 0.13, 1), dark: coat('#2a2a2d', 0.5) })),
  luckycat: small('Lucky cat', ['maneki neko', 'waving cat', 'kitten', 'animal', 'good luck', 'figure'], 'tearoom', 0.51, [0.95, 0.75], 1.15, shapes.luckycat, CATS, (t) => ({ body: coat(hue(CATS, t), t === 'gold' ? 0.24 : 0.2, t === 'gold' ? 0.55 : 0), brass: stuff.brass('#d8a84e'), inks: inks(0.3) })),
  headphones: small('Headphones on a stand', ['headset', 'earphones', 'music', 'audio', 'hifi'], 'loft', 0.59, [1.1, 0.95], 1.5, shapes.headphones, PHONES, (t) => ({ body: coat(hue(PHONES, t), t === 'silver' ? 0.32 : 0.28, t === 'silver' ? 0.8 : 0), pad: stuff.cord(t === 'cognac' || t === 'cream' ? '#5e3519' : '#1c1b1c'), metal: chrome(), wood: stuff.walnut('#5a3924', 0.4) })),
  camera: small('Old camera', ['photo', 'film', 'photography', 'vintage', 'retro'], 'loft', 0.45, [1, 0.65], 0.5, shapes.camera, HIDES, (t) => ({ leather: stuff.leather(hue(HIDES, t)), strap: stuff.cord(t === 'black' ? '#4a2a18' : isColour(t) ? '#2a1c14' : '#5e3519'), metal: chrome(), inks: inks(0.14) })),
  cassettes: small('Cassettes', ['tapes', 'mixtape', 'music', 'retro', 'eighties'], 'neon', 0.56, [0.9, 0.9], 0.5, shapes.cassettes, TAPES, (t) => ({ body: coat(hue(TAPES, t), 0.3), metal: chrome(), inks: inks(0.42) })),
  radio: small('Pocket radio', ['transistor', 'portable', 'music', 'fm', 'boombox', 'retro'], 'seventies', 0.53, [1.15, 0.4], 1.3, shapes.radio, RADIOS, (t) => ({ body: coat(hue(RADIOS, t), 0.28), metal: chrome(), strap: stuff.cord('#5e3519'), inks: inks(0.4) })),
  rocket: small('Rocket', ['spaceship', 'space', 'toy', 'moon'], 'fifties', 0.52, [0.95, 0.95], 1.55, shapes.rocket, BRIGHT, (t) => ({ body: coat(hue(BRIGHT, t), 0.26), shell: coat(t === 'cream' ? '#3c5f73' : '#efe6d2', 0.28), metal: chrome(), inks: inks(0.12) }), round),
  cupcactus: small('Cactus in a cup', ['succulent', 'plant', 'pot', 'mug', 'small', 'green'], 'boho', 0.61, [0.8, 0.65], 1, shapes.cupcactus, CUPS, (t) => ({ body: coat(hue(CUPS, t), 0.24), soil: stuff.soil(), plant: coat('#4f8554', 0.6), inks: inks(0.6) })),
};
