// Leather, brass and dark wood: the library, the cabin and the hotel bar.
export const ROOMS = {
  library: { name: 'Whisky library', line: 'Oxblood leather, old books and a decanter', style: 'library', room: { v: 1, look: 'walnut', shell: 'parlour', board: { place: 'left', tint: 'walnut' }, finish: { wall: ['panels', '#3f2417'], floor: ['dark', '#3a281c'] },
    things: [
      { is: 'persian', at: [8, 7], turn: 0, tint: 'madder' }, { is: 'chesterfield', at: [8, 6], turn: 0, tint: 'oxblood' }, { is: 'bookcase', at: [10, 1], turn: 0, tint: 'walnut' }, { is: 'floorlamp', at: [12, 3], turn: 0, tint: 'linen' },
      { is: 'bankerlamp', at: [5, 1], turn: 0, tint: 'green' }, { is: 'barcart', at: [2, 5], turn: 1, tint: 'brass' }, { is: 'footstool', at: [8, 9], turn: 0, tint: 'oxblood' },
    ],
    wall: [{ is: 'sconce', at: [17, 14], tint: 'linen' }],
    ledge: 15 } },
  reading: { name: 'Reading room', line: 'A wing chair, a gramophone and the whole evening', style: 'library', room: { v: 1, look: 'walnut', shell: 'parlour', board: { place: 'right', tint: 'walnut' }, finish: { wall: ['wainscot', '#33594a'], floor: ['herringbone', '#7a4d30'] },
    things: [
      { is: 'persian', at: [6, 7], turn: 0, tint: 'moss' }, { is: 'bookcase', at: [3, 1], turn: 0, tint: 'walnut' }, { is: 'wingchair', at: [5, 6], turn: 1, tint: 'cognac' }, { is: 'footstool', at: [8, 8], turn: 1, tint: 'cognac' },
      { is: 'sidetable', at: [2, 7], turn: 0, tint: 'walnut' }, { is: 'gramophone', at: [2, 7], turn: 1, tint: 'brass' }, { is: 'bankerlamp', at: [12, 1], turn: 0, tint: 'amber' }, { is: 'snakeplant', at: [12, 5], turn: 0, tint: 'white' }, { is: 'floorlamp', at: [4, 3], turn: 0, tint: 'linen' },
    ],
    wall: [],
    ledge: 15 } },
  cabin: { name: 'Cabin', line: 'A fire, a sheepskin and snow at the door', style: 'cabin', room: { v: 1, look: 'walnut', shell: 'parlour', board: { place: 'left', tint: 'oak' }, finish: { wall: ['slats', '#8a5c38'], floor: ['boards', '#6b412a'] },
    things: [
      { is: 'plaid', at: [9, 7], turn: 0, tint: 'red' }, { is: 'fireplace', at: [10, 1], turn: 0, tint: 'field' }, { is: 'fleecechair', at: [10, 6], turn: 7, tint: 'cream' }, { is: 'logbasket', at: [6, 3], turn: 0, tint: 'willow' },
      { is: 'stump', at: [7, 7], turn: 0, tint: 'oak' }, { is: 'lantern', at: [7, 7], turn: 1, tint: 'black' }, { is: 'tablelamp', at: [5, 1], turn: 0, tint: 'terracotta' }, { is: 'crate', at: [2, 6], turn: 1, tint: 'oak' }, { is: 'cushion', at: [5, 8], turn: 1, tint: 'moss' },
    ],
    wall: [{ is: 'snowshoes', at: [25, 15], tint: 'ash' }, { is: 'woodround', at: [18, 15], tint: 'oak' }],
    ledge: 15 } },
  hotelbar: { name: 'Hotel bar', line: 'Velvet shells, marble and a little gold', style: 'deco', room: { v: 1, look: 'walnut', shell: 'parlour', board: { place: 'left', tint: 'black' }, finish: { wall: ['fans', '#b98a80'], floor: ['checks', '#1f1f22'] },
    things: [
      { is: 'fanrug', at: [8, 7], turn: 0, tint: 'black' }, { is: 'shellchair', at: [6, 5], turn: 1, tint: 'emerald' }, { is: 'shellchair', at: [11, 5], turn: 0, tint: 'emerald' }, { is: 'marbletable', at: [8, 7], turn: 0, tint: 'white' }, { is: 'columnlamp', at: [9, 2], turn: 0, tint: 'black' },
      { is: 'kentia', at: [12, 1], turn: 0, tint: 'brass' }, { is: 'tablelamp', at: [5, 1], turn: 0, tint: 'white' }, { is: 'barcart', at: [2, 5], turn: 1, tint: 'brass' },
    ],
    wall: [{ is: 'sunburst', at: [20, 15], tint: 'brass' }],
    ledge: 15 } },
};
