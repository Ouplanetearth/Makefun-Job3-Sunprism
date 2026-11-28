// The painter. Everything is drawn on one 1280x720 canvas in isometric projection: the voxel valley
// back-to-front, the shadow-tide as a translucent plane, then the light that lives above it — relic
// crowns, sunline mirrors and prisms, golden beam polylines, the player and sparks.
import { AIR, BEAM_Y, BLOCKS, CRYSTAL, ISO, OBELISK, PRISM_ORE, SUNLINE, VIEW, WORLD } from './config.js';
import { hash3 } from './random.js';

const W = VIEW.width;
const H = VIEW.height;
const HW = ISO.tileW / 2;
const HH = ISO.tileH / 2;
const BH = ISO.blockH;
const SIZE = WORLD.size;
const TOP_FACE = { w: HW, h: HH };

/** Every column, front-most first, for pointer picking. */
const COLUMNS = [];
for (let z = 0; z < SIZE; z += 1) for (let x = 0; x < SIZE; x += 1) COLUMNS.push({ x, z });
COLUMNS.sort((a, b) => (b.x + b.z) - (a.x + a.z));

// ---------------------------------------------------------------- colour helpers

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Three close shades per face, so a flat voxel field still has texture. */
const FACES = BLOCKS.map((block) => {
  if (block.top === null) return null;
  const variant = (base) => [shade(base, 0.965), shade(base, 1.0), shade(base, 1.035)];
  return { top: variant(block.top), right: variant(block.right), left: variant(block.left) };
});

