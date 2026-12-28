// A record player for CDs: a block of wood on four feet, a metal plate on it, a platter with dots along its rim, and an arm. That has a lamp where others have a needle, and never touches the disc.
import * as THREE from 'three';
import { circleLike, inset, loft } from '../geo.js';
import { brushed } from './grain.js';
import { oblong } from './kit.js';
import { block, lathe, together } from './shapes.js';

export default function turntable(k) {
  const x = 0.86, z = 0.755, top = 0.235, deck = top + 0.01, disc = k.disc = 0.325, steel = k.paint(0xcfd0d3, 'metal'), plate = oblong(x - 0.032, z - 0.032, 0.02, 2);
  k.body(oblong(x, z, 0.02, 2), { low: 0.07, top, under: 0.012, edge: 0.01 }); k.well({ deep: 0.05, lens: false });
  k.feet({ inside: 0.17, r: 0.085 });
  k.add((few) => { const own = plate(few); return loft([[0, top - 0.004], [0, deck - 0.003], [0.003, deck], [0.012, deck], [0, deck, 0.654], [0, deck, 0.6465], [0, deck - 0.001, 0.646], [0, deck - 0.02, 0.646]].map(([d, y, r]) => ({ pts: r ? circleLike(own, r) : inset(own, d), y }))); }, 'deck', { shadow: true });
  k.add(together(...[[-1, -1], [1, 1], [-1, 1]].map(([a, b]) => [lathe([[0.017, 0], [0.016, 0.003], [0.007, 0.0035], [0.006, 0.001], [0, 0.001]], 24), [a * 0.775, deck, b * 0.67]])), steel, { smooth: true, fine: true });

  // the platter. As many dots go round as look still when it is as fast as it should be
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 64; g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#26272a'; for (const [u, v, r] of [[16, 18, 11], [48, 18, 11], [0, 46, 9], [32, 46, 9], [64, 46, 9]]) { g.beginPath(); g.arc(u, v, r, 0, 7); g.fill(); }
  const dots = k.keep(new THREE.CanvasTexture(c)); Object.assign(dots, { wrapS: THREE.RepeatWrapping, colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }); dots.repeat.set(66, 1);
  const on = k.platter, y = (v) => v - disc;
  k.turned([[0.6, y(0.2)], [0.63, y(0.2)], [0.636, y(0.256)], [0.636, y(0.262)]], steel, { on });
  k.turned([[0.636, y(0.262)], [0.636, y(0.304)]], k.keep(new THREE.MeshPhysicalMaterial({ color: 0xcfd0d3, metalness: 1, roughness: 0.3, map: dots })), { on, shadow: true });
  k.turned([[0.636, y(0.304)], [0.636, y(0.309)], [0.63, y(0.315)], [0.608, y(0.315)], [0.606, y(0.311)]], steel, { on });
  k.turned([[0.608, -0.016], [0.6, -0.0105], ...[0.52, 0.44, 0.36, 0.28].flatMap((r) => [[r + 0.012, -0.0105], [r + 0.006, -0.0145], [r, -0.0105]]), [0.2, -0.0105], [0.195, -0.015], [0.19, -0.015]], 'rubber', { on, round: 72 });
  k.hub({ r: 0.19, deep: 0.02, made: 'rubber' });
  // the lamp that shines on the dots
  k.turned([[0.044, 0], [0.044, 0.003], [0.036, 0.006], [0.036, 0.03], [0.031, 0.035], [0, 0.037]], steel, { at: [-0.67, deck, 0.53], round: 32, shadow: true }); k.add(new THREE.BoxGeometry(0.03, 0.013, 0.01), 'light', { at: [-0.645, deck + 0.019, 0.505], turn: [0, 2.35, 0], smooth: true, fine: true });

  // the arm, from where it turns: it points to the front when it rests
  const [px, pz] = [0.735, -0.55], up = 0.392, [tx, tz] = [-0.03, 0.8], arm = new THREE.Group(), put = { on: arm, shadow: true }; arm.position.set(px, 0, pz); k.group.add(arm); k.parts.push(arm); k.moving.add(arm);
  k.turned([[0.078, 0], [0.078, 0.008], [0.074, 0.012], [0.052, 0.014], [0.047, 0.018], [0.047, 0.09], [0.043, 0.094], [0, 0.094]], steel, { at: [px, deck, pz], shadow: true, round: 48 });
  k.pipe([[0, up, -0.1], [0, up, 0.3], [0.045, up, 0.46], [0.012, up - 0.004, 0.67], [-0.02, up - 0.012, 0.75]], 0.0135, steel, { ...put, bent: 0.09 });
  k.add(lathe([[0.026, 0], [0.026, 0.012], [0.022, 0.016], [0, 0.016]], 32), steel, { on: arm, at: [0, 0.394, 0] });
  const lie = [0.09, -0.38, 0], tilt = new THREE.Euler(...lie), of = (...v) => { const p = new THREE.Vector3(...v).applyEuler(tilt); return [tx + p.x, up - 0.022 + p.y, tz + p.z]; };
  const head = loft([[0.003, -0.012], [0, -0.009], [0, 0.008], [0.004, 0.012]].map(([d, y]) => ({ pts: inset([[0.034, -0.07], [0.034, 0.075], [0.026, 0.085], [-0.026, 0.085], [-0.034, 0.075], [-0.034, -0.07], [-0.02, -0.085], [0.02, -0.085]], d), y })), { capStart: true, capEnd: true }).toNonIndexed(); head.computeVertexNormals();
  k.add(together([block(0.1, 0.05, 0.07, 0.012), [0, 0.37, 0]], [head, of(0, 0, 0), lie], [lathe([[0, 0], [0.046, 0], [0.05, 0.004], [0.05, 0.03], [0.046, 0.032], [0.046, 0.037], [0.05, 0.039], [0.05, 0.078], [0.046, 0.082], [0, 0.082]]), [0, up, -0.075], [-Math.PI / 2, 0, 0]]), 'dark', put);
  k.pipe([of(0.03, 0, 0.03), of(0.065, 0.004, 0.035), of(0.078, 0.02, 0.06)], 0.0045, steel, { on: arm, shadow: false, bent: 0.02, smooth: true, fine: true });
  k.add(new THREE.BoxGeometry(0.03, 0.006, 0.02), 'light', { on: arm, at: of(0, -0.013, 0.05), turn: lie, smooth: true, fine: true });
  // where it rests
  k.turned([[0.012, 0], [0.012, 0.115], [0, 0.115]], steel, { at: [0.775, deck, -0.13], round: 20, shadow: true }); k.box(0.075, 0.012, 0.022, 'dark', { at: [0.775, deck + 0.12, -0.13], r: 0.004 });

  // It comes in once a disc turns, goes on to the middle with the song, and is back before the lid of any other would be open. How long a song is it can't know, so it takes five minutes for the way.
  const far = Math.hypot(px, pz), long = Math.hypot(tx, tz), line = Math.atan2(px, -pz) - Math.atan2(-tx, tz), over = (r) => line - Math.acos((far * far + long * long - r * r) / (2 * far * long)), { display } = k.player;
  let much = 0, time = 0, text = '', second = -1, was = 0, high = 0;
  k.tick = (dt, { lid, light, bands }) => {
    if (display.text !== text) { text = display.text; time = 0; } else if (light > 0.5) time += dt;
    if (display.second !== second) { second = display.second; if (second >= 0) time = second; }
    const way = lid || light < 0.1 ? -1 : light > 0.5 ? 1 : 0, calm = !bands.length;
    much = Math.min(Math.max(0, 1 - lid * 3), Math.max(0, Math.min(1, much + way * (calm ? 1 : dt / 0.98))));
    const turn = (0.5 - Math.cos(much * Math.PI) / 2) * over(0.53 - 0.23 * Math.min(1, time / 300)), lift = calm ? 0 : Math.min(1, 9 * much * (1 - much)) * 0.05;
    if (Math.abs(turn - was) < 8e-4 && Math.abs(lift - high) < 8e-4) return false;
    arm.rotation.set(-lift, -(was = turn), 0, 'YXZ'); high = lift; k.player.shades = true;
    return true;
  };

  k.display({ at: [-0.5, 0.151, z + 0.002], width: 0.54, glass: true });
  ['prev', 'play', 'next', 'eject', 'shuffle', 'repeat'].forEach((n, i) => k.key(n, { at: [0.13 + i * 0.118 + (i > 0) * 0.012 + (i > 1) * 0.012, 0.151, z], size: i === 1 ? 1.35 : 1.05, made: k.paint(0xd9d8d4), sign: { colour: 0x232427 } }));
  k.dress = () => brushed(k, k.made('deck'));
}
