// Calm and light: the white studio, the tearoom, the house of the fifties and the loft.
export const ROOMS = {
  white: { name: 'White studio', line: 'A desk, a good chair and nothing in the way', room: { v: 1, look: 'studio', shell: 'studio', board: { place: 'right', tint: 'white' }, finish: { wall: ['plaster', '#f3f2ef'], floor: ['concrete', '#dcdad6'] },
    things: [
      { is: 'desk', at: [3, 2], turn: 0, tint: 'white' }, { is: 'laptop', at: [3, 2], turn: 0, tint: 'silver' }, { is: 'taskchair', at: [3, 5], turn: 3, tint: 'fog' }, { is: 'arclamp', at: [1, 4], turn: 0, tint: 'chrome' },
      { is: 'modular', at: [11, 6], turn: 6, tint: 'chalk' }, { is: 'round', at: [7, 7], turn: 0, tint: 'cream' }, { is: 'plinth', at: [6, 5], turn: 0, tint: 'ultramarine' },
    ],
    wall: [{ is: 'wallshelf', at: [6, 16], tint: 'white' }],
    ledge: 8 } },
  tearoom: { name: 'Tearoom', line: 'Low, quiet, and the kettle is on', room: { v: 1, look: 'daylight', shell: 'daylight', board: { place: 'right', tint: 'oak' }, finish: { wall: ['plaster', '#e9e0cf'], floor: ['herringbone', '#d6b88f'] },
    things: [
      { is: 'tatami', at: [7, 6], turn: 0, tint: 'green' }, { is: 'lowtable', at: [7, 6], turn: 0, tint: 'oak' }, { is: 'teaset', at: [7, 6], turn: 1, tint: 'rust' }, { is: 'floorchair', at: [3, 6], turn: 2, tint: 'indigo' },
      { is: 'screen', at: [3, 1], turn: 0, tint: 'oak' }, { is: 'andon', at: [6, 3], turn: 0, tint: 'walnut' }, { is: 'bonsai', at: [12, 1], turn: 0, tint: 'ink' }, { is: 'cushion', at: [11, 6], turn: 1, tint: 'rust' },
    ],
    wall: [],
    ledge: 8 } },
  fifties: { name: 'The fifties', line: 'Bent plywood under a star of a lamp', room: { v: 1, look: 'walnut', shell: 'parlour', board: { place: 'left', tint: 'walnut' }, finish: { wall: ['plaster', '#b9b48f'], floor: ['herringbone', '#a8754a'] },
    things: [
      { is: 'atomrug', at: [6, 7], turn: 0, tint: 'mustard' }, { is: 'lounger', at: [9, 5], turn: 7, tint: 'black' }, { is: 'footstool', at: [7, 8], turn: 7, tint: 'black' }, { is: 'coffeetable', at: [3, 7], turn: 0, tint: 'walnut' },
      { is: 'starlamp', at: [7, 3], turn: 0, tint: 'brass' }, { is: 'rubberplant', at: [8, 1], turn: 0, tint: 'white' }, { is: 'tablelamp', at: [5, 1], turn: 0, tint: 'ochre' }, { is: 'teaset', at: [3, 7], turn: 0, tint: 'celadon' },
    ],
    wall: [{ is: 'starclock', at: [25, 14], tint: 'walnut' }],
    ledge: 15 } },
  loft: { name: 'Loft', line: 'Brick, tan leather, and the volume up', room: { v: 1, look: 'walnut', shell: 'parlour', board: { place: 'left', tint: 'walnut' }, finish: { wall: ['brick', '#9a5b45'], floor: ['concrete', '#8f8c87'] },
    things: [
      { is: 'loftsofa', at: [9, 4], turn: 0, tint: 'tan' }, { is: 'factorylamp', at: [7, 4], turn: 0, tint: 'black' }, { is: 'tripod', at: [11, 8], turn: 7, tint: 'black' },
      { is: 'speaker', at: [7, 1], turn: 0, tint: 'walnut' }, { is: 'speaker', at: [12, 1], turn: 0, tint: 'walnut' }, { is: 'stool', at: [4, 6], turn: 0, tint: 'red' }, { is: 'crate', at: [2, 6], turn: 2, tint: 'oak' }, { is: 'headphones', at: [5, 1], turn: 7, tint: 'cognac' },
    ],
    wall: [{ is: 'bicycle', at: [24, 14], tint: 'cream' }],
    ledge: 15 } },
};
