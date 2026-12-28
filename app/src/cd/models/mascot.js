// Seedee itself, as in the logo: a soft box with two sleepy eyes on top of its front, and a disc for a tongue. It is bored until somebody brings it a record.
import * as THREE from 'three';
import { ease } from '../watch.js';
import { oblong, round } from './kit.js';

const PINK = 0xff4aa2, skin = { roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.12, emissiveIntensity: 0.16 }; // it is as pink in the dark
const BALL = 0.105, WIDE = 1.1; // how big its eyes are, and how far the hood around each lets one see them
const arc = (r, from, to, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [Math.max(0, r * Math.sin(a)), r * Math.cos(a)]; });
// A spot on a ball, `x` by `y` wide, that lies in it like a lens.
const spot = (r, x, y) => { const g = new THREE.SphereGeometry(1, 32, 7, 0, Math.PI * 2, 0, y / r), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.set(p.getX(i) * (x / y), p.getZ(i), p.getY(i)); v.setLength(r); p.setXYZ(i, v.x, -v.y, v.z); } g.computeVertexNormals(); return g; };

export default function mascot(k) {
  const x = 0.86, z = 0.785, top = 0.34, R = 0.668, { ink } = k.player;
  k.body(oblong(x, z, 0.36), { top, under: 0.085, edge: 0.085, step: round(R) }); k.well(); k.hub();
  k.hinge({ at: [0, top - 0.008, -R + 0.012] }); k.pane(round(R - 0.006), { at: [0, 0, R - 0.012] });

  // ---------- its eyes ----------
  const white = k.keep(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04, emissive: 0xffffff, emissiveIntensity: 0.12 })), eyes = [-1, 1].map((side) => {
    const group = (on, ...at) => { const g = new THREE.Group(); g.position.set(...at); on.add(g); if (on === k.group) k.parts.push(g); return g; }, turn = [Math.PI / 2, 0, 0];
    const eye = group(k.group, side * 0.39, top - 0.01, 0.748); eye.rotation.set(-0.16, side * 0.08, 0);
    k.turned([...arc(BALL + 0.027, Math.PI, WIDE + 0.07, 18), ...arc(BALL + 0.022, WIDE + 0.01, WIDE - 0.015, 2), ...arc(BALL + 0.0085, WIDE, WIDE + 0.4, 4)], 'body', { on: eye, turn, round: 48, shadow: true });
    k.turned(arc(BALL, 1.45, 0, 14), white, { on: eye, turn, round: 40 });
    const look = group(eye, 0, 0, 0), brow = group(eye, 0, 0, 0); brow.rotation.z = side * -0.17; k.moving.add(look);
    k.add(spot(BALL + 0.0012, 0.042, 0.048), 'black', { on: look }); k.add(spot(BALL + 0.0024, 0.0125, 0.0125), white, { on: look, turn: [-0.19, 0.16, 0], fine: true });
    const lid = k.turned([[BALL + 0.001, 0], ...arc(BALL + 0.006, Math.PI / 2, 0, 12)], 'body', { on: brow, round: 40, moves: true });
    return { look, lid };
  });

  k.dress = ({ finish }) => { if (finish === 'jelly') for (const { lid } of eyes) { lid.material = k.made('keys'); for (const o of lid.children) o.visible = false; } }; // clear ones would hide nothing

  // ---------- its mouth ----------
  const line = 0.14, front = z + 0.0005, bow = (x) => line + 0.34 * x * x;
  k.display({ at: [0, 0.213, z + 0.002], width: 0.5, glass: true });
  k.add((few) => { const g = new THREE.CapsuleGeometry(0.0065, 0.485, few ? 1 : 4, few ? 6 : 12, 16).rotateZ(Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + bow(p.getX(i))); g.computeVertexNormals(); return g; }, ink, { at: [0, 0, front] });
  // The tongue comes out of it, bends over and hangs down: so much of it as `out` says.
  const r = 0.092, thick = 0.014, rings = [[0, 1], [0.25, 1], [0.5, 1], [0.75, 1], [0.93, 1], [0.985, 0.75], [1, 0.3], [1, 0]], many = 56, flat = [], uv = [], index = [];
  rings.forEach(([d, up], i) => { for (let n = 0; n < many; n++) { const a = (n / many) * Math.PI * 2, u = Math.cos(a) * d, v = Math.sin(a) * d; flat.push(u * r, v * r, up * thick); uv.push(u / 2 + 0.5, v / 2 + 0.5); if (i) { const p = (i - 1) * many + n, q = (i - 1) * many + ((n + 1) % many); index.push(p, p + many, q, q, p + many, q + many); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  const c = document.createElement('canvas'), d = c.getContext('2d'), pie = (a, b, colour) => { d.fillStyle = colour; d.beginPath(); d.moveTo(128, 128); d.arc(128, 128, 140, a, b); d.fill(); }, dot = (r, colour) => { d.fillStyle = colour; d.beginPath(); d.arc(128, 128, r, 0, 7); d.fill(); };
  c.width = c.height = 256; d.fillStyle = '#ff4aa2'; d.fillRect(0, 0, 256, 256); pie(2.6, 3.0, '#fff'); pie(-0.54, -0.14, '#fff'); dot(43, '#0a0a0a'); dot(22, '#fff');
  const map = k.keep(new THREE.CanvasTexture(c)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const tongue = k.add(g, k.keep(new THREE.MeshPhysicalMaterial({ ...skin, map, emissive: 0xffffff, emissiveMap: map })), { moves: true }), bend = 0.016, quarter = bend * Math.PI / 2;
  const stick = (out) => {
    const p = g.attributes.position; tongue.visible = out > 0.002;
    for (let i = 0; i < p.count; i++) { const x = flat[i * 3], n = flat[i * 3 + 2] - bend * 0.5, l = r - flat[i * 3 + 1] - 2 * r + out, a = Math.min(1, Math.max(0, l / quarter)) * Math.PI / 2, b = bend + n; p.setXYZ(i, x, line - 0.004 - bend + Math.cos(a) * b - Math.max(0, l - quarter), front - bend * 0.4 + Math.sin(a) * b + Math.min(0, l)); }
    p.needsUpdate = true; g.computeVertexNormals();
  };

  // ---------- its keys: cheeks, with the others beside them ----------
  const pink = k.keep(new THREE.MeshPhysicalMaterial({ ...skin, color: PINK, emissive: PINK })), black = { colour: 0x0a0a0a };
  for (const [name, x, size] of [['prev', -0.505], ['play', -0.41, 1.25], ['next', -0.315], ['shuffle', 0.315], ['eject', 0.41, 1.25], ['repeat', 0.505]]) k.key(name, { at: [x, 0.138, z], size: size ?? 0.8, ...(size && { made: pink, sign: black }) });

  // ---------- what it makes of it ----------
  const now = { lid: 0.3, x: 0.2, y: -0.1, out: 0.13 }, was = {}; let blink = 0, next = 3, t = 0, full = 0, glance = 0; // each of them goes to where it has to, and `was` is what is to be seen
  const show = () => { for (const [i, { look, lid }] of eyes.entries()) { look.rotation.set(-now.y, now.x, 0); lid.rotation.x = -((now.lid * (1 - Math.sin(blink * Math.PI)) * 2 - 1) * WIDE); } if (now.out !== was.out) stick(now.out); };
  k.tick = (dt, { lid, speed, light, level, bands }) => {
    white.emissiveIntensity = 0.12 + light * 0.14;
    const still = !bands.length, busy = lid > 0.02; if (!busy && full === 1 && !still) blink = 1; // it swallows,
    t += dt; full = busy ? 1 : Math.max(0, full - dt); const plays = !busy && (light > 0.5 || speed > 0.5 || full > 0); // and has its mouth shut until the music is there
    const to = busy ? { lid: 1, x: 0, y: 0.42, out: 0 } : plays ? { lid: 0.74, x: 0.1, y: 0, out: 0 } : light > 0.1 ? { lid: 0.36, x: 0.16, y: -0.5, out: 0.03 } : { lid: 0.55, x: 0.3, y: -0.08, out: 0.145 };
    if (!still) {
      if ((next -= dt) < 0) { next = 2.5 + Math.random() * 5; blink ||= 1; glance = plays ? 0 : (Math.random() - 0.7) * 0.5; }
      if (plays) { to.x = Math.sin(t * 0.7) * 0.3; to.y = -0.02 - level * 0.12; to.lid = 0.62 + level * 0.2; } else if (!busy) to.x += glance;
    } else blink = 0;
    blink = Math.max(0, blink - dt * 4.5);
    for (const key in to) now[key] = still ? to[key] : ease(now[key], to[key], key === 'lid' ? 0.16 : 0.12, dt, 0.0006);
    const moved = blink !== was.blink || Object.keys(to).some((key) => Math.abs(now[key] - was[key]) > 0.0005 || was[key] === undefined);
    if (moved) { show(); Object.assign(was, now, { blink }); }
    return moved || full > 0;
  };
  stick(now.out);
}
