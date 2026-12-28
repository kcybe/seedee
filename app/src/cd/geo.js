import * as THREE from 'three';

// Blurred rounded square, or something longer. Drawn as an offset canvas shadow because Safari has no canvas blur filter.
export function softSquare(margin, radius, blur, color, wide = 256, high = 256) {
  const c = document.createElement('canvas'); c.width = wide; c.height = high;
  const g = c.getContext('2d'), s = wide - 2 * margin, h = high - 2 * margin;
  g.shadowColor = color; g.shadowBlur = blur * 2; g.shadowOffsetX = 1000; g.fillStyle = '#000';
  g.beginPath(); g.roundRect(margin - 1000, margin, s, h, Math.min(radius, s / 2, h / 2)); g.fill();
  return new THREE.CanvasTexture(c);
}

// Outline of a square whose corners are quarter superellipses, so curvature
// eases in instead of jumping the way a plain arc does.
export function squircle(half, corner, n = 2.5, flat = 10, arc = 26) {
  const pts = [];
  const e = half - corner;
  for (let q = 0; q < 4; q++) {
    const c = Math.round(Math.cos(q * Math.PI / 2)), s = Math.round(Math.sin(q * Math.PI / 2));
    const push = (x, z) => pts.push([x * c - z * s, x * s + z * c]);
    for (let i = 0; i < flat; i++) push(half, -e + (2 * e * i) / flat);
    for (let i = 0; i < arc; i++) {
      const t = (i / arc) * Math.PI / 2;
      push(e + corner * Math.cos(t) ** (2 / n), e + corner * Math.sin(t) ** (2 / n));
    }
  }
  return pts;
}

// The same for what isn't square, `x` and `z` from its middle to its sides. With corners as big as that, and `n` 2, it is a circle.
export function slab(x, z, corner, n = 2.5, flat = 10, arc = 26) {
  const pts = [], a = x - corner, b = z - corner;
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const turned = sx !== sz; // every other side goes along x, and its corner is walked the other way round
    for (let i = 0; i < flat; i++) { const t = -1 + (2 * i) / flat; pts.push(turned ? [-sz * a * t, sz * z] : [sx * x, sx * b * t]); }
    for (let i = 0; i < arc; i++) { const t = (i / arc) * Math.PI / 2, c = Math.cos(t) ** (2 / n), s = Math.sin(t) ** (2 / n); pts.push(turned ? [sx * (a + corner * s), sz * (b + corner * c)] : [sx * (a + corner * c), sz * (b + corner * s)]); }
  }
  return pts;
}

// Any shape without dents, from its corners, which become round. `many` points in all, as far apart as they can be.
export function rounded(corners, radius, many = 144) {
  const n = corners.length, twice = corners.reduce((sum, [x, z], i) => { const [u, w] = corners[(i + 1) % n]; return sum + x * w - u * z; }, 0), own = twice > 0 ? corners : [...corners].reverse(), path = [];
  own.forEach((p, i) => {
    const r = Array.isArray(radius) ? radius[twice > 0 ? i : n - 1 - i] : radius, to = (q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
    const a = to(own[(i + n - 1) % n]), b = to(own[(i + 1) % n]), half = Math.acos(a[0] * b[0] + a[1] * b[1]) / 2, off = r / Math.tan(half), m = Math.hypot(a[0] + b[0], a[1] + b[1]), c = [p[0] + (a[0] + b[0]) / m * r / Math.sin(half), p[1] + (a[1] + b[1]) / m * r / Math.sin(half)];
    const from = Math.atan2(p[1] + a[1] * off - c[1], p[0] + a[0] * off - c[0]), way = Math.PI - 2 * half;
    for (let k = 0; k <= 24; k++) { const t = from + way * k / 24; path.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); }
  });
  const far = [0]; path.forEach((p, i) => { const q = path[(i + 1) % path.length]; far.push(far[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); });
  let i = 0;
  return Array.from({ length: many }, (_, k) => { const at = far.at(-1) * k / many; while (far[i + 1] <= at) i++; const p = path[i], q = path[(i + 1) % path.length], t = (at - far[i]) / (far[i + 1] - far[i]); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; });
}

export function inset(pts, d) {
  const N = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N];
    const tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1;
    return [p[0] - (tz / l) * d, p[1] + (tx / l) * d];
  });
}

// Circle sampled at the same angles as `pts`, so the two rings can be bridged.
export const circleLike = (pts, r) => pts.map(([x, z]) => { const l = Math.hypot(x, z); return [(x / l) * r, (z / l) * r]; });

// Skin a stack of rings. Vertices are shared, so area-weighted normals keep the
// large faces flat and the fillets smooth. The height of a ring can be a function of where it is, for what slopes.
export function loft(rings, { capStart = false, capEnd = false, off = false } = {}) { // `off`: its middle isn't in the middle of the room
  const pos = [], idx = [], N = rings[0].pts.length;
  for (const r of rings) for (const [x, z] of r.pts) pos.push(x, typeof r.y === 'function' ? r.y(x, z) : r.y, z);
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N; i++) {
    const a = k * N + i, b = k * N + ((i + 1) % N), c = a + N, d = b + N;
    idx.push(a, c, b, b, c, d);
  }
  const cap = (k, flip) => {
    const o = pos.length / 3, { pts, y } = rings[k], mid = [0, 1].map((j) => (typeof y === 'function' || off ? pts.reduce((sum, p) => sum + p[j], 0) / N : 0)); pos.push(mid[0], typeof y === 'function' ? y(...mid) : y, mid[1]);
    for (let i = 0; i < N; i++) { const a = k * N + i, b = k * N + ((i + 1) % N); flip ? idx.push(o, a, b) : idx.push(o, b, a); }
  };
  if (capStart) cap(0, true);
  if (capEnd) cap(rings.length - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// In big pixels a round thing needs far fewer corners, and those are most of the work there. `shape` makes it with few, the first time it is
// drawn that way (pixels.js). It may give nothing, where there is nothing of it to be seen, or null for the thing as it is.
export function simply(mesh, shape) { let made; mesh.userData.simple = () => (made ??= shape()); mesh.userData.unmake = () => { made?.dispose?.(); made = undefined; }; return mesh; }

// Quarter-round steps between two profile points: returns [inset, y] pairs.
export function fillet(r, y, dir, steps = 7) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI / 2;
    out.push([r * (1 - Math.cos(t)), y + dir * r * Math.sin(t)]);
  }
  return out;
}
