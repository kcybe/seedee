import * as THREE from 'three';

// Blurred rounded square. Drawn as an offset canvas shadow because Safari has no canvas blur filter.
export function softSquare(margin, radius, blur, color) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), s = 256 - 2 * margin;
  g.shadowColor = color; g.shadowBlur = blur * 2; g.shadowOffsetX = 1000; g.fillStyle = '#000';
  g.beginPath(); g.roundRect(margin - 1000, margin, s, s, radius); g.fill();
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
// large faces flat and the fillets smooth.
export function loft(rings, { capStart = false, capEnd = false } = {}) {
  const pos = [], idx = [], N = rings[0].pts.length;
  for (const r of rings) for (const [x, z] of r.pts) pos.push(x, r.y, z);
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N; i++) {
    const a = k * N + i, b = k * N + ((i + 1) % N), c = a + N, d = b + N;
    idx.push(a, c, b, b, c, d);
  }
  const cap = (k, flip) => {
    const o = pos.length / 3; pos.push(0, rings[k].y, 0);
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
export function simply(mesh, shape) { let made; mesh.userData.simple = () => (made ??= shape()); return mesh; }

// Quarter-round steps between two profile points: returns [inset, y] pairs.
export function fillet(r, y, dir, steps = 7) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI / 2;
    out.push([r * (1 - Math.cos(t)), y + dir * r * Math.sin(t)]);
  }
  return out;
}
