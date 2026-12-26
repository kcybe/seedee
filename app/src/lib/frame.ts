// Where a room is in the window: a panel on the page, under the bar, with the page's own background around it. The page and the canvas behind it both go by this, so
// it lies on whole pixels of the screen, or there would be a seam between the two.
export interface Frame { x: number; y: number; w: number; h: number; round: number }
let probe: HTMLElement | null = null; // lounge.css says how far it stays from the edges
export function frame(): Frame & { under: number } {
  const sheet = document.getElementById('store')!, bar = sheet.querySelector('.bar')!, find = bar.querySelector('.find')!, r = window.devicePixelRatio || 1, on = (v: number) => Math.round(v * r) / r;
  if (!probe?.isConnected) { probe = document.createElement('i'); probe.className = 'lounge-place'; sheet.append(probe); }
  const at = probe.getBoundingClientRect(), under = bar.getBoundingClientRect().bottom, search = find.getBoundingClientRect(), tabs = bar.querySelector('.tabs')!.getBoundingClientRect();
  // On a phone the search has a row of its own, which isn't there in a room.
  const x = on(at.left), y = on(search.height && search.top >= tabs.bottom ? search.top : under);
  return { x, y, w: on(at.right) - x, h: Math.max(120, on(at.bottom) - y), round: parseFloat(getComputedStyle(probe).borderRadius) || 0, under };
}
