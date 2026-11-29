// The voxel valley: a height-mapped block grid with four mini-biomes. Generation is seeded and
// layered: sandstone mesas in the north-east, mossy terraces in the north-west, crystal pools and
// waterfalls in the south-east, obsidian ruins in the south-west, a Sun Marble plaza at the heart
// and the two ruin gates that the sunline passes under. Every edit bumps `rev` so the renderer can
// rebuild its caches.
import {
  AIR, CRYSTAL, DIRT, GRASS, MOSS_ROCK, OBSIDIAN, PLINTH, POOL, PRISM_ORE,
  SANDSTONE, SHADOW_ROCK, SHRINES, STONE, SUNSPIRE, WORLD,
} from './config.js';
import { makeNoise2D } from './random.js';

const SIZE = WORLD.size;
const HEIGHT = WORLD.height;
const CENTER = 20;

/** The four quadrants, which are also the valley's four biomes. */
export function biomeAt(x, z) {
  if (x < CENTER && z < CENTER) return 'moss';
  if (x >= CENTER && z < CENTER) return 'sand';
  if (x >= CENTER && z >= CENTER) return 'pool';
  return 'ruin';
}

export function createWorld(random) {
  const grid = new Uint8Array(SIZE * SIZE * HEIGHT);
  const surface = new Uint8Array(SIZE * SIZE);
  const blocked = new Set();
  let rev = 0;

  const inside = (x, z) => x >= 0 && z >= 0 && x < SIZE && z < SIZE;
  const index = (x, y, z) => x + z * SIZE + y * SIZE * SIZE;

  for (const shrine of SHRINES) blocked.add(shrine.x + shrine.z * SIZE);
  for (let dz = -1; dz <= 1; dz += 1) {
    for (let dx = -1; dx <= 1; dx += 1) blocked.add(SUNSPIRE.x + dx + (SUNSPIRE.z + dz) * SIZE);
  }

  function get(x, y, z) {
    if (x < 0 || z < 0 || x >= SIZE || z >= SIZE) return AIR;
    if (y < 0) return SHADOW_ROCK;
    if (y >= HEIGHT) return AIR;
    return grid[index(x, y, z)];
  }

  function set(x, y, z, id) {
    if (!inside(x, z) || y < 0 || y >= HEIGHT) return false;
    grid[index(x, y, z)] = id;
    let top = 0;
    for (let yy = HEIGHT - 1; yy >= 0; yy -= 1) {
      if (grid[index(x, yy, z)] !== AIR) {
        top = yy + 1;
        break;
      }
    }
    surface[x + z * SIZE] = top;
    rev += 1;
    return true;
  }

  /** The height of a column's top surface: the first air block above the ground. */
  function topY(x, z) {
    if (!inside(x, z)) return 0;
    return surface[x + z * SIZE];
  }

  function topBlock(x, z) {
    const y = topY(x, z) - 1;
    return y >= 0 ? get(x, y, z) : AIR;
  }

  /** Whether a column is closed to walking (towers, gate pillars, ruin walls). */
  const blockedAt = (x, z) => blocked.has(x + z * SIZE);

  /** Whether a beam at the sunline is stopped by terrain here (only built or ruin blocks reach it). */
  const beamBlocked = (x, z) => get(x, Math.floor(10.55), z) !== AIR;

  function digTop(x, z) {
    if (!inside(x, z)) return AIR;
    const y = topY(x, z) - 1;
    if (y < 0) return AIR;
    const id = get(x, y, z);
    if (id === AIR) return AIR;
    set(x, y, z, AIR);
    return id;
  }

  function buildOn(x, z, id) {
    if (!inside(x, z)) return false;
    const y = topY(x, z);
    if (y >= HEIGHT - 2) return false;
    set(x, y, z, id);
    return true;
  }

  /** Fill a whole column from `from` (inclusive) to `to` (exclusive) with one block. */
  function fillColumn(x, z, from, to, id) {
    if (!inside(x, z)) return;
    for (let y = Math.max(0, from); y < Math.min(HEIGHT, to); y += 1) grid[index(x, y, z)] = id;
    for (let y = HEIGHT - 1; y >= 0; y -= 1) {
      if (grid[index(x, y, z)] !== AIR) {
        surface[x + z * SIZE] = y + 1;
        break;
      }
    }
    rev += 1;
  }

  function plaza(x, z, h) {
    for (let dz = -6; dz <= 6; dz += 1) {
      for (let dx = -6; dx <= 6; dx += 1) {
        const px = SUNSPIRE.x + dx;
        const pz = SUNSPIRE.z + dz;
        if (!inside(px, pz)) continue;
        const d = Math.hypot(dx, dz);
        if (d > 6) continue;
        const top = Math.round(4 + (h - 4) * Math.min(1, Math.max(0, (d - 4) / 2)));
        fillColumn(px, pz, 0, 5, STONE);
        fillColumn(px, pz, 0, 1, SHADOW_ROCK);
        fillColumn(px, pz, 1, 4, STONE);
        fillColumn(px, pz, 4, top, STONE);
        grid[index(px, top - 1, pz)] = PLINTH;
        surface[px + pz * SIZE] = top;
      }
    }
  }

  function shrinePlateau(shrine) {
    for (let dz = -3; dz <= 3; dz += 1) {
      for (let dx = -3; dx <= 3; dx += 1) {
        const x = shrine.x + dx;
        const z = shrine.z + dz;
        if (!inside(x, z)) continue;
        if (Math.hypot(dx, dz) > 3.2) continue;
        const top = shrine.base;
        fillColumn(x, z, 0, top - 2, STONE);
        fillColumn(x, z, 0, 1, SHADOW_ROCK);
        fillColumn(x, z, top - 2, top - 1, DIRT);
        grid[index(x, top - 1, z)] = Math.hypot(dx, dz) < 1.4 ? PLINTH : shrine.key === 'pool' ? CRYSTAL : PLINTH;
        surface[x + z * SIZE] = top;
      }
    }
  }

  /** A ruined gateway: two pillars either side of a beam line, a lintel overhead. */
  function gate(x, zc, height = 11) {
    for (const dz of [-1, 1]) {
      const z = zc + dz;
      const floor = topY(x, z);
      for (let y = floor; y <= height; y += 1) set(x, y, z, OBSIDIAN);
      blocked.add(x + z * SIZE);
    }
    for (let dz = -1; dz <= 1; dz += 1) {
      set(x, height, zc + dz, OBSIDIAN);
      set(x, height + 1, zc + dz, OBSIDIAN);
    }
    set(x, height + 2, zc, PLINTH);
  }

  function ruinPillar(x, z, height) {
    const floor = topY(x, z);
    for (let y = floor; y < height; y += 1) set(x, y, z, OBSIDIAN);
    set(x, height, z, PLINTH);
    blocked.add(x + z * SIZE);
  }

  function generate() {
    grid.fill(AIR);
    const hills = makeNoise2D(random, 128);
    const detail = makeNoise2D(random, 128);
    const poolNoise = makeNoise2D(random, 128);

    for (let z = 0; z < SIZE; z += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const biome = biomeAt(x, z);
        const e = Math.max(Math.abs(x - 19.5), Math.abs(z - 19.5));
        let h;
        let top;
        if (biome === 'sand') {
          const n = hills(x * 0.14 + 4, z * 0.14);
          h = Math.max(4, Math.min(7, 5 + Math.round((n - 0.5) * 3.2)));
          top = SANDSTONE;
        } else if (biome === 'moss') {
          const n = hills(x * 0.12, z * 0.12 + 9);
          h = Math.max(3, Math.min(6, 3 + Math.round((n - 0.42) * 5)));
          top = GRASS;
        } else if (biome === 'pool') {
          const n = poolNoise(x * 0.22 + 3, z * 0.22 + 7);
          h = n < 0.48 ? 1 : 2;
          top = n < 0.48 ? POOL : detail(x * 0.4, z * 0.4) > 0.55 ? CRYSTAL : GRASS;
        } else {
          h = 2 + (detail(x * 0.32 + 5, z * 0.32) > 0.62 ? 1 : 0);
          top = OBSIDIAN;
        }
        if (e > 16) h = Math.min(8, h + Math.round((e - 16) * 0.9));
        const sub = biome === 'moss' ? DIRT : biome === 'sand' ? SANDSTONE : biome === 'pool' ? MOSS_ROCK : OBSIDIAN;
        for (let y = 0; y < h; y += 1) {
          let id = STONE;
          if (y === h - 1) id = top;
          else if (y >= h - 3) id = sub;
          else if (y < 1) id = SHADOW_ROCK;
          grid[index(x, y, z)] = id;
        }
        surface[x + z * SIZE] = h;
      }
    }

    // The heart: a Sun Marble plaza and the three shrine plateaus.
    plaza(SUNSPIRE.x, SUNSPIRE.z, 4);
    for (const shrine of SHRINES) shrinePlateau(shrine);

    // The ruin gates the sunline runs beneath, and the broken obsidian memory around them.
    gate(14, 20, 11);
    gate(26, 10, 11);
    for (const [x, z, h] of [[7, 24, 7], [10, 27, 6], [16, 25, 8], [6, 33, 5], [13, 37, 6], [18, 35, 7], [3, 29, 6]]) {
      ruinPillar(x, z, h);
    }
    for (let x = 4; x <= 9; x += 1) set(x, topY(x, 36), 36, OBSIDIAN);
    for (let z = 22; z <= 26; z += 1) set(17, topY(17, z), z, OBSIDIAN);

    // Crystal falls: a high crystal shelf above the pools, with a long drop for the waterfalls.
    for (const [cx, cz, r, h] of [[27, 35, 3, 5], [34, 24, 2, 5], [23, 28, 2, 4]]) {
      for (let dz = -r; dz <= r; dz += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          const x = cx + dx;
          const z = cz + dz;
          if (!inside(x, z) || Math.hypot(dx, dz) > r + 0.3) continue;
          if (SHRINES.some((s) => Math.hypot(s.x - x, s.z - z) < 4)) continue;
          fillColumn(x, z, 0, h - 1, STONE);
          fillColumn(x, z, 0, 1, SHADOW_ROCK);
          fillColumn(x, z, h - 2, h - 1, MOSS_ROCK);
          set(x, h - 1, z, (dx + dz) % 3 === 0 ? CRYSTAL : PLINTH);
        }
      }
    }

    // Ore: dawn crystal and prism ore seeded into the surface, richer in its own biome.
    const sites = [];
    let tries = 0;
    while (sites.length < 52 && tries < 1200) {
      tries += 1;
      const x = 3 + Math.floor(random() * (SIZE - 6));
      const z = 3 + Math.floor(random() * (SIZE - 6));
      if (blockedAt(x, z)) continue;
      if (Math.hypot(x - SUNSPIRE.x, z - SUNSPIRE.z) < 7) continue;
      if (SHRINES.some((s) => Math.hypot(s.x - x, s.z - z) < 4)) continue;
      if (topY(x, z) < 2) continue;
      if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < 3.2)) continue;
      const biome = biomeAt(x, z);
      const ore = biome === 'pool' ? (random() < 0.72 ? CRYSTAL : PRISM_ORE) : biome === 'sand' ? (random() < 0.62 ? PRISM_ORE : CRYSTAL) : (random() < 0.5 ? CRYSTAL : PRISM_ORE);
      sites.push({ x, z, ore });
    }
    for (const s of sites) {
      const y = topY(s.x, s.z) - 1;
      if (y < 1) continue;
      set(s.x, s.z, y, s.ore);
      if (random() < 0.45 && y - 1 > 1) set(s.x, s.z, y - 1, s.ore === CRYSTAL ? STONE : PRISM_ORE);
    }

    rev += 1;
  }

  return {
    size: SIZE,
    height: HEIGHT,
    grid,
    get,
    set,
    topY,
    topBlock,
    blockedAt,
    beamBlocked,
    digTop,
    buildOn,
    generate,
    get rev() {
      return rev;
    },
  };
}

/** The hotbar resources a dug block yields. */
export function digYield(id) {
  if (id === CRYSTAL) return { crystal: 2, shard: 1 };
  if (id === PRISM_ORE) return { prism: 2, shard: 1 };
  if (id === STONE || id === PLINTH || id === SHADOW_ROCK || id === SANDSTONE || id === MOSS_ROCK || id === OBSIDIAN) return { stone: 2 };
  if (id === POOL) return { crystal: 1 };
  return { stone: 1 };
}

/** The readable name of a block, for the toast line. */
export function blockLabel(id) {
  if (id === CRYSTAL) return 'Dawn Crystal';
  if (id === PRISM_ORE) return 'Prism Ore';
  if (id === GRASS) return 'Sun Moss';
  if (id === DIRT) return 'Warm Loam';
  if (id === SANDSTONE) return 'Amber Sandstone';
  if (id === OBSIDIAN) return 'Ancient Obsidian';
  if (id === POOL) return 'Crystal Pool';
  if (id === PLINTH) return 'Sun Marble';
  return 'Valley Stone';
}

export const isSolid = (id) => id !== AIR;
