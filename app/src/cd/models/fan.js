// The quiet one: a white square full of small holes, with a disc that lies open in it, and a cord to pull.
import * as THREE from 'three';
import { circleLike, inset, loft } from '../geo.js';
import { squared } from './kit.js';

export default function fan(k) {
  const half = 0.75, top = 0.26, edge = 0.064, rim = 0.672, floor = top - 0.09, wide = 1.6, shape = squared(half, 0.27);
  k.disc = top - 0.045;
  k.body(shape, { top, under: 0.04, edge, well: rim });
  k.turned([[0, floor], [0.622, floor], [0.636, floor + 0.004], [0.645, floor + 0.014], [0.648, top - 0.05], [0.654, top - 0.026], [0.662, top - 0.01], [rim, top - 0.0005]].reverse(), 'body', { shadow: true });
  k.eye({ y: floor }); k.hub({ r: 0.15, made: 'body', spindle: 'body' });

  // Holes from the edge of the dish to halfway down the sides: the print goes over the round edge with them, as far along it as across the top.
  const field = k.grille({ at: [0, 0, 0], w: wide, h: wide, hole: 0.0115, gap: 0.0215, within: (x, y) => Math.hypot(x, y) > rim + 0.014 && Math.hypot(...[x, y].map((v) => Math.max(0, Math.abs(v) - 0.48) ** 1.25)) ** 0.8 < 0.27 });
  const pts = shape(), rings = [...[1.25, 1, 0.75, 0.5, 0.25].map((a) => [inset(pts, edge * (1 - Math.sin(a)) - 0.0004), top - edge * (1 - Math.cos(a)) + 0.0004, inset(pts, edge * (1 - a))]), [inset(pts, edge), top + 0.0006], [circleLike(pts, rim + 0.004), top + 0.0006]];
  field.geometry.dispose(); field.geometry = loft(rings.map(([pts, y]) => ({ pts, y })));
  field.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(rings.flatMap(([a, , flat = a]) => flat.flatMap(([x, z]) => [x / wide + 0.5, 0.5 - z / wide])), 2));

  k.display({ at: [-0.24, 0.112, half + 0.001], width: 0.4, glass: true });
  ['prev', 'play', 'next', 'eject', 'shuffle', 'repeat'].forEach((n, i) => k.key(n, { at: [0.03 + i * 0.088, 0.112, half], size: n === 'play' ? 1 : 0.8, ring: null, deep: 0.004 }));

  // The cord lies there in a bow, and is pulled a little tighter whenever somebody presses play.
  const path = (pull) => new THREE.CatmullRomCurve3([[0.53, 0.05, 0.72], [0.533, 0.03, 0.757], [0.55, 0.0095, 0.788 - pull * 0.006], [0.62, 0.0095, 0.838 - pull * 0.022], [0.715, 0.0095, 0.832 - pull * 0.03], [0.785, 0.0095, 0.765 - pull * 0.022], [0.807 + pull * 0.012, 0.012, 0.67 - pull * 0.01], [0.807 + pull * 0.02, 0.02, 0.6 - pull * 0.03]].map((p) => new THREE.Vector3(...p))), tube = (pull) => new THREE.TubeGeometry(path(pull), 48, 0.0065, 8);
  const cord = k.add(tube(0), 'body', { shadow: true, moves: true }), [loose, tight] = [0, 1].map((pull) => { const g = tube(pull), a = g.attributes.position.array.slice(); g.dispose(); return a; });
  const bead = k.turned([[0, -0.034], [0.013, -0.034], [0.0195, -0.028], [0.0195, 0.026], [0.012, 0.034], [0, 0.034]], 'body', { round: 32, at: [0.807, 0.0205, 0.585], turn: [-Math.PI / 2, 0, 0], shadow: true, mirrored: true, moves: true });
  let was = 0;
  k.tick = (dt, { bands }) => {
    const pull = bands.length ? Math.sin((k.player.keys.play.userData.t ?? 0) * Math.PI) : 0; if (pull === was) return false;
    const { position } = cord.geometry.attributes; position.array.forEach((_, i, all) => { all[i] = loose[i] + (tight[i] - loose[i]) * pull; }); position.needsUpdate = true;
    bead.position.set(0.807 + pull * 0.02, 0.0205, 0.585 - pull * 0.03); was = pull; return true;
  };
}
