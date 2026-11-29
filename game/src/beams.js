// The optician's tracer. Three white sunbeams enter along the sunline from the sun's side of the
// valley and step cell by cell. A mirror turns any beam 90°; a prism splitter breaks white light
// into Ruby, Emerald and Sapphire rays (colored light passes straight through); a Color Converger
// drinks the three colours and, once charged, fires a Golden Superbeam out along all four axes.
// Only gold wakes a shrine, so the puzzle is to reunite the spectrum. The result is the polyline
// list the renderer glows, the shrines the light reached, and the colours each converger caught.
import { BEAM_LAYER, BEAM_LINES, SHRINES, SUNSPIRE, WORLD } from './config.js';

/** The four axes: 0 north (-z), 1 east (+x), 2 south (+z), 3 west (-x). */
export const DIRS = [
  { dx: 0, dz: -1 },
  { dx: 1, dz: 0 },
  { dx: 0, dz: 1 },
  { dx: -1, dz: 0 },
];

/** How a mirror at rotation 0 / 1 maps an incoming axis to an outgoing one. */
const MIRROR_TURN = [
  [1, 0, 3, 2],
  [3, 2, 1, 0],
];

const MAX_STEPS = 140;
const MAX_RAYS = 96;
const MAX_BOUNCES = 26;

export const pieceKey = (x, z) => `${x},${z}`;
export const nextRot = (rot) => (rot + 1) & 1;

/** The three white entry rays for a sun direction: their first cell, origin and axis. */
function sources(light) {
  const rays = [];
  for (const line of BEAM_LINES) {
    let x;
    let z;
    if (light === 3) { x = WORLD.size - 1; z = line; }
    else if (light === 1) { x = 0; z = line; }
    else if (light === 0) { x = line; z = WORLD.size - 1; }
    else { x = line; z = 0; }
    rays.push({ x, z, dir: light, ox: x + 0.5, oz: z + 0.5, color: 'white', links: 0, bounces: 0 });
  }
  return rays;
}

/**
 * Trace the valley's light. `pieces` maps pieceKey(x, z) to { kind, rot, charged }. Returns
 * `{ segments, hitShrines, hitSunspire, charge, chain, beams }`; segments are sunline polylines in
 * cell units, `charge` maps a converger's key to the coloured rays it caught this trace.
 */
export function traceBeams(pieces, shrines, world, light) {
  const segments = [];
  const hitShrines = new Set();
  const charge = new Map();
  const queue = sources(light);
  const visited = new Set();
  const shrineAt = new Map(shrines.map((shrine, index) => [pieceKey(shrine.x, shrine.z), index]));
  let beams = 0;
  let chain = 0;
  let hitSunspire = false;

  const push = (ax, az, bx, bz, color, depth) => {
    if (Math.abs(bx - ax) < 0.001 && Math.abs(bz - az) < 0.001) return;
    segments.push({ ax, az, bx, bz, color, depth });
  };

  while (queue.length > 0 && beams < MAX_RAYS) {
    const ray = queue.shift();
    beams += 1;
    let { x, z, dir, color, ox, oz, links, bounces } = ray;
    let px = ox;
    let pz = oz;

    for (let step = 0; step < MAX_STEPS; step += 1) {
      if (x < 0 || z < 0 || x >= WORLD.size || z >= WORLD.size) {
        push(ox, oz, px, pz, color, links);
        break;
      }
      const state = `${x},${z},${dir},${color}`;
      if (visited.has(state) || bounces > MAX_BOUNCES) {
        push(ox, oz, px, pz, color, links);
        break;
      }
      visited.add(state);
      const cx = x + 0.5;
      const cz = z + 0.5;
      const here = pieceKey(x, z);

      // Shrines and the Grand Sunspire let ordinary light pass but drink the Golden Superbeam.
      const shrine = shrineAt.get(here);
      if (shrine !== undefined) {
        if (color === 'gold') {
          push(ox, oz, cx, cz, color, links);
          hitShrines.add(shrine);
          chain = Math.max(chain, links + 1);
          break;
        }
        px = cx;
        pz = cz;
        x += DIRS[dir].dx;
        z += DIRS[dir].dz;
        continue;
      }
      if (x === SUNSPIRE.x && z === SUNSPIRE.z) {
        if (color === 'gold') {
          push(ox, oz, cx, cz, color, links);
          hitSunspire = true;
          chain = Math.max(chain, links + 1);
          break;
        }
        px = cx;
        pz = cz;
        x += DIRS[dir].dx;
        z += DIRS[dir].dz;
        continue;
      }

      if (world.beamBlocked(x, z)) {
        push(ox, oz, px, pz, color, links);
        break;
      }

      const piece = pieces.get(here);
      if (piece !== undefined) {
        push(ox, oz, cx, cz, color, links);
        if (piece.kind === 'mirror') {
          dir = MIRROR_TURN[piece.rot & 1][dir];
          const d = DIRS[dir];
          ox = cx;
          oz = cz;
          px = cx;
          pz = cz;
          x += d.dx;
          z += d.dz;
          links += 1;
          bounces += 1;
          continue;
        }
        if (piece.kind === 'prism') {
          if (color === 'white') {
            // The spectrum fan: ruby to the left, emerald straight on, sapphire to the right.
            for (const [out, tint] of [[(dir + 3) % 4, 'r'], [dir, 'g'], [(dir + 1) % 4, 'b']]) {
              const d = DIRS[out];
              queue.push({ x: x + d.dx, z: z + d.dz, dir: out, color: tint, ox: cx, oz: cz, links: links + 1, bounces: bounces + 1 });
            }
            break;
          }
          // Coloured or golden light crosses a splitter unbroken.
          const d = DIRS[dir];
          ox = cx;
          oz = cz;
          px = cx;
          pz = cz;
          x += d.dx;
          z += d.dz;
          links += 1;
          bounces += 1;
          continue;
        }
        // Color Converger: catch the ray, and fire gold once it has seen all three colours.
        if (color === 'r' || color === 'g' || color === 'b') {
          if (!charge.has(here)) charge.set(here, new Set());
          charge.get(here).add(color);
        }
        if (piece.charged) {
          for (let out = 0; out < 4; out += 1) {
            const d = DIRS[out];
            queue.push({ x: x + d.dx, z: z + d.dz, dir: out, color: 'gold', ox: cx, oz: cz, links: links + 1, bounces: bounces + 1 });
          }
        }
        break;
      }

      px = cx;
      pz = cz;
      x += DIRS[dir].dx;
      z += DIRS[dir].dz;
    }
  }

  return { segments, hitShrines, hitSunspire, charge, chain: Math.max(1, chain), beams };
}
