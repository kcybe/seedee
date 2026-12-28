// The one it all began with: a rounded square of one piece, and a round glass lid that lies flush in it.
import * as THREE from 'three';
import { round, squared } from './kit.js';

export default function classic(k) {
  const R = 0.7, front = 0.78, back = [0, 0, R - 0.012];
  k.body(squared(front, 0.3), { step: round(R) }); k.well(); k.hub();
  k.hinge({ at: [0, k.top - 0.008, -R + 0.012] }); k.pane(round(R - 0.006), { at: back });
  k.add(new THREE.CapsuleGeometry(0.014, 0.2, 6, 20), 'trim', { on: k.lid, at: [0, 0.004, 0], turn: [0, 0, Math.PI / 2] });
  k.display({ at: [-0.19, 0.2, front + 0.001] });
  // shuffle and repeat are smaller keys, under the others
  for (const [name, x, y = 0.2, size] of [['prev', 0.2], ['play', 0.3], ['next', 0.4], ['eject', 0.5], ['shuffle', 0.3, 0.122, 0.68], ['repeat', 0.4, 0.122, 0.68]]) k.key(name, { at: [x, y, front], size });
}
