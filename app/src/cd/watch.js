// Tells whether any of these numbers has changed since it was last asked. What is on screen is made of
// such numbers, and a picture that would come out the same needn't be drawn.
export function watch() {
  let was = [];
  return (...now) => { const same = now.length === was.length && now.every((v, i) => v === was[i]); was = now; return !same; };
}

// Move part of the way to `to`: `share` of it in a sixtieth of a second, however fast the screen is. It arrives once it is `near`.
export function ease(from, to, share, dt, near) { const v = to + (from - to) * (1 - share) ** (dt * 60); return Math.abs(v - to) < near ? to : v; }
