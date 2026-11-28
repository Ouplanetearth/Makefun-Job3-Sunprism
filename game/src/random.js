// Seeded randomness. `createRandom(seed)` is a small, fast PRNG so a seed always draws the same
// valley; `makeNoise2D` lays smooth value noise over it for the terrain's hills.

/** A deterministic 32-bit PRNG (mulberry32): returns a function giving floats in [0, 1). */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random integer in [0, n). */
export function randInt(random, n) {
  return Math.floor(random() * n);
}

/** A random element of a list. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

/** Smoothstep, for noise that has no visible lattice edges. */
const smooth = (t) => t * t * (3 - 2 * t);

/**
 * Smooth value noise in [0, 1) over an unbounded plane, built from a seeded lattice. `scale` is the
 * number of lattice cells across one unit of input; a larger scale gives finer hills.
 */
export function makeNoise2D(random, lattice = 96) {
  const values = new Float32Array(lattice * lattice);
  for (let i = 0; i < values.length; i += 1) values[i] = random();
  const at = (x, y) => values[((x % lattice) + lattice) % lattice + (((y % lattice) + lattice) % lattice) * lattice];
  return function noise(x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = smooth(x - x0);
    const ty = smooth(y - y0);
    const top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
    const bottom = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
    return top * (1 - ty) + bottom * ty;
  };
}

/** A cheap stable hash of three integers, for per-voxel shade variation. */
export function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
