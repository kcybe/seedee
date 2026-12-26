// The clock of a room, in seconds. What moves by itself in a piece goes by it: `sh.uniforms.uTime = clock` in the material, and `material.userData.lives = true`, or nothing is drawn anew
// for it. A lamp that burns unsteadily says how much, as `lamp: { flickers: 0.1 }`. It goes a few times a second and stands still for who wants no movement, so everything has to look right at 0.
export const clock = { value: 0 };