const glowCache = new Map();
function glowSprite(color) {
  let sprite = glowCache.get(color);
  if (sprite) return sprite;
  sprite = document.createElement('canvas');
  sprite.width = 64;
  sprite.height = 64;
  const g = sprite.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, rgba(color, 0.95));
  grad.addColorStop(0.35, rgba(color, 0.45));
  grad.addColorStop(1, rgba(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  glowCache.set(color, sprite);
  return sprite;
}

function drawGlow(ctx, x, y, radius, color, alpha = 1) {
  if (alpha <= 0) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(glowSprite(color), x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- background furniture

function hashNoise(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

const RIDGES = [0, 1].map((layer) => {
  const points = [];
  const across = 26;
  for (let i = 0; i <= across; i += 1) {
    const t = i / across;
    const bump = layer === 0
      ? 46 + hashNoise(i * 3.1 + 2) * 60
      : 26 + hashNoise(i * 4.7 + 11) * 44;
    points.push({ x: -40 + t * (W + 80), y: H * (layer === 0 ? 0.66 : 0.74) - bump });
  }
  points.push({ x: W + 40, y: H }, { x: -40, y: H });
  return points;
});

const MOTES = Array.from({ length: 54 }, (_, i) => ({
  x: hashNoise(i * 1.7) * W,
  y: hashNoise(i * 4.3 + 9) * H * 0.72,
  size: 1 + hashNoise(i * 8.1) * 2.2,
  speed: 0.15 + hashNoise(i * 2.3) * 0.4,
  drift: hashNoise(i * 5.9) * Math.PI * 2,
}));

// ---------------------------------------------------------------- renderer

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const cam = { x: W / 2, y: H * 0.55 };
  let age = 0;
  let cache = { rev: -1, list: [], glows: [] };

  const project = (x, y, z) => ({
    x: (x - z) * HW + cam.x,
    y: (x + z) * HH - y * BH + cam.y,
  });

  const centerX = (x, z) => (x - z) * HW + cam.x;
  const screenY = (x, y, z) => (x + z) * HH - y * BH + cam.y;

  /** A small upright box, centred on a world column, between two heights. */
  function box(cx, cz, half, yTop, yBottom, colors) {
    const n = project(cx - half, yTop, cz - half);
    const e = project(cx + half, yTop, cz - half);
    const s = project(cx + half, yTop, cz + half);
    const w = project(cx - half, yTop, cz + half);
    const dh = (yTop - yBottom) * BH;

    ctx.fillStyle = colors.top;
    ctx.beginPath();
    ctx.moveTo(n.x, n.y);
    ctx.lineTo(e.x, e.y);
    ctx.lineTo(s.x, s.y);
    ctx.lineTo(w.x, w.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = colors.right;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(s.x, s.y);
    ctx.lineTo(s.x, s.y + dh);
    ctx.lineTo(e.x, e.y + dh);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = colors.left;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(w.x, w.y);
    ctx.lineTo(w.x, w.y + dh);
    ctx.lineTo(s.x, s.y + dh);
    ctx.closePath();
    ctx.fill();
  }

  // ---------------------------------------------------------------- sky

  function drawSky(game) {
    const blaze = game ? game.run.blaze ?? 0 : 0;
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, blaze > 0 ? '#1a0b24' : '#0b0518');
    sky.addColorStop(0.3, blaze > 0 ? '#4a1d46' : '#2a1140');
    sky.addColorStop(0.58, blaze > 0 ? '#9a4550' : '#6b2f4b');
    sky.addColorStop(0.8, blaze > 0 ? '#e08a4f' : '#c86a45');
    sky.addColorStop(1, blaze > 0 ? '#ffd08a' : '#f2a05c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    const sunX = W * 0.7;
    const sunY = H * 0.3;
    const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 520);
    halo.addColorStop(0, `rgba(255, 226, 158, ${0.56 + blaze * 0.2})`);
    halo.addColorStop(0.24, `rgba(255, 158, 74, ${0.26 + blaze * 0.12})`);
    halo.addColorStop(0.62, 'rgba(255, 120, 62, 0.1)');
    halo.addColorStop(1, 'rgba(255, 120, 60, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);

    // A warm haze sitting on the horizon, so the valley reads as lit from behind.
    const haze = ctx.createLinearGradient(0, H * 0.46, 0, H * 0.82);
    haze.addColorStop(0, 'rgba(255, 170, 96, 0)');
    haze.addColorStop(0.65, `rgba(255, 176, 104, ${0.13 + blaze * 0.12})`);
    haze.addColorStop(1, 'rgba(255, 140, 80, 0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, H * 0.46, W, H * 0.36);

    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.rotate(age * 0.012);
    ctx.strokeStyle = 'rgba(255, 205, 130, 0.13)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 96, Math.sin(a) * 96);
      ctx.lineTo(Math.cos(a) * (170 + 24 * Math.sin(age * 0.5 + i)), Math.sin(a) * (170 + 24 * Math.sin(age * 0.5 + i)));
      ctx.stroke();
    }
    ctx.restore();

    const disc = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 58);
    disc.addColorStop(0, '#fff8da');
    disc.addColorStop(0.55, '#ffd27a');
    disc.addColorStop(1, 'rgba(255, 160, 70, 0)');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 58, 0, Math.PI * 2);
    ctx.fill();

    RIDGES.forEach((points, layer) => {
      ctx.fillStyle = layer === 0 ? 'rgba(26, 16, 48, 0.85)' : 'rgba(14, 9, 30, 0.92)';
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (const p of points) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.fill();
    });

    ctx.fillStyle = 'rgba(255, 214, 150, 0.55)';
    for (const mote of MOTES) {
      const x = (mote.x + age * mote.speed * 14) % W;
      const y = mote.y + Math.sin(age * mote.speed + mote.drift) * 12;
      ctx.globalAlpha = 0.2 + 0.4 * (0.5 + 0.5 * Math.sin(age * 0.7 + mote.drift));
      ctx.fillRect(x, y, mote.size, mote.size);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- voxels

  function buildList(world, relics) {
    if (cache.rev === world.rev) return cache;
    const list = [];
    const glows = [];
    for (let z = 0; z < SIZE; z += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        for (let y = 0; y < world.height; y += 1) {
          const id = world.get(x, y, z);
          if (id === AIR) continue;
          const top = world.get(x, y + 1, z) === AIR;
          const right = world.get(x + 1, y, z) === AIR;
          const left = world.get(x, y, z + 1) === AIR;
          if (!top && !right && !left) continue;
          // Ambient occlusion at each exposed top edge: a taller neighbouring column casts a
          // crisp corner shadow inward, which is what makes the voxel silhouette read as solid.
          const ao = top ? [
            world.topY(x, z - 1) > y + 1 ? 1 : 0,
            world.topY(x + 1, z) > y + 1 ? 1 : 0,
            world.topY(x, z + 1) > y + 1 ? 1 : 0,
            world.topY(x - 1, z) > y + 1 ? 1 : 0,
          ] : null;
          list.push({ kind: 'block', x, y, z, id, top, right, left, ao, depth: (x + z) * 1000 + y });
          if ((id === CRYSTAL || id === PRISM_ORE) && top) glows.push({ x, y, z, id });
        }
      }
    }
    // Sun grass, little goldflowers and crystal shards: the valley's own colour, sorted with the voxels.
    for (let z = 0; z < SIZE; z += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const h = hash3(x, 0, z);
        if (h % 9 !== 0) continue;
        const gy = world.topY(x, z);
        if (gy < 1) continue;
        const nearRelic = relics.some((r) => Math.abs(r.x - x) <= 1 && Math.abs(r.z - z) <= 1);
        const nearObelisk = Math.abs(OBELISK.x - x) <= 1 && Math.abs(OBELISK.z - z) <= 1;
        if (nearRelic || nearObelisk) continue;
        list.push({ kind: 'flora', x, z, gy, variant: h % 3, depth: (x + z) * 1000 + gy + 0.5 });
      }
    }
    relics.forEach((relic, index) => {
      list.push({ kind: 'relic', index, x: relic.x, z: relic.z, depth: (relic.x + relic.z) * 1000 + 980 });
    });
    list.push({ kind: 'obelisk', x: OBELISK.x, z: OBELISK.z, depth: (OBELISK.x + OBELISK.z) * 1000 + 985 });
    list.sort((a, b) => a.depth - b.depth);
    cache = { rev: world.rev, list, glows };
    return cache;
  }

  function drawBlock(b) {
    const faces = FACES[b.id];
    if (!faces) return;
    const v = hash3(b.x, b.y, b.z) % 3;
    const cx = (b.x - b.z) * HW + cam.x;
    const cy = (b.x + b.z) * HH - (b.y + 1) * BH + cam.y;

    if (b.top) {
      ctx.fillStyle = faces.top[v];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + HW, cy + HH);
      ctx.lineTo(cx, cy + HH * 2);
      ctx.lineTo(cx - HW, cy + HH);
      ctx.closePath();
      ctx.fill();

      // Crisp corner ambient occlusion, two soft bands per shaded edge.
      if (b.ao) {
        const corners = [[cx, cy], [cx + HW, cy + HH], [cx, cy + HH * 2], [cx - HW, cy + HH]];
        for (let side = 0; side < 4; side += 1) {
          if (!b.ao[side]) continue;
          const a = corners[side];
          const c = corners[(side + 1) % 4];
          for (const [inset, alpha] of [[0.3, 0.075], [0.14, 0.16]]) {
            const ax = a[0] + (cx - a[0]) * inset;
            const ay = a[1] + (cy + HH - a[1]) * inset;
            const bx = c[0] + (cx - c[0]) * inset;
            const by = c[1] + (cy + HH - c[1]) * inset;
            ctx.fillStyle = `rgba(7, 4, 18, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(a[0], a[1]);
            ctx.lineTo(c[0], c[1]);
            ctx.lineTo(bx, by);
            ctx.lineTo(ax, ay);
            ctx.closePath();
            ctx.fill();
          }
        }
      }

      ctx.strokeStyle = 'rgba(10, 6, 22, 0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 244, 214, 0.07)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - HW, cy + HH);
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + HW, cy + HH);
      ctx.stroke();
    }
    if (b.right) {
      ctx.fillStyle = faces.right[v];
      ctx.beginPath();
      ctx.moveTo(cx + HW, cy + HH);
      ctx.lineTo(cx, cy + HH * 2);
      ctx.lineTo(cx, cy + HH * 2 + BH);
      ctx.lineTo(cx + HW, cy + HH + BH);
      ctx.closePath();
      ctx.fill();
    }
    if (b.left) {
      ctx.fillStyle = faces.left[v];
      ctx.beginPath();
      ctx.moveTo(cx, cy + HH * 2);
      ctx.lineTo(cx - HW, cy + HH);
      ctx.lineTo(cx - HW, cy + HH + BH);
      ctx.lineTo(cx, cy + HH * 2 + BH);
      ctx.closePath();
      ctx.fill();
    }
  }

  // ---------------------------------------------------------------- towers

  function relicColors(relic) {
    if (relic.lit) return { top: '#ffe9a8', right: '#dcae58', left: '#a3772f' };
    if (relic.drowned) return { top: '#5a4a86', right: '#3f3266', left: '#2a2148' };
    return { top: '#c6d1e6', right: '#95a1ba', left: '#6d7893' };
  }

  function drawSeal(relic, cx, cz, sealY) {
    const corners = [];
    for (const [dx, dz] of [[0, -0.36], [0.36, 0], [0, 0.36], [-0.36, 0]]) {
      corners.push(project(cx + dx, sealY, cz + dz));
    }
    ctx.strokeStyle = relic.lit ? 'rgba(255, 233, 168, 0.9)' : relic.drowned ? 'rgba(143, 123, 255, 0.3)' : 'rgba(255, 202, 99, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < corners.length; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    ctx.stroke();
  }

  /**
   * A relic's tower, split at the waterline: phase 0 is the part under the tide (drawn before the
   * tide plane), phase 1 the part above it (drawn after), so the dark water really swallows its base.
   */
  function drawRelicShaft(game, relic, phase, water) {
    const ground = game.world.topY(relic.x, relic.z);
    const cx = relic.x + 0.5;
    const cz = relic.z + 0.5;
    const baseY = Math.min(ground + 0.55, SUNLINE - 0.6);
    const colors = relicColors(relic);

    if (phase === 0) {
      const shadow = project(cx, ground + 0.04, cz);
      ctx.fillStyle = 'rgba(5, 2, 12, 0.35)';
      ctx.beginPath();
      ctx.ellipse(shadow.x, shadow.y, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      if (baseY <= water) {
        box(cx, cz, 0.46, baseY, ground, { top: '#c3a469', right: '#93794b', left: '#665334' });
        box(cx, cz, 0.28, baseY + 0.22, baseY, { top: '#ffe0a0', right: '#d8ad5c', left: '#a07d38' });
      }
      const lowTop = Math.min(SUNLINE, water);
      if (lowTop > Math.max(ground, baseY + 0.22)) {
        box(cx, cz, 0.18, lowTop, Math.max(ground, baseY + 0.22), { top: colors.top, right: colors.right, left: colors.left });
      }
      const sealBelow = Math.max(ground + 1.05, Math.min(SUNLINE - 1.2, relic.base));
      if (sealBelow <= water) drawSeal(relic, cx, cz, sealBelow);
      return;
    }

    if (baseY > water) {
      box(cx, cz, 0.46, baseY, ground, { top: '#c3a469', right: '#93794b', left: '#665334' });
      box(cx, cz, 0.28, baseY + 0.22, baseY, { top: '#ffe0a0', right: '#d8ad5c', left: '#a07d38' });
    }
    const lowBottom = Math.max(ground, baseY + 0.22, water);
    if (SUNLINE > lowBottom) {
      box(cx, cz, 0.18, SUNLINE, lowBottom, { top: colors.top, right: colors.right, left: colors.left });
    }
    for (const y of [ground + 1.5, SUNLINE - 2.2]) {
      if (y <= baseY + 0.22 || y <= water) continue;
      box(cx, cz, 0.26, y + 0.09, y - 0.09, { top: colors.top, right: colors.right, left: colors.left });
    }
    const sealY = Math.max(ground + 1.05, Math.min(SUNLINE - 1.2, relic.base));
    if (sealY > water) {
      drawSeal(relic, cx, cz, sealY);
      if (relic.lit) {
        const at = project(cx, sealY, cz);
        drawGlow(ctx, at.x, at.y, 30, '#ffca63', 0.55);
      }
    }
    // Where the tide cuts across this tower, a bright violet ring sells the waterline.
    if (water > ground + 0.5 && water < SUNLINE - 0.1) {
      const at = project(cx, water, cz);
      ctx.strokeStyle = 'rgba(196, 160, 255, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(at.x, at.y, 15, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      drawGlow(ctx, at.x, at.y, 30, '#8f7bff', 0.5);
    }
  }

  function drawObelisk(game) {
    const ground = game.world.topY(OBELISK.x, OBELISK.z);
    const cx = OBELISK.x + 0.5;
    const cz = OBELISK.z + 0.5;
    const shadow = project(cx, ground + 0.04, cz);
    ctx.fillStyle = 'rgba(5, 2, 12, 0.4)';
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, 44, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    const mid = project(cx, ground + 5, cz);
    drawGlow(ctx, mid.x, mid.y, 120, '#8f7bff', 0.2);

    const dark = { top: '#8f85bb', right: '#6d629a', left: '#4d4478' };
    const light = { top: '#d3c8ea', right: '#a99bc9', left: '#7d6da3' };
    box(cx, cz, 1.05, ground + 0.7, ground, dark);
    box(cx, cz, 0.82, ground + 2.0, ground + 0.7, dark);
    box(cx, cz, 0.55, ground + 5.2, ground + 2.0, light);
    box(cx, cz, 0.4, 9.8, ground + 5.2, light);
    box(cx, cz, 0.3, 13.2, 11.3, light);
    for (const y of [ground + 2.0, ground + 5.2, 9.8, 11.3]) {
      box(cx, cz, 0.6, y + 0.085, y - 0.085, { top: '#ffe0a0', right: '#d8ad5c', left: '#a07d38' });
    }
    // A thin, bright rune line up the tower's front.
    const a = project(cx, ground + 0.5, cz + 0.48);
    const b = project(cx, 12.9, cz + 0.48);
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function drawOrb() {
    const p = project(OBELISK.x + 0.5, BEAM_Y, OBELISK.z + 0.5);
    drawGlow(ctx, p.x, p.y, 90, '#ffb43f', 0.55 + 0.08 * Math.sin(age * 2));
    drawGlow(ctx, p.x, p.y, 34, '#fff6dc', 0.9);
    const r = 9;
    ctx.fillStyle = '#fff3c2';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r * 1.6);
    ctx.lineTo(p.x + r, p.y);
    ctx.lineTo(p.x, p.y + r * 1.6);
    ctx.lineTo(p.x - r, p.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffca63';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r * 1.6);
    ctx.lineTo(p.x + r, p.y);
    ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fill();
  }

  // ---------------------------------------------------------------- tide

  function drawTide(game) {
    const tide = game.run.tide;
    if (tide < 0.08) return;
    const level = tide + 0.02;
    const corners = [project(0, level, 0), project(SIZE, level, 0), project(SIZE, level, SIZE), project(0, level, SIZE)];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < corners.length; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, corners[0].y, 0, corners[2].y);
    grad.addColorStop(0, 'rgba(86, 54, 156, 0.82)');
    grad.addColorStop(0.36, 'rgba(39, 23, 88, 0.9)');
    grad.addColorStop(1, 'rgba(11, 6, 28, 0.94)');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.clip();
    // A violet sheen right under the surface so the surge reads as liquid, not a black curtain.
    const sheen = ctx.createLinearGradient(0, corners[0].y, 0, corners[0].y + 150);
    sheen.addColorStop(0, 'rgba(176, 140, 255, 0.2)');
    sheen.addColorStop(1, 'rgba(120, 90, 220, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, corners[0].y, W, 160);
    // Wavy violet caustics drifting across the tide, in travelling pairs of crests.
    for (let i = 0; i < 15; i += 1) {
      const z = i * 2.8;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(143, 123, 255, 0.32)' : 'rgba(196, 160, 255, 0.18)';
      ctx.lineWidth = i % 2 === 0 ? 2 : 1.4;
      ctx.beginPath();
      for (let s = 0; s <= 24; s += 1) {
        const x = s * 1.7;
        const p = project(x, level, z + Math.sin(x * 0.55 + age * 1.1 + i) * 0.9);
        if (s === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }

    // Shimmering ripples: little elliptical crests that grow, fade and slide with the surge.
    for (let i = 0; i < 34; i += 1) {
      const cycle = (age * 0.28 + i * 0.137) % 1;
      const wx = ((i * 5.9 + cycle * 6) % SIZE + SIZE) % SIZE;
      const wz = ((i * 9.7 + Math.sin(age * 0.6 + i) * 2.4) % SIZE + SIZE) % SIZE;
      const p = project(wx, level, wz);
      const fade = Math.sin(cycle * Math.PI);
      ctx.strokeStyle = `rgba(205, 186, 255, ${0.4 * fade})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 5 + cycle * 16, (5 + cycle * 16) * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Foam glints and slow violet lights on the surface.
    for (let i = 0; i < 44; i += 1) {
      const wx = (i * 7.3 + age * 1.5) % SIZE;
      const wz = (i * 11.7 + Math.sin(age * 0.5 + i) * 3 + SIZE) % SIZE;
      const p = project(wx, level, wz);
      const shimmer = 0.5 + 0.5 * Math.sin(age * 3 + i * 1.7);
      drawGlow(ctx, p.x, p.y, i % 3 === 0 ? 26 : 14, i % 3 === 0 ? '#b48bff' : '#6f5fd8', 0.14 + shimmer * 0.16);
      ctx.fillStyle = `rgba(226, 210, 255, ${0.2 + shimmer * 0.4})`;
      ctx.fillRect(p.x, p.y, 2, 2);
      if (i % 5 === 0) {
        ctx.strokeStyle = `rgba(240, 228, 255, ${0.22 * shimmer})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, 9, 3.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // The waterline: the rim of the valley where the dark tide meets the last dry stone.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(180, 139, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(corners[3].x, corners[3].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.lineTo(corners[1].x, corners[1].y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(226, 210, 255, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(corners[3].x, corners[3].y - 3);
    ctx.lineTo(corners[2].x, corners[2].y - 3);
    ctx.lineTo(corners[1].x, corners[1].y - 3);
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------- relics above the water

  function drawRelicCrown(game, relic) {
    const cx = relic.x + 0.5;
    const cz = relic.z + 0.5;
    const center = project(cx, SUNLINE + 0.75, cz);
    const lit = relic.lit;
    const drowned = relic.drowned;
    const color = lit ? '#ffca63' : drowned ? '#6d55b0' : '#8ff5ff';
    const glowAlpha = lit ? 0.7 : drowned ? 0.28 : 0.45;

    if (lit) {
      const top = project(cx, SUNLINE + 8.4, cz);
      const grad = ctx.createLinearGradient(center.x, top.y, center.x, center.y);
      grad.addColorStop(0, 'rgba(255, 202, 99, 0)');
      grad.addColorStop(1, 'rgba(255, 214, 120, 0.3)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(center.x - 3, top.y);
      ctx.lineTo(center.x + 3, top.y);
      ctx.lineTo(center.x + 12, center.y);
      ctx.lineTo(center.x - 12, center.y);
      ctx.closePath();
      ctx.fill();
    }

    drawGlow(ctx, center.x, center.y + 6, lit ? 96 : 58, color, glowAlpha);

    // A lit relic wears a pulsing crystalline halo: two counter-rotating diamond rings and a
    // slow orbit of tiny gold shards, so it reads as a live source of light rather than a prop.
    if (lit) {
      const pulse = 0.5 + 0.5 * Math.sin(age * 2.3 + relic.x * 0.7 + relic.z);
      ctx.save();
      ctx.translate(center.x, center.y + 4);
      ctx.globalCompositeOperation = 'lighter';
      for (let ring = 0; ring < 2; ring += 1) {
        const spin = age * (ring === 0 ? 0.7 : -0.5) + ring * 0.6;
        const radius = (ring === 0 ? 30 : 45) + pulse * 4;
        ctx.strokeStyle = ring === 0 ? 'rgba(255, 233, 168, 0.75)' : 'rgba(255, 202, 99, 0.42)';
        ctx.lineWidth = ring === 0 ? 1.8 : 1.2;
        ctx.beginPath();
        for (let i = 0; i < 4; i += 1) {
          const a = spin + (i / 4) * Math.PI * 2;
          const x = Math.cos(a) * radius;
          const y = Math.sin(a) * radius * 0.42;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      for (let i = 0; i < 6; i += 1) {
        const a = age * 1.15 + (i / 6) * Math.PI * 2;
        const radius = 38 + Math.sin(age * 2 + i) * 5;
        const x = Math.cos(a) * radius;
        const y = Math.sin(a) * radius * 0.44;
        const size = 2.4 + pulse * 1.4;
        ctx.fillStyle = '#fff3c2';
        ctx.beginPath();
        ctx.moveTo(x, y - size);
        ctx.lineTo(x + size * 0.7, y);
        ctx.lineTo(x, y + size);
        ctx.lineTo(x - size * 0.7, y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    const apex = project(cx, SUNLINE + 2.05, cz);
    const nadir = project(cx, SUNLINE - 0.05, cz);
    const east = project(cx + 0.44, SUNLINE + 0.95, cz);
    const south = project(cx, SUNLINE + 0.95, cz + 0.44);
    const west = project(cx - 0.44, SUNLINE + 0.95, cz);
    const north = project(cx, SUNLINE + 0.95, cz - 0.44);

    ctx.fillStyle = lit ? '#fff3c2' : drowned ? '#3a2c5c' : '#d9ffff';
    ctx.beginPath();
    ctx.moveTo(apex.x, apex.y);
    ctx.lineTo(east.x, east.y);
    ctx.lineTo(north.x, north.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = lit ? '#ffca63' : drowned ? '#2a2044' : '#8ff5ff';
    ctx.beginPath();
    ctx.moveTo(apex.x, apex.y);
    ctx.lineTo(north.x, north.y);
    ctx.lineTo(west.x, west.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = lit ? '#e0a13e' : drowned ? '#1c1432' : '#5fc7e0';
    ctx.beginPath();
    ctx.moveTo(nadir.x, nadir.y);
    ctx.lineTo(west.x, west.y);
    ctx.lineTo(south.x, south.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = lit ? '#ffde94' : drowned ? '#2e2350' : '#a8f7ff';
    ctx.beginPath();
    ctx.moveTo(nadir.x, nadir.y);
    ctx.lineTo(south.x, south.y);
    ctx.lineTo(east.x, east.y);
    ctx.closePath();
    ctx.fill();

    if (lit) {
      for (let i = 0; i < 3; i += 1) {
        const a = age * 1.4 + (i / 3) * Math.PI * 2;
        const spark = project(cx + Math.cos(a) * 0.55, SUNLINE + 0.8 + Math.sin(age * 2 + i) * 0.25, cz + Math.sin(a) * 0.55);
        drawGlow(ctx, spark.x, spark.y, 12, '#fff3c2', 0.8);
      }
    }
  }

  // ---------------------------------------------------------------- light pieces

  function mirrorCorners(x, z, rot) {
    const cx = x + 0.5;
    const cz = z + 0.5;
    const s = 0.6 * 0.7071;
    if (rot === 0) {
      return [{ x: cx - s, z: cz - s }, { x: cx + s, z: cz + s }];
    }
    return [{ x: cx - s, z: cz + s }, { x: cx + s, z: cz - s }];
  }

  function drawMirror(x, z, rot, alpha = 1, tint = null) {
    const [a, b] = mirrorCorners(x, z, rot);
    const top = SUNLINE + 0.62;
    const bottom = SUNLINE - 0.52;
    const pa = project(a.x, top, a.z);
    const pb = project(b.x, top, b.z);
    const pc = project(b.x, bottom, b.z);
    const pd = project(a.x, bottom, a.z);

    ctx.globalAlpha = alpha;
    ctx.fillStyle = tint ?? '#a9ecff';
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.lineTo(pc.x, pc.y);
    ctx.lineTo(pd.x, pd.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.lineTo(pb.x * 0.55 + pa.x * 0.45, pb.y * 0.55 + pa.y * 0.45);
    ctx.lineTo(pa.x * 0.55 + pd.x * 0.45, pa.y * 0.55 + pd.y * 0.45);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = tint ?? '#f2ffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.lineTo(pc.x, pc.y);
    ctx.lineTo(pd.x, pd.y);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y - 2);
    ctx.lineTo(pb.x, pb.y - 2);
    ctx.stroke();

    if (alpha === 1) {
      drawGlow(ctx, (pa.x + pb.x) / 2, (pa.y + pb.y) / 2, 40, '#8ff5ff', 0.5);
    }
    ctx.globalAlpha = 1;
    return { pa, pb };
  }

  function drawPrism(x, z, alpha = 1) {
    const cx = x + 0.5;
    const cz = z + 0.5;
    const apex = project(cx, SUNLINE + 1.45, cz);
    const base = project(cx, SUNLINE - 0.15, cz);
    const east = project(cx + 0.43, SUNLINE + 0.55, cz);
    const south = project(cx, SUNLINE + 0.55, cz + 0.43);
    const west = project(cx - 0.43, SUNLINE + 0.55, cz);
    const north = project(cx, SUNLINE + 0.55, cz - 0.43);
    ctx.globalAlpha = alpha;
    const facets = [
      [apex, east, south, '#ffca63'],
      [apex, south, west, '#ff8fd6'],
      [apex, west, north, '#8ff5ff'],
      [apex, north, east, '#ffe9a8'],
      [base, east, south, '#b06ad6'],
      [base, south, west, '#7a52c8'],
      [base, west, north, '#4a8fb0'],
    ];
    for (const [p1, p2, p3, color] of facets) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.closePath();
      ctx.fill();
    }
    if (alpha === 1) {
      drawGlow(ctx, base.x, base.y, 34, '#ff8fd6', 0.5);
    }
    ctx.globalAlpha = 1;
  }

  function drawTether(x, z, game, alpha = 0.3, color = '#ffca63') {
    const ground = game.world.topY(x, z);
    const a = project(x + 0.5, ground + 0.08, z + 0.5);
    const b = project(x + 0.5, SUNLINE - 0.4, z + 0.5);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(a.x, a.y, HW * 0.34, HH * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** A splitting prism throws four short amber rays, so the branch point itself is visible. */
  function drawSplitFlare(x, z) {
    const cx = x + 0.5;
    const cz = z + 0.5;
    const center = project(cx, BEAM_Y, cz);
    const pulse = 0.5 + 0.5 * Math.sin(age * 4 + x * 0.9 + z);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    drawGlow(ctx, center.x, center.y, 38 + pulse * 10, '#ffca63', 0.36 + pulse * 0.18);
    for (let dir = 0; dir < 4; dir += 1) {
      const dx = dir === 1 ? 1 : dir === 3 ? -1 : 0;
      const dz = dir === 2 ? 1 : dir === 0 ? -1 : 0;
      const a = project(cx + dx * 0.12, BEAM_Y, cz + dz * 0.12);
      const b = project(cx + dx * 0.78, BEAM_Y, cz + dz * 0.78);
      ctx.strokeStyle = dir % 2 === 0 ? 'rgba(255, 214, 128, 0.5)' : 'rgba(255, 166, 76, 0.5)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 250, 226, 0.9)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      drawGlow(ctx, b.x, b.y, 10 + pulse * 4, '#ffe9a8', 0.6);
    }
    ctx.restore();
  }

  function drawPieces(game) {
    for (const [key, piece] of game.pieces) {
      const [x, z] = key.split(',').map(Number);
      drawTether(x, z, game);
      if (piece.kind === 'mirror') {
        drawMirror(x, z, piece.rot);
      } else {
        drawPrism(x, z);
        drawSplitFlare(x, z);
      }
    }
    for (const torch of game.torches.values()) {
      const ground = game.world.topY(torch.x, torch.z);
      const p = project(torch.x + 0.5, ground, torch.z + 0.5);
      const top = project(torch.x + 0.5, ground + 1.1, torch.z + 0.5);
      drawGlow(ctx, p.x, p.y - 12, 46, '#ffb43f', 0.5 + 0.05 * Math.sin(age * 5));
      ctx.strokeStyle = '#c58a4c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();
      drawGlow(ctx, top.x, top.y - 6, 20, '#ffe9a8', 0.9);
      ctx.fillStyle = '#ffde94';
      ctx.beginPath();
      ctx.ellipse(top.x, top.y - 8 + Math.sin(age * 7) * 2, 3.4, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---------------------------------------------------------------- beams

  // Every split deepens the amber: the obelisk's own rays are white-gold, a prism's branches
  // progressively more orange, so a fan of light visibly shows where it divided.
  const BEAM_TINTS = [
    { core: '#fff6dc', mid: 'rgba(255, 210, 120, 0.62)', halo: 'rgba(255, 168, 66, 0.2)' },
    { core: '#ffe6b0', mid: 'rgba(255, 186, 86, 0.58)', halo: 'rgba(255, 144, 46, 0.19)' },
    { core: '#ffd894', mid: 'rgba(255, 158, 64, 0.54)', halo: 'rgba(248, 120, 38, 0.17)' },
    { core: '#ffc57c', mid: 'rgba(247, 134, 52, 0.5)', halo: 'rgba(232, 98, 34, 0.16)' },
  ];
  const tintFor = (depth) => BEAM_TINTS[Math.min(BEAM_TINTS.length - 1, Math.max(0, depth | 0))];

  function drawBeams(game) {
    const beams = game.beams();
    if (beams.segments.length === 0) return;
    const paths = beams.segments.map((s) => {
      const a = project(s.ax, BEAM_Y, s.az);
      const b = project(s.bx, BEAM_Y, s.bz);
      return { a, b, relic: s.relic, depth: s.depth ?? 0 };
    });

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // Volumetric bloom: a wide, soft aura under each branch, then a tight incandescent core.
    for (let depth = 0; depth < BEAM_TINTS.length; depth += 1) {
      const group = paths.filter((p) => Math.min(p.depth, BEAM_TINTS.length - 1) === depth);
      if (group.length === 0) continue;
      const tint = BEAM_TINTS[depth];
      const pulse = 0.86 + 0.14 * Math.sin(age * 2.4 + depth * 1.7);
      for (const layer of [
        { width: 34, color: tint.halo, alpha: 0.9 },
        { width: 16, color: tint.mid, alpha: pulse },
        { width: 4.5, color: tint.core, alpha: 1 },
        { width: 1.8, color: '#fffdf2', alpha: 1 },
      ]) {
        ctx.globalAlpha = layer.alpha;
        ctx.strokeStyle = layer.color;
        ctx.lineWidth = layer.width;
        ctx.beginPath();
        for (const p of group) {
          ctx.moveTo(p.a.x, p.a.y);
          ctx.lineTo(p.b.x, p.b.y);
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < paths.length; i += 1) {
      const p = paths[i];
      const dx = p.b.x - p.a.x;
      const dy = p.b.y - p.a.y;
      const len = Math.hypot(dx, dy);
      if (len < 8) continue;

      // Golden dust motes hanging in the volume of every sunbeam, drifting along it.
      const count = Math.min(7, 1 + Math.floor(len / 34));
      for (let k = 0; k < count; k += 1) {
        const t = (age * 0.09 + k / count + i * 0.19) % 1;
        const nx = -dy / len;
        const ny = dx / len;
        const drift = Math.sin(age * 1.5 + i * 1.3 + k * 2.1) * (8 + (k % 3) * 3);
        const x = p.a.x + dx * t + nx * drift;
        const y = p.a.y + dy * t + ny * drift;
        const glow = 0.4 + 0.45 * (0.5 + 0.5 * Math.sin(age * 2.2 + k * 1.9));
        drawGlow(ctx, x, y, 4 + (k % 3) * 2, k % 3 === 0 ? '#fff3c2' : '#ffca63', glow * 0.7);
        ctx.fillStyle = `rgba(255, 246, 214, ${0.55 * glow})`;
        ctx.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
      }

      // A hot travelling spark keeps the light feeling alive.
      const t = (age * 0.5 + i * 0.23) % 1;
      drawGlow(ctx, p.a.x + dx * t, p.a.y + dy * t, 9, '#fff3c2', 0.8);
      if (p.relic) {
        drawGlow(ctx, p.b.x, p.b.y, 54 + 8 * Math.sin(age * 3 + i), '#ffca63', 0.72);
        drawGlow(ctx, p.b.x, p.b.y, 18, '#fff6dc', 0.95);
      }
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- player, hover

  function drawFlora(game, item) {
    if (game.run.tide > item.gy + 0.35) return;
    const p = project(item.x + 0.5, item.gy, item.z + 0.5);
    const sway = Math.sin(age * 1.6 + item.x * 0.9 + item.z * 0.6) * 1.6;
    ctx.globalAlpha = 0.92;
    if (item.variant === 0) {
      ctx.strokeStyle = '#8dbf6a';
      ctx.lineWidth = 1.4;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(p.x + i * 2, p.y);
        ctx.quadraticCurveTo(p.x + i * 3 + sway, p.y - 7, p.x + i * 5 + sway * 1.5, p.y - 12);
        ctx.stroke();
      }
    } else if (item.variant === 1) {
      ctx.strokeStyle = '#6f9a53';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + sway, p.y - 10);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + age * 0.2;
        ctx.beginPath();
        ctx.arc(p.x + sway + Math.cos(a) * 3.2, p.y - 11 + Math.sin(a) * 2.4, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath();
      ctx.arc(p.x + sway, p.y - 11, 1.7, 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawGlow(ctx, p.x, p.y - 5, 15, '#8ff5ff', 0.5);
      ctx.fillStyle = '#bffaff';
      ctx.beginPath();
      ctx.moveTo(p.x + sway * 0.4, p.y - 13);
      ctx.lineTo(p.x + 3, p.y - 1);
      ctx.lineTo(p.x - 3, p.y - 1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPlayer(game) {
    const p = game.player.state;
    const ground = game.world.topY(Math.floor(p.x), Math.floor(p.z));
    const bob = p.moving ? Math.sin(p.bob) * 0.045 : Math.sin(age * 2) * 0.015;
    const foot = project(p.x, p.y + bob, p.z);
    const shadow = project(p.x, ground + 0.04, p.z);

    ctx.fillStyle = 'rgba(5, 2, 12, 0.34)';
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, 15, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    drawGlow(ctx, foot.x, foot.y - 12, 44, '#ffca63', 0.18);

    boxAt(p, bob, 0.24, 1.42, 0.55, { top: '#6f5fd8', right: '#4a3f9c', left: '#332a70' });
    boxAt(p, bob, 0.26, 1.3, 1.12, { top: '#ffca63', right: '#d8a24a', left: '#a87c34' });
    boxAt(p, bob, 0.17, 1.92, 1.5, { top: '#ffe2bd', right: '#d8b08d', left: '#a98568' });

    ctx.strokeStyle = 'rgba(143, 245, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(foot.x + 11, foot.y - 6);
    ctx.lineTo(foot.x + 15, foot.y - 42);
    ctx.stroke();
    drawGlow(ctx, foot.x + 15, foot.y - 46, 16, '#8ff5ff', 0.8);
  }

  /** A cube anchored to the walker's feet, in world units. */
  function boxAt(p, bob, half, yTop, yBottom, colors) {
    const top = project(p.x, p.y + bob + yTop, p.z);
    const hw = half * HW;
    const hh = half * HH;
    const dh = (yTop - yBottom) * BH;
    ctx.fillStyle = colors.top;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y - hh);
    ctx.lineTo(top.x + hw, top.y);
    ctx.lineTo(top.x, top.y + hh);
    ctx.lineTo(top.x - hw, top.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = colors.right;
    ctx.beginPath();
    ctx.moveTo(top.x + hw, top.y);
    ctx.lineTo(top.x, top.y + hh);
    ctx.lineTo(top.x, top.y + hh + dh);
    ctx.lineTo(top.x + hw, top.y + dh);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = colors.left;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y + hh);
    ctx.lineTo(top.x - hw, top.y);
    ctx.lineTo(top.x - hw, top.y + dh);
    ctx.lineTo(top.x, top.y + hh + dh);
    ctx.closePath();
    ctx.fill();
  }

  function drawGroundDiamond(x, z, y, stroke, fill, width = 2) {
    const cx = centerX(x + 0.5, z + 0.5);
    const cy = screenY(x + 0.5, y, z + 0.5);
    ctx.beginPath();
    ctx.moveTo(cx, cy - HH);
    ctx.lineTo(cx + HW, cy);
    ctx.lineTo(cx, cy + HH);
    ctx.lineTo(cx - HW, cy);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  function drawHover(game) {
    const info = game.hoverInfo(game.run.hover);
    if (!info) return;
    const top = game.world.topY(info.x, info.z);
    const color = info.valid ? '#8ff5ff' : '#ff6f8a';
    drawGroundDiamond(info.x, info.z, top, color, rgba(color, 0.13), 2);
    if (info.valid) {
      drawGlow(ctx, centerX(info.x + 0.5, info.z + 0.5), screenY(info.x + 0.5, top + 0.1, info.z + 0.5), 30, color, 0.3);
    }

    if (info.tool === 'mirror' || info.tool === 'prism') {
      // The sunline rails: this column's row and file, so the beam can be aimed.
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const a1 = project(0, BEAM_Y, info.z + 0.5);
      const b1 = project(SIZE, BEAM_Y, info.z + 0.5);
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(b1.x, b1.y);
      const a2 = project(info.x + 0.5, BEAM_Y, 0);
      const b2 = project(info.x + 0.5, BEAM_Y, SIZE);
      ctx.moveTo(a2.x, a2.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.stroke();
      drawTether(info.x, info.z, game, 0.4, color);
      const pulse = 0.62 + 0.16 * Math.sin(age * 4);
      if (info.tool === 'mirror') drawMirror(info.x, info.z, game.run.mirrorRot, pulse, info.valid ? '#e6ffff' : '#ff9fb4');
      else drawPrism(info.x, info.z, pulse);
    } else if (info.tool === 'stone' && info.valid) {
      drawGroundDiamond(info.x, info.z, top + 1, 'rgba(255, 209, 102, 0.4)', 'rgba(200, 206, 222, 0.25)', 1);
    } else if (info.tool === 'torch' && info.valid) {
      drawGlow(ctx, centerX(info.x + 0.5, info.z + 0.5), screenY(info.x + 0.5, top + 1, info.z + 0.5), 34, '#ffca63', 0.5);
    }
  }

  // ---------------------------------------------------------------- camera and frame

  function updateCamera(game, dt) {
    const p = game.player.state;
    const tx = (p.x - p.z) * HW;
    const ty = (p.x + p.z) * HH - p.y * BH;
    const targetX = W * 0.5 - tx;
    const targetY = H * 0.56 - ty;
    if (game.camera.snap) {
      cam.x = targetX;
      cam.y = targetY;
      game.camera.snap = false;
      return;
    }
    const k = 1 - Math.exp(-dt * 7);
    cam.x += (targetX - cam.x) * k;
    cam.y += (targetY - cam.y) * k;
  }

  function vignette(game) {
    const blaze = game ? game.run.blaze ?? 0 : 0;
    if (blaze > 0) {
      const warm = ctx.createRadialGradient(W * 0.66, H * 0.34, 40, W * 0.66, H * 0.34, W * 0.85);
      warm.addColorStop(0, `rgba(255, 218, 140, ${0.24 * blaze})`);
      warm.addColorStop(0.55, `rgba(255, 160, 80, ${0.12 * blaze})`);
      warm.addColorStop(1, 'rgba(255, 140, 70, 0)');
      ctx.fillStyle = warm;
      ctx.fillRect(0, 0, W, H);
    }
    const grad = ctx.createRadialGradient(W * 0.5, H * 0.46, H * 0.3, W * 0.5, H * 0.46, H * 0.92);
    grad.addColorStop(0, 'rgba(6, 3, 14, 0)');
    grad.addColorStop(1, `rgba(6, 3, 14, ${0.62 - blaze * 0.34})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  function draw(game, dt = 1 / 60) {
    age += dt;
    updateCamera(game, dt);
    drawSky(game);

    const built = buildList(game.world, game.relics);
    const water = game.run.tide;

    // Under the tide: submerged voxels and the lower half of every relic tower.
    for (const item of built.list) {
      if (item.kind === 'block') {
        if (item.y + 1 <= water + 0.01) drawBlock(item);
      } else if (item.kind === 'relic') {
        drawRelicShaft(game, game.relics[item.index], 0, water);
      }
    }

    drawTide(game);

    // Above the tide: dry voxels, the tower tops, the obelisk and the valley's little flora.
    for (const item of built.list) {
      if (item.kind === 'block') {
        if (item.y + 1 > water + 0.01) drawBlock(item);
      } else if (item.kind === 'flora') {
        drawFlora(game, item);
      } else if (item.kind === 'relic') {
        drawRelicShaft(game, game.relics[item.index], 1, water);
      } else if (item.kind === 'obelisk') {
        drawObelisk(game);
      }
    }

    for (const g of built.glows) {
      const b = BLOCKS[g.id];
      const p = project(g.x + 0.5, g.y + 1, g.z + 0.5);
      drawGlow(ctx, p.x, p.y, 34, b.glows, 0.34 + 0.08 * Math.sin(age * 2 + g.x));
    }

    for (const relic of game.relics) drawRelicCrown(game, relic);
    drawOrb();
    drawBeams(game);
    drawPieces(game);
    drawPlayer(game);
    drawHover(game);
    game.fx.draw(ctx, project);

    vignette(game);
  }

  /** The valley column under a point of the stage, front-most first. */
  function pick(world, mx, my) {
    for (const col of COLUMNS) {
      const top = world.topY(col.x, col.z);
      const cx = (col.x - col.z) * HW + cam.x;
      const cy = (col.x + col.z + 1) * HH - top * BH + cam.y;
      const dx = Math.abs(mx - cx) / TOP_FACE.w;
      const dy = Math.abs(my - cy) / TOP_FACE.h;
      if (dx + dy <= 1) return { x: col.x, z: col.z };
    }
    return null;
  }

  return { draw, pick, camera: cam, project };
}
