// The colours a piece can have. Each comes in a few that suit it, and most take any other as well, written as #rrggbb.
import { stuff } from './stuff.js';

export const LEATHERS = { cognac: ['Cognac', '#7a4322'], oxblood: ['Oxblood', '#551a17'], black: ['Black', '#1d1a19'], sand: ['Sand', '#a98058'] };
export const CLOTHS = { petrol: ['Petrol', '#1f4752'], rust: ['Rust', '#96452a'], oat: ['Oat', '#c9bca6'], plum: ['Plum', '#4b2740'], moss: ['Moss', '#55603c'] };
export const WOODS = { walnut: ['Walnut', '#6d452c'], oak: ['Oak', '#d0a878'], black: ['Black', '#2b2624'], white: ['White', '#e9e6df'] };
export const CLAYS = { terracotta: ['Terracotta', '#a95a38'], white: ['White', '#e7e2d8'], ink: ['Ink', '#2a323c'], ochre: ['Ochre', '#bb8636'] };

const COLOUR = /^#[0-9a-f]{6}$/;
export const isColour = (t) => typeof t === 'string' && COLOUR.test(t);
// The colour itself, of one that has a name or of any other.
export const hue = (tints, t) => (isColour(t) ? t : tints[t][1]);
// What is written down for a piece, if that piece can have it, and otherwise the first of its own.
export const tintFor = (def, t) => (typeof t === 'string' && Object.hasOwn(def.tints, t)) || (def.any && isColour(t)) ? t : Object.keys(def.tints)[0];
// Wood is wood, or painted.
export const wood = (t) => (t === 'oak' ? stuff.oak('#d0a878') : t === 'white' ? stuff.painted('#ebe8e1', 0.45) : t === 'black' ? stuff.walnut('#2e2826', 0.5) : isColour(t) ? stuff.painted(t, 0.45) : stuff.walnut('#6d452c', 0.35));
