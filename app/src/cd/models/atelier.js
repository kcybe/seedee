// A radiogram of the late fifties, made small: an exact box that floats between two boards, slots to hear through, and a cover of clear acrylic bent from one sheet.
import { bent, block, cutEdge, together } from './shapes.js';
import { timber } from './grain.js';
import { oblong } from './kit.js';

export default function atelier(k) {
  const x = 0.806, z = 0.73, top = 0.305, high = 0.095, wood = timber(k, 0xb98a5a), grey = k.paint(0xa3a29c, 'matte');
  k.body(oblong(x, z, 0.014), { low: 0.07, top, under: 0.008, edge: 0.008, step: oblong(0.75, 0.674, 0.02) }); k.well({ made: grey }); k.hub({ r: 0.55, made: 'keys' });
  k.add(together(...[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2; return [block(0.1, 0.01, 0.022, 0.004), [Math.cos(a) * 0.4, -0.0125, Math.sin(a) * 0.4], [0, -a, 0]]; })), 'rubber', { on: k.platter, smooth: true }); // three pads for the disc
  for (const s of [-1, 1]) k.box(0.052, top + high + 0.006, 1.49, wood, { at: [s * (x + 0.0265), (top + high + 0.006) / 2, 0], r: 0.006, mirrored: true });

  // the cover lies between the boards, which shut it at its sides
  k.hinge({ at: [0, top + 0.003, -z + 0.02], by: -1.62 });
  const { sheet, edges } = bent([[0, 0], [0, high], [1.405, high], [1.405, 0]], { half: x - 0.004, thick: 0.014, r: 0.04 });
  k.add(sheet, k.clear({ color: 0x9aa0a6, body: 0.03, edge: 0.36, env: 0.22, veil: 0.12 }), { on: k.lid, order: 5 }); k.add(edges, cutEdge(k), { on: k.lid, order: 6, smooth: true });
  for (const s of [-0.5, 0.5]) k.box(0.13, 0.012, 0.03, 'chrome', { at: [s, top + 0.004, -z + 0.018], r: 0.005, smooth: true });

  k.display({ at: [0.53, 0.238, z + 0.0015], width: 0.5, glass: true });
  let at = 0.28; for (const [name, w] of [['prev', 0.066], ['play', 0.1], ['next', 0.066], ['eject', 0.066], ['shuffle', 0.066], ['repeat', 0.066]]) { k.key(name, { at: [at + w / 2, 0.128, z], shape: 'block', w, h: 0.062, corner: 0.007, high: 0.016 }); at += w + 0.014; }
  const slots = [-0.535, -0.035].map((s) => k.grille({ at: [s, 0.182, z + 0.001], w: 0.47, h: 0.18, slots: 0.13, hole: 0.0105, gap: 0.0125, within: (u, v) => Math.abs(u) < 0.2 && Math.round(v / 0.0125) % 2 === 0, colour: '#fff' }).material);
  // behind the slots it is dark, or there is pale cloth where they would be lost; and the boards are of the wood the box is made of, if it is of any
  k.dress = ({ finish }) => { for (const m of slots) m.color.set(finish === 'black' || finish === 'piano' ? 0x8d8a80 : 0x08080a); wood.color.set(finish === 'walnut' ? 0x8f5f3e : 0xb98a5a); };
}
