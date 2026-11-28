// The voxel valley: a height-mapped block grid the player digs and builds in. Generation is seeded
// and layered: rolling grass, a raised rim, a flat obelisk plaza, then dawn-crystal and prism-ore
// set into the surface where they can be reached. Every edit bumps `rev` so the renderer can cache.
import {
  AIR, CRYSTAL, DIRT, GRASS, OBELISK, PLINTH, PRISM_ORE, RELICS, SHADOW_ROCK, STONE, WORLD,
} from './config.js';
import { makeNoise2D } from './random.js';

const SIZE = WORLD.size;
const HEIGHT = WORLD.height;

export function createWorld(random) {
  const grid = new Uint8Array(SIZE * SIZE * HEIGHT);
  const surface = new Uint8Array(SIZE * SIZE);
  const blocked = new Set();
  let rev = 0;

  for (const relic of RELICS) blocked.add(relic.x + relic.z * SIZE);
  for (let dz = -1; dz <= 2; dz += 1) {
    for (let dx = -1; dx <= 2; dx += 1) blocked.add(OBELISK.x + dx + (OBELISK.z + dz) * SIZE);
  }

  const inside = (x, z) => x >= 0 && z >= 0 && x < SIZE && z < SIZE;

  function index(x, y, z) {
    return x + z * SIZE + y * SIZE * SIZE;
  }

  function get(x, y, z) {
    if (x < 0 || z < 0 || x >= SIZE || z >= SIZE) return AIR;
    if (y < 0) return SHADOW_ROCK;
    if (y >= HEIGHT) return AIR;
    return grid[index(x, y, z)];
  }

  function set(x, y, z, id) {
    if (x < 0 || z < 0 || x >= SIZE || z >= SIZE || y < 0 || y >= HEIGHT) return false;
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

  /** The top solid block id, or AIR. */
  function topBlock(x, z) {
    const y = topY(x, z) - 1;
    return y >= 0 ? get(x, y, z) : AIR;
  }

  /** Whether a column can be walked on. */
  function blockedAt(x, z) {
    return blocked.has(x + z * SIZE);
  }

  /** Remove a column's top block. Returns the removed id, or AIR when there is nothing to dig. */
  function digTop(x, z) {
    if (!inside(x, z)) return AIR;
    const y = topY(x, z) - 1;
    if (y < 0) return AIR;
    const id = get(x, y, z);
    if (id === AIR) return AIR;
    set(x, y, z, AIR);
    return id;
  }

  /** Place a block on top of a column. */
  function buildOn(x, z, id) {
    if (!inside(x, z)) return false;
    const y = topY(x, z);
    if (y >= HEIGHT - 2) return false;
    set(x, y, z, id);
    return true;
  }

  function generate() {
    grid.fill(AIR);
    const hills = makeNoise2D(random, 128);
    const detail = makeNoise2D(random, 128);

    for (let z = 0; z < SIZE; z += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const n1 = hills(x * 0.105, z * 0.105);
        const n2 = detail(x * 0.29 + 31, z * 0.29 + 57);
        let h = 3.4 + (n1 - 0.5) * 3.3 + (n2 - 0.5) * 1.1;
        const edge = Math.max(Math.abs(x - 20), Math.abs(z - 20));
        if (edge > 15) h += (edge - 15) * 0.55;
        const plaza = Math.hypot(x - OBELISK.x, z - OBELISK.z);
        if (plaza < 6) h += (3.2 - h) * (1 - plaza / 6) * 0.95;
        const height = Math.max(1, Math.min(7, Math.round(h)));

        for (let y = 0; y < height; y += 1) {
          let id = STONE;
          if (y === height - 1) id = GRASS;
          else if (y >= height - 3) id = DIRT;
          else if (y < 2) id = SHADOW_ROCK;
          grid[index(x, y, z)] = id;
        }
        surface[x + z * SIZE] = height;
      }
    }

    // The obelisk plaza: a ring of pale stone around the Sky Obelisk.
    for (let z = OBELISK.z - 5; z <= OBELISK.z + 5; z += 1) {
      for (let x = OBELISK.x - 5; x <= OBELISK.x + 5; x += 1) {
        if (!inside(x, z) || blockedAt(x, z)) continue;
        const d = Math.hypot(x - OBELISK.x + 0.5, z - OBELISK.z + 0.5);
        if (d < 4.4 && (d > 3.1 || (x + z) % 3 === 0)) {
          const y = topY(x, z) - 1;
          if (y >= 0 && get(x, y, z) === GRASS) set(x, y, z, PLINTH);
        }
      }
    }

    // Low basins under the six relics: their towers rise from the valley floor, so the tide's height
    // is what decides when each one drowns.
    for (const relic of RELICS) {
      for (let dz = -2; dz <= 2; dz += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const x = relic.x + dx;
          const z = relic.z + dz;
          if (!inside(x, z) || blockedAt(x, z)) continue;
          if (Math.hypot(dx, dz) > 2.2) continue;
          for (let y = 0; y < HEIGHT; y += 1) {
            let id = AIR;
            if (y < 2) id = y === 1 ? GRASS : STONE;
            grid[index(x, y, z)] = id;
          }
          surface[x + z * SIZE] = 2;
        }
      }
    }

    // Ore: dawn crystal and prism ore seeded into the surface, away from the plaza and the towers.
    const sites = [];
    let tries = 0;
    while (sites.length < 46 && tries < 900) {
      tries += 1;
      const x = 3 + Math.floor(random() * (SIZE - 6));
      const z = 3 + Math.floor(random() * (SIZE - 6));
      if (blockedAt(x, z)) continue;
      if (Math.hypot(x - OBELISK.x, z - OBELISK.z) < 5.5) continue;
      let near = false;
      for (const s of sites) if (Math.hypot(s.x - x, s.z - z) < 4.5) near = true;
      if (near) continue;
      if (!inside(x, z) || topY(x, z) < 3) continue;
      sites.push({ x, z, ore: sites.length % 3 === 2 ? PRISM_ORE : CRYSTAL });
    }
    for (const s of sites) {
      const y = topY(s.x, s.z) - 1;
      set(s.x, s.z, y, s.ore);
      if (random() < 0.5 && y - 1 > 2) set(s.x, s.z, y - 1, s.ore === CRYSTAL ? STONE : PRISM_ORE);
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
    digTop,
    buildOn,
    generate,
    get rev() {
      return rev;
    },
  };
}

/** The hotbar resources a dug block yields, beyond the dig's own score. */
export function digYield(id) {
  if (id === CRYSTAL) return { crystal: 1, shard: 1 };
  if (id === PRISM_ORE) return { prism: 1, shard: 1 };
  if (id === STONE || id === PLINTH || id === SHADOW_ROCK) return { stone: 2 };
  return { stone: 1 };
}

/** The beam-readable name of a block, for the toast line. */
export function blockLabel(id) {
  if (id === CRYSTAL) return 'Dawn Crystal';
  if (id === PRISM_ORE) return 'Prism Ore';
  if (id === GRASS) return 'Sun Grass';
  if (id === DIRT) return 'Warm Dirt';
  return 'Valley Stone';
}

/** Air is 0; anything else is solid. */
export const isSolid = (id) => id !== AIR;
