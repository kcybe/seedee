// Scans of real-looking surfaces, as how much lighter or darker they are than their own middle: the look brings the
// colour. One is fetched when the first thing made of it is, and let go with the last. Until it is there, or if it
// can't be had, the surface is plain.
import * as THREE from 'three';

const plain = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); plain.needsUpdate = true;
const kept = new Map();

// Gives a uniform. `ready` is called once the scan is on it, or can't be.
export function surface(name, ready) {
  let s = kept.get(name);
  if (!s) {
    kept.set(name, s = { value: plain, name, users: 0 });
    s.there = new THREE.TextureLoader().loadAsync(`/looks/surfaces/${name}.webp`).then((t) => {
      if (!s.users) return t.dispose();
      // veneer is laid mirrored along the grain, as joiners do; the rest of the seams are gone from the pictures
      Object.assign(t, { wrapS: name === 'walnut' ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
      s.value = t;
    }).catch(() => kept.delete(name)); // try again next time
  }
  s.users++; if (s.value === plain) s.there.then(ready);
  return s;
}
export function letGo(s) { if (--s.users) return; if (s.value !== plain) s.value.dispose(); s.value = plain; if (kept.get(s.name) === s) kept.delete(s.name); }
// In a shader: how light the scan is at `at`, around 1.
export const SCANNED = 'float scanned(sampler2D scan, vec2 at) { return pow(texture2D(scan, at).r * 2.0, 2.2); }';
