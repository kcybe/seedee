// The records there are in a lounge. Who opens one says which, and how a cover is drawn: from its picture in the app, made up on the workbench.
export const RECORDS = [], byId = {}; // each with its place in the list as `n`
let paint = (g, a, x, y, size) => { g.fillStyle = a.room; g.fillRect(x, y, size, size); };
export function stock(list, how) {
  RECORDS.splice(0, RECORDS.length, ...list.map((a, n) => ({ ...a, room: a.room ?? '#8a8a90', n }))); for (const id in byId) delete byId[id];
  for (const a of RECORDS) byId[a.id] = a;
  if (how) paint = how;
}
export const drawCover = (g, a, x, y, size) => paint(g, a, x, y, size);
export function coverCanvas(a, size = 512) { const c = document.createElement('canvas'); c.width = c.height = size; drawCover(c.getContext('2d'), a, 0, 0, size); return c; }
