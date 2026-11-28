// The sunbeam tracer. Beams leave the Sky Obelisk along the four axes of the sunline and step cell by
// cell across the valley. A mirror turns a beam 90°, a prism splitter fires it out to both sides, a
// Sun Relic drinks it in, and anything outside the valley ends it. The result is the exact polyline
// list the renderer glows and the set of relics the light reached this frame.
import { OBELISK, SUNLINE, WORLD } from './config.js';

/** The four axes: 0 north (-z), 1 east (+x), 2 south (+z), 3 west (-x). */
export const DIRS = [
  { dx: 0, dz: -1 },
  { dx: 1, dz: 0 },
  { dx: 0, dz: 1 },
  { dx: -1, dz: 0 },
];

/** How a mirror at rotation 0 and 1 maps an incoming axis to an outgoing one. */
const MIRROR_TURN = [
  [1, 0, 3, 2],
  [3, 2, 1, 0],
];

const MAX_STEPS = 90;
const MAX_RAYS = 48;
const MAX_BOUNCES = 18;

export const pieceKey = (x, z) => `${x},${z}`;

/**
 * Trace the valley's light. `pieces` is a Map of pieceKey(x, z) -> { kind: 'mirror' | 'prism', rot }.
 * Returns `{ segments, lit, beams }`: `segments` are sunline polylines in cell units, `lit` is the set
 * of relic indices the light reached, and `beams` counts the separate rays traced.
 */
export function traceBeams(pieces, relics) {
  const segments = [];
  const lit = new Set();
  let beams = 0;
  let chain = 0;

  const relicAt = new Map();
  relics.forEach((relic, i) => relicAt.set(pieceKey(relic.x, relic.z), i));

  const queue = [];
  for (let dir = 0; dir < 4; dir += 1) {
    const d = DIRS[dir];
    queue.push({
      x: OBELISK.x + d.dx,
      z: OBELISK.z + d.dz,
      dir,
      ox: OBELISK.x + 0.5,
      oz: OBELISK.z + 0.5,
      bounces: 0,
      links: 0,
    });
  }

  const visited = new Set();

  while (queue.length > 0 && beams < MAX_RAYS) {
    const ray = queue.shift();
    beams += 1;
    let { x, z, dir, ox, oz, bounces, links } = ray;
    let px = ox;
    let pz = oz;
    let alive = true;

    for (let step = 0; step < MAX_STEPS && alive; step += 1) {
      if (x < 0 || z < 0 || x >= WORLD.size || z >= WORLD.size) {
        segments.push({ ax: ox, az: oz, bx: px, bz: pz, relic: false, depth: links });
        alive = false;
        break;
      }
      const stateKey = `${x},${z},${dir}`;
      if (visited.has(stateKey) || bounces > MAX_BOUNCES) {
        segments.push({ ax: ox, az: oz, bx: px, bz: pz, relic: false, depth: links });
        alive = false;
        break;
      }
      visited.add(stateKey);

      const cx = x + 0.5;
      const cz = z + 0.5;

      const relicIndex = relicAt.get(pieceKey(x, z));
      if (relicIndex !== undefined) {
        segments.push({ ax: ox, az: oz, bx: cx, bz: cz, relic: true, depth: links });
        lit.add(relicIndex);
        chain = Math.max(chain, links + 1);
        alive = false;
        break;
      }

      const piece = pieces.get(pieceKey(x, z));
      if (piece !== undefined) {
        segments.push({ ax: ox, az: oz, bx: cx, bz: cz, relic: false, depth: links });
        if (piece.kind === 'prism') {
          for (const out of [(dir + 1) % 4, (dir + 3) % 4]) {
            const d = DIRS[out];
            queue.push({
              x: x + d.dx, z: z + d.dz, dir: out, ox: cx, oz: cz,
              bounces: bounces + 1, links: links + 1,
            });
          }
        } else {
          const out = MIRROR_TURN[piece.rot & 1][dir];
          const d = DIRS[out];
          x += d.dx;
          z += d.dz;
          dir = out;
          ox = cx;
          oz = cz;
          px = cx;
          pz = cz;
          bounces += 1;
          links += 1;
          continue;
        }
        alive = false;
        break;
      }

      px = cx;
      pz = cz;
      x += DIRS[dir].dx;
      z += DIRS[dir].dz;
    }
  }

  return { segments, lit, beams, chain: Math.max(1, chain), y: SUNLINE };
}

/** The mirror rotation a new or hovered mirror takes after pressing R. */
export const nextRot = (rot) => (rot + 1) & 1;
