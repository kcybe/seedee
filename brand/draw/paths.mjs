// Small helpers for drawing letters as paths and bending them. Paths use absolute M L C Q Z only.
export const r1 = (n) => +n.toFixed(1);
export function parse(d) {
  const t = d.match(/[MLCQZ]|-?\d*\.?\d+/g), subs = []; let i = 0, cmd, at, cur, start;
  const n = () => +t[i++], pt = () => [n(), n()];
  while (i < t.length) {
    if (/[MLCQZ]/.test(t[i])) cmd = t[i++];
    if (cmd === 'M') { at = start = pt(); subs.push(cur = { start: at, segs: [] }); cmd = 'L'; }
    else if (cmd === 'L') { const p = pt(); cur.segs.push({ line: true, c: [lerp(at, p, 1 / 3), lerp(at, p, 2 / 3), p] }); at = p; }
    else if (cmd === 'C') { const c = [pt(), pt(), pt()]; cur.segs.push({ c }); at = c[2]; }
    else if (cmd === 'Q') { const q = pt(), p = pt(); cur.segs.push({ c: [lerp(at, q, 2 / 3), lerp(p, q, 2 / 3), p] }); at = p; }
    else if (cmd === 'Z') { if (Math.hypot(at[0] - start[0], at[1] - start[1]) > 0.01) cur.segs.push({ line: true, c: [lerp(at, start, 1 / 3), lerp(at, start, 2 / 3), start] }); at = start; }
  }
  return subs;
}
export const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
function split([a, b, c, d], t) { const ab = lerp(a, b, t), bc = lerp(b, c, t), cd = lerp(c, d, t), abc = lerp(ab, bc, t), bcd = lerp(bc, cd, t), m = lerp(abc, bcd, t); return [[a, ab, abc, m], [m, bcd, cd, d]]; }
// Bends a path with f([x, y]) => [x, y]. `straight` keeps lines lines, for perspective.
export function bend(d, f, { cuts = 3, straight = false } = {}) {
  return parse(d).map((s) => {
    let at = s.start, out = `M${f(at).map(r1).join(' ')}`;
    for (const { line, c } of s.segs) {
      if (line && straight) { out += `L${f(c[2]).map(r1).join(' ')}`; at = c[2]; continue; }
      let rest = [at, ...c];
      for (let k = cuts; k > 0; k--) { let one = rest; if (k > 1) [one, rest] = split(rest, 1 / k); out += `C${one.slice(1).map((p) => f(p).map(r1).join(' ')).join(' ')}`; }
      at = c[2];
    }
    return out + 'Z';
  }).join('');
}
export const move = (d, x, y, sx = 1, sy = sx, rot = 0, [ox, oy] = [0, 0]) => { const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180); return bend(d, ([a, b]) => { const u = (a - ox) * sx, v = (b - oy) * sy; return [x + u * c - v * s, y + u * s + v * c]; }, { cuts: 1, straight: true }); };
export const oval = (cx, cy, rx, ry = rx, rot = 0) => { const k = 0.5523, c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180), p = (x, y) => `${r1(cx + x * c - y * s)} ${r1(cy + x * s + y * c)}`; return `M${p(rx, 0)}C${p(rx, ry * k)} ${p(rx * k, ry)} ${p(0, ry)}C${p(-rx * k, ry)} ${p(-rx, ry * k)} ${p(-rx, 0)}C${p(-rx, -ry * k)} ${p(-rx * k, -ry)} ${p(0, -ry)}C${p(rx * k, -ry)} ${p(rx, -ry * k)} ${p(rx, 0)}Z`; };
// A slice of a ring, from angle a to b in degrees, clockwise from the right.
export const slice = (cx, cy, r0, r, a, b) => { const p = (q, t) => `${r1(cx + q * Math.cos(t * Math.PI / 180))} ${r1(cy + q * Math.sin(t * Math.PI / 180))}`, big = Math.abs(b - a) > 180 ? 1 : 0; return `M${p(r, a)}A${r} ${r} 0 ${big} 1 ${p(r, b)}L${p(r0, b)}A${r0} ${r0} 0 ${big} 0 ${p(r0, a)}Z`; };
