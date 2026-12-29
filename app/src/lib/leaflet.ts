// Which key does what, and where it counts: what the card shows (components/Keys.tsx) and the table in the README (test/keys.test.js holds the two against each other).
// `keys` are the ways to the same thing. A word in one is a key by itself, and those with Shift, Ctrl or ⌘ before them go with that.
export interface Fact { keys: string[]; does: string }
export interface Place { where: string; note?: string; facts: Fact[] }

export const LEAFLET: Place[] = [
  { where: 'Nearly everywhere', facts: [
    { keys: ['Space'], does: 'Play or pause' },
    { keys: ['/', 'Ctrl/⌘ K'], does: 'Search' },
    { keys: ['?', 'Ctrl/⌘ /'], does: 'All the keys' },
    { keys: ['Ctrl/⌘ Z'], does: 'Undo, while it’s offered' },
    { keys: ['Esc'], does: 'One step back' },
  ] },
  { where: 'At the player and on pages', note: 'Not in Discover.', facts: [
    { keys: ['Shift ← →'], does: '10 seconds back or ahead' },
    { keys: ['M'], does: 'Mute' },
    { keys: ['L'], does: 'Heart the song' },
    { keys: ['S'], does: 'Shuffle' },
    { keys: ['R'], does: 'Repeat' },
  ] },
  { where: 'At the player', note: 'The volume also on a page that doesn’t scroll.', facts: [
    { keys: ['← →'], does: 'Track before or after' },
    { keys: ['↑ ↓'], does: 'Volume' },
  ] },
  { where: 'On the shelf', facts: [
    { keys: ['← →'], does: 'Disc by disc' },
    { keys: ['Enter'], does: 'Play the one in front' },
    { keys: ['A – Z'], does: 'Jump to a letter, or a name' },
  ] },
  { where: 'In a room on a profile', facts: [
    { keys: ['← → ↑ ↓'], does: 'Look around' },
    { keys: ['Enter'], does: 'To the discs, and play one' },
  ] },
  { where: 'Furnishing a room', facts: [
    { keys: ['← → ↑ ↓'], does: '5 cm, with Shift 25 cm' },
    { keys: ['R', 'Shift R'], does: 'An eighth of a turn' },
    { keys: [', .'], does: 'Five degrees' },
    { keys: ['Delete'], does: 'Out of the room' },
    { keys: ['Ctrl/⌘ Z'], does: 'Undo' },
  ] },
  { where: 'In Discover', facts: [
    { keys: ['↑ ↓'], does: 'Song before or after' },
    { keys: ['Space'], does: 'Play or pause' },
  ] },
];
