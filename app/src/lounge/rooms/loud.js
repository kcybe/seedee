// Colour: pop, neon, the seventies and a house full of plants.
export const ROOMS = {
  pop: { name: 'Pop', style: 'pop', line: 'Every colour, and a cactus', room: { v: 1, look: 'studio', shell: 'studio', finish: { wall: ['plaster', '#f0b6bd'], floor: ['checks', '#e58a9c'], needs: 2 }, board: { place: 'left', tint: 'white' },
    things: [
      { is: 'popsofa', at: [10, 2], turn: 0, tint: 'poolside' }, { is: 'blobchair', at: [6, 7], turn: 1, tint: 'butter' }, { is: 'stacktable', at: [10, 6], turn: 0, tint: 'primary' },
      { is: 'mushroomlamp', at: [2, 6], turn: 0, tint: 'tangerine' }, { is: 'cactus', at: [12, 6], turn: 2, tint: 'green' }, { is: 'duck', at: [5, 1], turn: 1, tint: 'yellow' },
    ],
    wall: [{ is: 'smile', at: [21, 14], tint: 'sunny' }, { is: 'wavymirror', at: [28, 14], tint: 'lilac' }], more: [{ is: 'dinosaur', exact: [5.7, 3.8, 35], tint: 'fern' }],
    ledge: 15 } },
  neon: { name: 'Neon', style: 'neon', line: 'Insert coin, turn it up', room: { v: 1, look: 'night', shell: 'neon', finish: { wall: ['tiles', '#4a3f68'], floor: ['tiles', '#2a2735'], needs: 2 }, board: { place: 'left', tint: 'black' },
    things: [
      { is: 'arcade', at: [10, 2], turn: 7, tint: 'violet' }, { is: 'synth', at: [7, 7], turn: 0, tint: 'ink' }, { is: 'gamingchair', at: [11, 6], turn: 6, tint: 'violet' }, { is: 'lightbars', at: [7, 3], turn: 0, tint: 'dusk' },
      { is: 'glowcube', at: [4, 5], turn: 1, tint: 'blue' }, { is: 'beanbag', at: [3, 8], turn: 0, tint: 'plum' }, { is: 'cassettes', at: [5, 1], turn: 0, tint: 'violet', exact: [10.1, 3.6, 345] },
    ],
    wall: [{ is: 'neondisc', at: [19, 17], tint: 'pink' }],
    ledge: 15 } },
  seventies: { name: 'Seventies', style: 'seventies', line: 'Low, brown and in no hurry', room: { v: 1, look: 'walnut', shell: 'parlour', finish: { wall: ['plaster', '#e6d3ab'], floor: ['boards', '#6b412a'] }, board: { place: 'left', tint: 'walnut' },
    things: [
      { is: 'shagrug', at: [7, 7], turn: 0, tint: 'cream' }, { is: 'cordsofa', at: [10, 2], turn: 0, tint: 'caramel' }, { is: 'globechair', at: [11, 6], turn: 7, tint: 'orange' }, { is: 'domelamp', at: [5, 1], turn: 0, tint: 'orange' },
      { is: 'tvset', at: [2, 7], turn: 1, tint: 'walnut' }, { is: 'sidetable', at: [7, 6], turn: 0, tint: 'walnut' }, { is: 'lavalamp', at: [7, 6], turn: 0, tint: 'orange' },
    ],
    wall: [{ is: 'bands', at: [24, 10], tint: 'sunset' }],
    ledge: 15 } },
  boho: { name: 'Boho', style: 'boho', line: 'Cane, wool and too many plants', room: { v: 1, look: 'daylight', shell: 'daylight', finish: { wall: ['plaster', '#e9d9c2'], floor: ['boards', '#a9774a'] }, board: { place: 'left', tint: 'oak' },
    things: [
      { is: 'kilim', at: [7, 7], turn: 0, tint: 'madder' }, { is: 'peacock', at: [9, 5], turn: 1, tint: 'terracotta' }, { is: 'pouf', at: [6, 7], turn: 0, tint: 'cognac' },
      { is: 'figtree', at: [11, 2], turn: 0, tint: 'terracotta' }, { is: 'pots', at: [2, 6], turn: 0, tint: 'terracotta' }, { is: 'trailing', at: [1, 5], turn: 0, tint: 'white' }, { is: 'guitar', at: [7, 3], turn: 0, tint: 'spruce' }, { is: 'dolls', at: [5, 1], turn: 0, tint: 'red' },
    ],
    wall: [{ is: 'weaving', at: [21, 14], tint: 'dusk' }, { is: 'fairylights', at: [8, 19], tint: 'warm' }],
    ledge: 15 } },
};
