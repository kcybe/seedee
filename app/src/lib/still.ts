// A picture of one's own room as it is when nothing plays, kept on this device. It is there at once when Seedee opens (public/look.js puts it up, before the app itself has come),
// and the room takes its place without anything moving, as it was taken from just where the eye rests.
export interface Still { whose: string; key: string; at: { x: number; y: number; w: number; h: number; round: number; W: number; H: number }; page: string; src: string }
const NAME = 'seedee.still', ID = 'still';

export const still = (): Still | null => { try { return JSON.parse(localStorage.getItem(NAME)!) as Still | null; } catch { return null; } };
export function keepStill(s: Still) { try { localStorage.setItem(NAME, JSON.stringify(s)); } catch { forgetStill(); } } // there is no room for it, so the room comes without one
export function forgetStill() { try { localStorage.removeItem(NAME); } catch { /* there is none */ } document.getElementById(ID)?.remove(); }
let mine = false; // whether the one that is kept was taken since Seedee was opened, as another version may draw another picture
/** `of` is what lounge/visit.js gives. */
export function takeStill(whose: string, of: { canvas: HTMLCanvasElement; name: string; page: string; at: Still['at'] } | null | undefined) {
  if (!of) return; let n = 0; const all = `${whose} ${of.name} ${of.page} ${Object.values(of.at)}`; for (let i = 0; i < all.length; i++) n = Math.imul(n, 31) + all.charCodeAt(i) | 0;
  const key = String(n); if (mine && still()?.key === key) return; mine = true;
  keepStill({ whose, key, at: of.at, page: of.page, src: of.canvas.toDataURL('image/jpeg', 0.82) });
}
/** It is on the page, under everything else, as public/look.js hangs it. Of somebody else there is none. */
export function hang(whose: string) {
  const s = still(); if (!s || s.whose !== whose) return forgetStill(); if (document.getElementById(ID)?.dataset.key === s.key) return;
  const box = document.createElement('div'), image = new Image(), { x, y, w, h, round, W, H } = s.at;
  box.id = ID; box.dataset.key = s.key; box.style.background = s.page; image.alt = ''; image.src = s.src;
  Object.assign(image.style, { left: `${x}px`, top: `${y}px`, width: `calc(100% - ${W - w}px)`, height: `calc(100% - ${H - h}px)`, borderRadius: `${round}px` });
  box.append(image); document.getElementById(ID)?.remove(); document.body.prepend(box);
}
