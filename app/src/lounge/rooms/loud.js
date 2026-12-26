// Colour: pop, neon, the seventies and a house full of plants.
export const ROOMS = {
  pop: { name: 'Pop', style: 'pop', line: 'Every colour, and a cactus', room: { v: 1, look: 'studio', shell: 'studio', finish: { wall: ['plaster', '#f0b6bd'], floor: ['checks', '#e58a9c'] }, board: { place: 'left', tint: 'white' },
    things: [
      { is: 'popsofa', at: [10, 2], turn: 0, tint: 'poolside' }, { is: 'blobchair', at: [4, 6], turn: 1, tint: 'butter' }, { is: 'stacktable', at: [8, 6], turn: 0, tint: 'primary' },
      { is: 'mushroomlamp', at: [11, 6], turn: 0, tint: 'tangerine' }, { is: 'cactus', at: [1, 4], turn: 2, tint: 'green' },
    ],
    wall: [{ is: 'smile', at: [21, 14], tint: 'sunny' }, { is: 'wavymirror', at: [28, 14], tint: 'lilac' }],
    ledge: 15 } },
  // The shell of this room is to be `neon`, the one with tubes in its corners, as soon as there is one: its walls and floor were chosen for that.
  neon: { name: 'Neon', style: 'neon', line: 'Insert coin, turn it up', room: { v: 1, look: 'night', shell: 'parlour', finish: { wall: ['tiles', '#4a3f68'], floor: ['tiles', '#2a2735'] }, board: { place: 'left', tint: 'black' },
    things: [
      { is: 'arcade', at: [11, 2], turn: 7, tint: 'violet' }, { is: 'synth', at: [1, 7], turn: 2, tint: 'ink' }, { is: 'gamingchair', at: [6, 6], turn: 7, tint: 'violet' }, { is: 'lightbars', at: [8, 2], turn: 0, tint: 'dusk' },
      { is: 'glowcube', at: [4, 4], turn: 1, tint: 'blue' }, { is: 'beanbag', at: [11, 8], turn: 0, tint: 'plum' },
    ],
    wall: [{ is: 'neondisc', at: [19, 17], tint: 'pink' }],
    ledge: 15 } },
  seventies: { name: 'Seventies', style: 'seventies', line: 'Low, brown and in no hurry', room: { v: 1, look: 'walnut', shell: 'parlour', finish: { wall: ['plaster', '#e6d3ab'], floor: ['boards', '#6b412a'] }, board: { place: 'left', tint: 'walnut' },
    things: [
      { is: 'shagrug', at: [7, 7], turn: 0, tint: 'cream' }, { is: 'cordsofa', at: [10, 2], turn: 0, tint: 'caramel' }, { is: 'globechair', at: [11, 6], turn: 7, tint: 'orange' }, { is: 'domelamp', at: [5, 1], turn: 0, tint: 'orange' },
      { is: 'tvset', at: [2, 5], turn: 1, tint: 'walnut' }, { is: 'sidetable', at: [7, 6], turn: 0, tint: 'walnut' }, { is: 'lavalamp', at: [7, 6], turn: 0, tint: 'orange' },
    ],
    wall: [{ is: 'bands', at: [24, 10], tint: 'sunset' }],
    ledge: 15 } },
  boho: { name: 'Boho', style: 'boho', line: 'Cane, wool and too many plants', room: { v: 1, look: 'daylight', shell: 'daylight', finish: { wall: ['plaster', '#e9d9c2'], floor: ['boards', '#a9774a'] }, board: { place: 'right', tint: 'oak' },
    things: [
      { is: 'kilim', at: [7, 7], turn: 0, tint: 'madder' }, { is: 'peacock', at: [4, 6], turn: 1, tint: 'terracotta' }, { is: 'hangingchair', at: [11, 6], turn: 6, tint: 'cream' }, { is: 'pouf', at: [8, 7], turn: 0, tint: 'cognac' },
      { is: 'figtree', at: [2, 2], turn: 0, tint: 'terracotta' }, { is: 'pots', at: [11, 9], turn: 0, tint: 'terracotta' }, { is: 'trailing', at: [2, 6], turn: 0, tint: 'white' }, { is: 'guitar', at: [5, 1], turn: 0, tint: 'spruce' },
    ],
    wall: [{ is: 'weaving', at: [10, 14], tint: 'dusk' }, { is: 'fairylights', at: [24, 18], tint: 'warm' }],
    ledge: 15 } },
};
