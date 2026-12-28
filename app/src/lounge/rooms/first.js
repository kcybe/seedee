// The first four lounges.
export const ROOMS = {
  evening: { name: 'Evening', line: 'A leather chair by the lamp', room: { v: 1, look: 'walnut', shell: 'parlour', board: { place: 'left', tint: 'walnut' },
    things: [
      { is: 'persian', at: [8, 6], turn: 0, tint: 'madder' }, { is: 'armchair', at: [9, 4], turn: 7, tint: 'cognac' }, { is: 'floorlamp', at: [10, 1], turn: 0, tint: 'linen' },
      { is: 'sidetable', at: [6, 5], turn: 0, tint: 'walnut' }, { is: 'snakeplant', at: [6, 5], turn: 1, tint: 'white' }, { is: 'tablelamp', at: [5, 1], turn: 0, tint: 'ink' },
      { is: 'monstera', at: [12, 2], turn: 5, tint: 'terracotta' }, { is: 'crate', at: [2, 6], turn: 1, tint: 'walnut' },
    ],
    wall: [{ is: 'frame', at: [18, 15], tint: 'walnut' }, { is: 'frame', at: [23, 15], tint: 'walnut' }],
    more: [{ is: 'camera', exact: [10.05, 3.7, 340], tint: 'black' }], finish: { needs: 2 }, // beside the player
    ledge: 15 } },
  daylight: { name: 'Daylight', line: 'Oak, linen and a window to the garden', room: { v: 1, look: 'daylight', shell: 'daylight', board: { place: 'right', tint: 'oak' },
    things: [
      { is: 'stripes', at: [6, 6], turn: 0, tint: 'chalk' }, { is: 'bench', at: [3, 1], turn: 0, tint: 'oak' }, { is: 'monstera', at: [1, 4], turn: 5, tint: 'white' }, { is: 'cushion', at: [5, 6], turn: 1, tint: 'rust' },
      { is: 'cushion', at: [8, 6], turn: 0, tint: 'oat' }, { is: 'snakeplant', at: [6, 1], turn: 0, tint: 'terracotta' }, { is: 'hanginglamp', at: [6, 2], turn: 0, tint: 'white' }, { is: 'crate', at: [11, 5], turn: 1, tint: 'oak' },
    ],
    wall: [{ is: 'poster', at: [6, 13], tint: 'sun' }],
    ledge: 15 } },
  rain: { name: 'Rain', line: 'A sofa high above a wet city', room: { v: 1, look: 'rain', shell: 'city', board: { place: 'left', tint: 'walnut' },
    things: [
      { is: 'round', at: [9, 8], turn: 0, tint: 'ink' }, { is: 'sofa', at: [9, 4], turn: 0, tint: 'petrol' }, { is: 'floorlamp', at: [12, 1], turn: 0, tint: 'linen' }, { is: 'crate', at: [3, 6], turn: 1, tint: 'walnut' }, { is: 'tablelamp', at: [5, 1], turn: 0, tint: 'ochre' },
      { is: 'cushion', at: [11, 8], turn: 1, tint: 'rust' }, { is: 'monstera', at: [8, 1], turn: 4, tint: 'ink' },
    ],
    wall: [],
    ledge: 15 } },
  empty: { name: 'Empty room', line: 'Yours to begin', room: { v: 1, look: 'studio', shell: 'studio', board: { place: 'left', tint: 'white' }, things: [], wall: [], ledge: 0 } },
};
