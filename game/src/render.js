// The painter. One 1280x720 isometric canvas: sky and sun-arc, cast voxel shadows, four micro-textured
// biomes, reflective crystal pools and falls, then the light — shrines, the Grand Sunspire, mirrors,
// splitters, convergers and the ruby/emerald/sapphire/gold beam network — and the walker.
import {
  AIR, BEAM_Y, BLOCKS, CRYSTAL, ISO, OBSIDIAN, POOL, PRISM_ORE, SANDSTONE, SUNLINE, SUNSPIRE,
  SUN_PHASES, VIEW, WORLD,
} from './config.js';
import { hash3 } from './random.js';

const W = VIEW.width;
const H = VIEW.height;
const HW = ISO.tileW / 2;
const HH = ISO.tileH / 2;
const BH = ISO.blockH;
const SIZE = WORLD.size;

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

const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

function mix(a, b, f) {
  const ca = rgb(a);
  const cb = rgb(b);
  const out = ca.map((v, i) => Math.round(v + (cb[i] - v) * f));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const hashNoise = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// ---------------------------------------------------------------- sun and sky

/** Interpolate the four sun presets into one live sky/elevation state. */
function sunInfo(t) {
  const i = Math.min(SUN_PHASES.length - 2, Math.max(0, Math.floor(t)));
  const f = Math.max(0, Math.min(1, t - i));
  const a = SUN_PHASES[i];
  const b = SUN_PHASES[i + 1];
  const angle = t * Math.PI * 0.5;
  return {
    colors: a.sky.map((c, k) => mix(c, b.sky[k], f)),
    sun: mix(a.sun, b.sun, f),
    water: mix(a.water, b.water, f),
    haze: f < 0.5 ? a.haze : b.haze,
    elev: a.elev + (b.elev - a.elev) * f,
    light: Math.round(t) % 4,
    lx: -Math.cos(angle),
    lz: -Math.sin(angle),
    sx: Math.cos(angle),
    sz: Math.sin(angle),
    name: Math.round(t) % 4 === Math.round(t) % 4 ? SUN_PHASES[Math.round(t) % 4].name : a.name,
  };
}

const SUN_ARC = [[0.16, 0.55], [0.52, 0.16], [0.78, 0.42], [0.9, 0.58]];
const SUN_POS = (t) => {
  const i = Math.min(2, Math.floor(t));
  const f = Math.max(0, Math.min(1, t - i));
  return { x: W * (SUN_ARC[i][0] + (SUN_ARC[i + 1][0] - SUN_ARC[i][0]) * f), y: H * (SUN_ARC[i][1] + (SUN_ARC[i + 1][1] - SUN_ARC[i][1]) * f) };
};

const RIDGES = [0, 1].map((layer) => {
  const points = [];
  const across = 28;
  for (let i = 0; i <= across; i += 1) {
    const t = i / across;
    const bump = layer === 0 ? 44 + hashNoise(i * 3.1 + 2) * 54 : 24 + hashNoise(i * 4.7 + 11) * 40;
    points.push({ x: -40 + t * (W + 80), y: H * (layer === 0 ? 0.63 : 0.72) - bump });
  }
  points.push({ x: W + 40, y: H }, { x: -40, y: H });
  return points;
});

const MOTES = Array.from({ length: 64 }, (_, i) => ({
  x: hashNoise(i * 1.7) * W,
  y: hashNoise(i * 4.3 + 9) * H * 0.78,
  size: 1 + hashNoise(i * 8.1) * 2.2,
  speed: 0.1 + hashNoise(i * 2.3) * 0.32,
  drift: hashNoise(i * 5.9) * Math.PI * 2,
}));

const STARS = Array.from({ length: 40 }, (_, i) => ({
  x: hashNoise(i * 3.3 + 1) * W,
  y: hashNoise(i * 7.1 + 5) * H * 0.34,
  r: 0.7 + hashNoise(i * 2.2) * 1.3,
  p: hashNoise(i * 5.5) * 6.28,
}));

// ---------------------------------------------------------------- pixel-art face atlas

const STYLE = { 1: 'moss', 2: 'mottle', 3: 'strata', 4: 'crystal', 5: 'ore', 6: 'strata', 7: 'strata', 8: 'strata', 9: 'moss', 10: 'strata', 11: 'moss' };
const FACE_LIGHT = { top: 1, right: 0.82, left: 0.64 };

const topPath = (g) => {
  g.beginPath();
  g.moveTo(ISO.tileW / 2, 0);
  g.lineTo(ISO.tileW, HH);
  g.lineTo(ISO.tileW / 2, ISO.tileH);
  g.lineTo(0, HH);
  g.closePath();
};
const rightPath = (g) => {
  g.beginPath();
  g.moveTo(HW, 0);
  g.lineTo(0, HH);
  g.lineTo(0, HH + BH);
  g.lineTo(HW, BH);
  g.closePath();
};
const leftPath = (g) => {
  g.beginPath();
  g.moveTo(HW, HH);
  g.lineTo(0, 0);
  g.lineTo(0, BH);
  g.lineTo(HW, HH + BH);
  g.closePath();
};

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pickTone(style, tones, gx, gy, r) {
  const [dark, base, light, bright] = tones;
  if (style === 'strata') {
    const band = (gy + (gx >> 3)) % 6;
    if (band === 0) return dark;
    if (band === 1 && r() < 0.5) return light;
    if (r() < 0.13) return light;
    if (r() < 0.2) return bright;
    return base;
  }
  if (style === 'crystal') {
    if ((gx + gy) % 7 === 0) return bright;
    if (r() < 0.22) return light;
    if (r() < 0.42) return dark;
    return base;
  }
  if (style === 'ore') {
    if (r() < 0.09) return bright;
    if (r() < 0.22) return light;
    if (r() < 0.4) return dark;
    return base;
  }
  if (style === 'moss') {
    if (r() < 0.12) return bright;
    if (r() < 0.4) return light;
    if (r() < 0.56) return dark;
    return base;
  }
  if (r() < 0.1) return bright;
  if (r() < 0.36) return light;
  if (r() < 0.52) return dark;
  return base;
}

/** One crisp 2px-pixel face texture, shaded for its side of the voxel. */
function makeFace(id, face, variant) {
  const block = BLOCKS[id];
  const tones = block.tones;
  const top = face === 'top';
  const cv = document.createElement('canvas');
  cv.width = top ? ISO.tileW : HW;
  cv.height = top ? ISO.tileH : HH + BH;
  const g = cv.getContext('2d');
  const style = STYLE[id] ?? 'mottle';
  const rand = rng(hash3(id * 17 + variant * 7, face.length * 31, variant + 3));
  const lit = tones.map((tone) => shade(tone, FACE_LIGHT[face]));
  g.save();
  (top ? topPath : face === 'right' ? rightPath : leftPath)(g);
  g.clip();
  for (let gy = 0; gy < cv.height; gy += 2) {
    for (let gx = 0; gx < cv.width; gx += 2) {
      g.fillStyle = pickTone(style, lit, gx >> 1, gy >> 1, rand);
      g.fillRect(gx, gy, 2, 2);
    }
  }
  g.restore();

  g.strokeStyle = 'rgba(6, 4, 16, 0.22)';
  g.lineWidth = 1;
  (top ? topPath : face === 'right' ? rightPath : leftPath)(g);
  g.stroke();
  if (top) {
    g.strokeStyle = 'rgba(255, 246, 214, 0.14)';
    g.beginPath();
    g.moveTo(ISO.tileW / 2, 0);
    g.lineTo(0, HH);
    g.moveTo(ISO.tileW / 2, 0);
    g.lineTo(ISO.tileW, HH);
    g.stroke();
  }
  return cv;
}

function makeShadeFace(face) {
  const top = face === 'top';
  const cv = document.createElement('canvas');
  cv.width = top ? ISO.tileW : HW;
  cv.height = top ? ISO.tileH : HH + BH;
  const g = cv.getContext('2d');
  g.fillStyle = '#070411';
  (top ? topPath : face === 'right' ? rightPath : leftPath)(g);
  g.fill();
  return cv;
}

function buildAtlas() {
  const atlas = [];
  for (const block of BLOCKS) {
    if (!block.tones) {
      atlas.push(null);
      continue;
    }
    const set = { top: [], right: [], left: [] };
    for (const face of ['top', 'right', 'left']) {
      for (let v = 0; v < 3; v += 1) set[face].push(makeFace(block.id, face, v));
    }
    atlas.push(set);
  }
  return atlas;
}

// ---------------------------------------------------------------- renderer

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const cam = { x: W / 2, y: H * 0.55 };
  let age = 0;
  let atlas = null;
  let cache = { rev: -1, list: [], glows: [], falls: [] };
  let shadow = { key: '', field: new Float32Array(SIZE * SIZE) };
  const glowCache = new Map();

  ctx.imageSmoothingEnabled = false;

  const project = (x, y, z) => ({
    x: (x - z) * HW + cam.x,
    y: (x + z) * HH - y * BH + cam.y,
  });
  const centerX = (x, z) => (x - z) * HW + cam.x;
  const screenY = (x, y, z) => (x + z) * HH - y * BH + cam.y;

  function glowSprite(color) {
    let sprite = glowCache.get(color);
    if (sprite) return sprite;
    sprite = document.createElement('canvas');
    sprite.width = 64;
    sprite.height = 64;
    const g = sprite.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, rgba(color, 0.95));
    grad.addColorStop(0.35, rgba(color, 0.42));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    glowCache.set(color, sprite);
    return sprite;
  }

  function drawGlow(x, y, radius, color, alpha = 1) {
    if (alpha <= 0) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(glowSprite(color), x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = 1;
  }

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

  /** The Valley Awakened aurora: prism curtains spilling over the lit valley itself. */
  function drawFinaleAurora(blaze) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const ribbons = [['#ff6f96', 0], ['#5cf2a4', 1], ['#6fb6ff', 2]];
    for (const [color, k] of ribbons) {
      for (let band = 0; band < 2; band += 1) {
        ctx.beginPath();
        for (let i = 0; i <= 48; i += 1) {
          const t = i / 48;
          const x = t * W;
          const y = H * (0.015 + k * 0.045) + Math.sin(t * 6.4 + age * 0.42 + k * 2.1 + band) * 32 + t * 150;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = rgba(color, (0.1 + band * 0.07) * blaze);
        ctx.lineWidth = 52 - band * 26;
        ctx.lineCap = 'round';
        ctx.shadowColor = rgba(color, 0.55 * blaze);
        ctx.shadowBlur = 30;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawSky(game, sun) {
    const blaze = game ? game.run.blaze ?? 0 : 0;
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sun.colors.forEach((color, i) => sky.addColorStop(i / (sun.colors.length - 1), color));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    const pos = SUN_POS(game ? game.run.sunT : 2);
    const low = 1 - Math.min(1, sun.elev * 1.4);

    // Stars in the deep dawn / sunset sky.
    if (low > 0.2) {
      for (const star of STARS) {
        ctx.fillStyle = `rgba(255, 246, 220, ${(low * 0.5) * (0.4 + 0.6 * Math.sin(age * 0.8 + star.p))})`;
        ctx.fillRect(star.x, star.y, star.r, star.r);
      }
    }

    // The sun's halo and disc sit on its arc; the sky warms around it.
    const halo = ctx.createRadialGradient(pos.x, pos.y, 6, pos.x, pos.y, 560);
    halo.addColorStop(0, rgba(sun.sun, 0.55 + blaze * 0.18));
    halo.addColorStop(0.22, rgba(sun.sun, 0.2));
    halo.addColorStop(0.62, `rgba(${sun.haze},0.1)`);
    halo.addColorStop(1, `rgba(${sun.haze},0)`);
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(age * 0.01);
    ctx.strokeStyle = rgba(sun.sun, 0.16);
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      const inner = 76;
      const outer = (140 + 24 * Math.sin(age * 0.5 + i)) * (1.2 - sun.elev * 0.3);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner * 0.8);
      ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer * 0.8);
      ctx.stroke();
    }
    ctx.restore();

    const disc = ctx.createRadialGradient(pos.x, pos.y, 3, pos.x, pos.y, 72);
    disc.addColorStop(0, '#ffffff');
    disc.addColorStop(0.4, sun.sun);
    disc.addColorStop(0.72, rgba(sun.sun, 0.55));
    disc.addColorStop(1, rgba(sun.sun, 0));
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffdf2';
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 26, 0, Math.PI * 2);
    ctx.fill();

    // A warm horizon haze.
    const haze = ctx.createLinearGradient(0, H * 0.44, 0, H * 0.84);
    haze.addColorStop(0, `rgba(${sun.haze},0)`);
    haze.addColorStop(0.62, `rgba(${sun.haze},${0.12 + blaze * 0.1})`);
    haze.addColorStop(1, `rgba(${sun.haze},0)`);
    ctx.fillStyle = haze;
    ctx.fillRect(0, H * 0.44, W, H * 0.4);

    // The dusk ridges that frame the valley.
    RIDGES.forEach((points, layer) => {
      ctx.fillStyle = layer === 0 ? 'rgba(22, 15, 38, 0.72)' : 'rgba(11, 8, 22, 0.86)';
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (const p of points) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.fill();
    });

    // Prism aurora: three ribbons of ruby, emerald and sapphire once the valley wakes.
    if (blaze > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const ribbons = [['#ff5470', 0], ['#4ee08a', 1], ['#5aa8ff', 2]];
      for (const [color, k] of ribbons) {
        for (let band = 0; band < 2; band += 1) {
          ctx.beginPath();
          for (let i = 0; i <= 32; i += 1) {
            const t = i / 32;
            const x = t * W;
            const y = H * (0.1 + k * 0.04) + Math.sin(t * 5.2 + age * 0.32 + k * 1.7 + band) * 30 + t * 40;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = rgba(color, (0.3 + band * 0.18) * blaze);
          ctx.lineWidth = 68 - band * 30;
          ctx.lineCap = 'round';
          ctx.shadowColor = rgba(color, 0.7 * blaze);
          ctx.shadowBlur = 26;
          ctx.stroke();
        }
      }
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    // Sunlit dust motes drifting through the whole sky.
    for (const mote of MOTES) {
      const x = (mote.x + age * mote.speed * 16) % W;
      const y = mote.y + Math.sin(age * mote.speed + mote.drift) * 12;
      ctx.globalAlpha = 0.16 + 0.4 * (0.5 + 0.5 * Math.sin(age * 0.7 + mote.drift));
      ctx.fillStyle = sun.sun;
      ctx.fillRect(x, y, mote.size, mote.size);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- shadows

  /** A field of 0..1 shade per column: tall neighbours throw long shadows along the sun's light. */
  function updateShadow(world, sun) {
    const key = `${world.rev}:${Math.round(sun.elev * 40)}:${Math.round(Math.atan2(sun.sz, sun.sx) * 18)}`;
    if (shadow.key === key) return;
    const field = shadow.field;
    field.fill(0);
    const steps = Math.max(2, Math.min(13, Math.round(2.2 / Math.max(0.1, sun.elev)) + 2));
    const slope = Math.max(0.1, sun.elev) * 1.05;
    const idx = (x, z) => x + z * SIZE;
    for (let z = 0; z < SIZE; z += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const h = world.topY(x, z);
        if (h < 1) continue;
        let value = 0;
        for (let s = 1; s <= steps; s += 1) {
          const sx = Math.round(x + sun.sx * s);
          const sz = Math.round(z + sun.sz * s);
          if (sx < 0 || sz < 0 || sx >= SIZE || sz >= SIZE) break;
          const diff = world.topY(sx, sz) - h;
          if (diff > s * slope + 1.4) {
            value = 1;
            break;
          }
          if (diff > s * slope) value = Math.max(value, 0.6);
        }
        field[idx(x, z)] = value;
      }
    }
    shadow = { key, field };
  }

  // ---------------------------------------------------------------- terrain

  function tile(id, x, z) {
    const v = hash3(x, id, z) % 3;
    return atlas[id][v];
  }

  function buildList(world, shrines) {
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
          list.push({ kind: 'block', x, y, z, id, top, right, left, depth: (x + z) * 1000 + y });
          if ((id === CRYSTAL || id === PRISM_ORE || id === POOL) && top) glows.push({ x, y, z, id });
        }
      }
    }
    // Little biome flourishes: moss tufts and goldflowers, dry sandstone tufts, pool crystals.
    for (let z = 0; z < SIZE; z += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const h = hash3(x, 1, z);
        const gy = world.topY(x, z);
        if (gy < 1) continue;
        const top = world.topBlock(x, z);
        if (top === POOL || top === OBSIDIAN || top === SANDSTONE) {
          if (top === OBSIDIAN || h % 11 !== 0) continue;
        } else if (h % 7 !== 0) continue;
        if (shrines.some((s) => Math.abs(s.x - x) <= 1 && Math.abs(s.z - z) <= 1)) continue;
        if (Math.abs(SUNSPIRE.x - x) <= 1 && Math.abs(SUNSPIRE.z - z) <= 1) continue;
        list.push({ kind: 'flora', x, z, gy, variant: h % 3, top, depth: (x + z) * 1000 + gy + 0.5 });
      }
    }
    shrines.forEach((shrine, index) => {
      list.push({ kind: 'shrine', index, x: shrine.x, z: shrine.z, depth: (shrine.x + shrine.z) * 1000 + 990 });
    });
    list.push({ kind: 'sunspire', x: SUNSPIRE.x, z: SUNSPIRE.z, depth: (SUNSPIRE.x + SUNSPIRE.z) * 1000 + 985 });
    list.sort((a, b) => a.depth - b.depth);

    const falls = [];
    for (let z = 21; z < SIZE - 1; z += 1) {
      for (let x = 21; x < SIZE - 1; x += 1) {
        const h = world.topY(x, z);
        if (h < 4) continue;
        if (h - world.topY(x + 1, z) >= 2) falls.push({ x, z, h, n: world.topY(x + 1, z), side: 'x' });
        if (h - world.topY(x, z + 1) >= 2) falls.push({ x, z, h, n: world.topY(x, z + 1), side: 'z' });
      }
    }
    cache = { rev: world.rev, list, glows, falls: falls.slice(0, 9) };
    return cache;
  }

  function poolTop(b, sun) {
    const cx = (b.x - b.z) * HW + cam.x;
    const cy = (b.x + b.z) * HH - (b.y + 1) * BH + cam.y;
    const grad = ctx.createLinearGradient(0, cy, 0, cy + HH * 2);
    grad.addColorStop(0, mix(sun.water, '#e8ffff', 0.28));
    grad.addColorStop(0.5, mix(sun.water, '#1d5d78', 0.62));
    grad.addColorStop(1, '#123a52');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + HW, cy + HH);
    ctx.lineTo(cx, cy + HH * 2);
    ctx.lineTo(cx - HW, cy + HH);
    ctx.closePath();
    ctx.fill();

    // A sun glint sliding across the water, plus a few travelling ripples.
    if (hash3(b.x, 3, b.z) % 2 === 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const gx = cx + sun.sx * 12;
      const gy = cy + HH + sun.sz * 10;
      ctx.globalAlpha = 0.18 + 0.1 * Math.sin(age * 1.4 + b.x);
      ctx.strokeStyle = sun.water;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 16, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(gx, gy, 8, 2.4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (let i = 0; i < 2; i += 1) {
      const t = (age * 0.35 + i * 0.5 + hashNoise(b.x + b.z)) % 1;
      const rx = cx + (t - 0.5) * HW * 1.3;
      const ry = cy + HH + Math.sin(t * 5 + b.x) * HH * 0.5;
      ctx.strokeStyle = `rgba(220, 255, 255, ${0.28 * Math.sin(t * Math.PI)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 9, 3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawBlock(b, sun) {
    const set = atlas[b.id];
    if (!set) return;
    const v = hash3(b.x, b.y, b.z) % 3;
    const cx = Math.round((b.x - b.z) * HW + cam.x);
    const cy = Math.round((b.x + b.z) * HH - (b.y + 1) * BH + cam.y);
    const shadeHere = shadow.field[b.x + b.z * SIZE] * 0.44;

    if (b.top) {
      if (b.id === POOL) poolTop(b, sun);
      else ctx.drawImage(set.top[v], cx - HW, cy);
    }
    if (b.right) ctx.drawImage(set.right[v], cx, cy + HH);
    if (b.left) ctx.drawImage(set.left[v], cx - HW, cy + HH);

    if (shadeHere > 0.02) {
      ctx.globalAlpha = shadeHere;
      if (b.top) ctx.drawImage(SHADE.top, cx - HW, cy);
      if (b.right) ctx.drawImage(SHADE.right, cx, cy + HH);
      if (b.left) ctx.drawImage(SHADE.left, cx - HW, cy + HH);
      ctx.globalAlpha = 1;
    }
  }

  let SHADE = null;

  function drawFalls(world, sun) {
    for (const fall of cache.falls) {
      const drop = Math.max(1, fall.h - fall.n) * BH;
      const a = fall.side === 'x' ? project(fall.x + 1, fall.h, fall.z) : project(fall.x, fall.h, fall.z + 1);
      const b = fall.side === 'x' ? project(fall.x + 1, fall.h, fall.z + 1) : project(fall.x + 1, fall.h, fall.z + 1);
      const grad = ctx.createLinearGradient(0, a.y, 0, a.y + drop);
      grad.addColorStop(0, 'rgba(228, 255, 255, 0.85)');
      grad.addColorStop(0.4, rgba(sun.water, 0.55));
      grad.addColorStop(1, 'rgba(157, 242, 233, 0.16)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x, b.y + drop);
      ctx.lineTo(a.x, a.y + drop);
      ctx.closePath();
      ctx.fill();
      for (let i = 0; i < 3; i += 1) {
        const t = ((age * 0.7 + i * 0.33 + hashNoise(fall.x + fall.z)) % 1);
        const x = a.x + (b.x - a.x) * (0.2 + i * 0.3);
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.4 * (1 - t)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, a.y + (b.y - a.y) * (0.2 + i * 0.3) + t * drop);
        ctx.lineTo(x, a.y + (b.y - a.y) * (0.2 + i * 0.3) + t * drop + 10);
        ctx.stroke();
      }
      drawGlow(a.x, a.y + drop, 22, '#bffaff', 0.22);
    }
  }

  // ---------------------------------------------------------------- structures

  function drawShrineTower(game, shrine) {
    const ground = game.world.topY(shrine.x, shrine.z);
    const cx = shrine.x + 0.5;
    const cz = shrine.z + 0.5;
    const lit = shrine.lit;
    const drowned = shrine.drowned;
    const tint = lit ? { top: '#fff3c2', right: '#e6b45c', left: '#b37f2f' } : drowned ? { top: '#5a4a86', right: '#3f3266', left: '#2a2148' } : { top: '#c6d1e6', right: '#95a1ba', left: '#6d7893' };

    const shadowPos = project(cx, ground + 0.03, cz);
    ctx.fillStyle = 'rgba(5, 2, 12, 0.34)';
    ctx.beginPath();
    ctx.ellipse(shadowPos.x, shadowPos.y, 19, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    if (lit) {
      const top = project(cx, SUNLINE + 7, cz);
      const beam = ctx.createLinearGradient(0, top.y, 0, shadowPos.y);
      beam.addColorStop(0, 'rgba(255, 226, 140, 0)');
      beam.addColorStop(0.6, 'rgba(255, 214, 120, 0.16)');
      beam.addColorStop(1, 'rgba(255, 214, 120, 0.28)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(shadowPos.x - 4, top.y);
      ctx.lineTo(shadowPos.x + 4, top.y);
      ctx.lineTo(shadowPos.x + 15, shadowPos.y);
      ctx.lineTo(shadowPos.x - 15, shadowPos.y);
      ctx.closePath();
      ctx.fill();
    }

    box(cx, cz, 0.5, ground + 0.5, ground, { top: '#d8c48a', right: '#ac9660', left: '#7d6a3e' });
    box(cx, cz, 0.34, ground + 0.72, ground + 0.5, { top: '#ffe0a0', right: '#d8ad5c', left: '#a07d38' });
    box(cx, cz, 0.19, SUNLINE + 0.15, ground + 0.72, tint);
    for (const y of [ground + 1.5, SUNLINE - 2.4, SUNLINE - 0.5]) {
      if (y <= ground + 0.8) continue;
      box(cx, cz, 0.27, y + 0.085, y - 0.085, { top: '#ffe0a0', right: '#d8ad5c', left: '#a07d38' });
    }

    const apex = project(cx, SUNLINE + 1.85, cz);
    const nadir = project(cx, SUNLINE + 0.1, cz);
    const east = project(cx + 0.42, SUNLINE + 0.95, cz);
    const south = project(cx, SUNLINE + 0.95, cz + 0.42);
    const west = project(cx - 0.42, SUNLINE + 0.95, cz);
    const north = project(cx, SUNLINE + 0.95, cz - 0.42);
    const gem = lit ? ['#fff3c2', '#ffca63', '#e0a13e'] : drowned ? ['#3a2c5c', '#2a2044', '#1c1432'] : [shade(shrine.color, 1.25), shrine.color, shade(shrine.color, 0.7)];
    const faces = [[apex, east, north, gem[0]], [apex, north, west, gem[1]], [nadir, west, south, gem[2]], [nadir, south, east, gem[0]]];
    for (const [p1, p2, p3, color] of faces) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.closePath();
      ctx.fill();
    }

    const glowColor = lit ? '#ffd166' : shrine.color;
    drawGlow(apex.x, apex.y + 8, lit ? 84 : 42, glowColor, lit ? 0.7 : drowned ? 0.18 : 0.34);
    if (lit) {
      const pulse = 0.5 + 0.5 * Math.sin(age * 2.2 + shrine.x);
      ctx.save();
      ctx.translate(apex.x, apex.y + 10);
      ctx.globalCompositeOperation = 'lighter';
      for (let ring = 0; ring < 2; ring += 1) {
        const spin = age * (ring === 0 ? 0.7 : -0.45);
        const radius = (ring === 0 ? 26 : 38) + pulse * 4;
        ctx.strokeStyle = ring === 0 ? 'rgba(255, 233, 168, 0.7)' : rgba(shrine.color, 0.5);
        ctx.lineWidth = ring === 0 ? 1.7 : 1.2;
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
      for (let i = 0; i < 5; i += 1) {
        const a = age * 1.2 + (i / 5) * Math.PI * 2;
        const radius = 32 + Math.sin(age * 1.7 + i) * 4;
        drawGlow(Math.cos(a) * radius, Math.sin(a) * radius * 0.42, 5, '#fff3c2', 0.7);
      }
      ctx.restore();
    }
  }

  function drawSunspire(game) {
    const ground = game.world.topY(SUNSPIRE.x, SUNSPIRE.z);
    const cx = SUNSPIRE.x + 0.5;
    const cz = SUNSPIRE.z + 0.5;
    const lit = game.sunspire.lit;
    const pos = project(cx, ground, cz);
    ctx.fillStyle = 'rgba(5, 2, 12, 0.4)';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, 50, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    drawGlow(pos.x, project(cx, 9, cz).y, 160, lit ? '#ffd166' : '#8f7bff', lit ? 0.34 : 0.16);

    const dark = { top: '#a99bc9', right: '#7d6da3', left: '#544678' };
    const light = { top: '#e3d8f5', right: '#b3a4d2', left: '#8272aa' };
    const gold = { top: '#ffe9a8', right: '#d8ad5c', left: '#a07d38' };
    box(cx, cz, 1.25, ground + 0.8, ground, dark);
    box(cx, cz, 1.0, ground + 2.2, ground + 0.8, dark);
    box(cx, cz, 0.7, ground + 5.6, ground + 2.2, light);
    box(cx, cz, 0.46, 11.2, ground + 5.6, light);
    box(cx, cz, 0.3, 14.6, 12.4, light);
    for (const y of [ground + 2.2, ground + 5.6, 11.2, 12.4]) {
      box(cx, cz, 0.74, y + 0.1, y - 0.1, gold);
    }
    const sit = project(cx, 15.2, cz);
    drawGlow(sit.x, sit.y, lit ? 150 : 74, lit ? '#ffe9a8' : '#b8a8ff', lit ? 0.8 : 0.4);
    drawGlow(sit.x, sit.y, lit ? 48 : 26, '#fff6dc', lit ? 1 : 0.7);
    const r = 13;
    ctx.save();
    ctx.translate(sit.x, sit.y);
    ctx.rotate(age * 0.35);
    ctx.fillStyle = lit ? '#fff3c2' : '#e7ddff';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.7);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r * 1.7);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = lit ? '#ffca63' : '#9f8fdc';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.7);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Rings orbit the crystal, and a lit spire lifts a golden column into the aurora.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let ring = 0; ring < 2; ring += 1) {
      const radius = (ring === 0 ? 34 : 50) + Math.sin(age * 1.6 + ring) * 4;
      ctx.strokeStyle = lit ? 'rgba(255, 226, 150, 0.6)' : 'rgba(180, 160, 255, 0.34)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(sit.x, sit.y, radius, radius * 0.34, age * (ring === 0 ? 0.4 : -0.24), 0, Math.PI * 2);
      ctx.stroke();
    }
    if (lit) {
      const pillar = ctx.createLinearGradient(0, 0, 0, sit.y);
      pillar.addColorStop(0, 'rgba(255, 233, 168, 0)');
      pillar.addColorStop(0.7, 'rgba(255, 220, 140, 0.2)');
      pillar.addColorStop(1, 'rgba(255, 246, 214, 0.5)');
      ctx.fillStyle = pillar;
      ctx.beginPath();
      ctx.moveTo(sit.x - 30, 0);
      ctx.lineTo(sit.x + 30, 0);
      ctx.lineTo(sit.x + 7, sit.y);
      ctx.lineTo(sit.x - 7, sit.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- pieces

  function mirrorCorners(x, z, rot) {
    const cx = x + 0.5;
    const cz = z + 0.5;
    const s = 0.6 * 0.7071;
    if (rot === 0) return [{ x: cx - s, z: cz - s }, { x: cx + s, z: cz + s }];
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
    ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.lineTo(pc.x, pc.y); ctx.lineTo(pd.x, pd.y);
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
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.lineTo(pc.x, pc.y); ctx.lineTo(pd.x, pd.y);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.75)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y - 2);
    ctx.lineTo(pb.x, pb.y - 2);
    ctx.stroke();
    if (alpha === 1) drawGlow((pa.x + pb.x) / 2, (pa.y + pb.y) / 2, 38, '#8ff5ff', 0.45);
    ctx.globalAlpha = 1;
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
      [apex, east, south, '#ffca63'], [apex, south, west, '#ff8fd6'], [apex, west, north, '#8ff5ff'],
      [apex, north, east, '#ffe9a8'], [base, east, south, '#b06ad6'], [base, south, west, '#7a52c8'],
      [base, west, north, '#4a8fb0'],
    ];
    for (const [p1, p2, p3, color] of facets) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y);
      ctx.closePath();
      ctx.fill();
    }
    if (alpha === 1) drawGlow(base.x, base.y, 30, '#ff8fd6', 0.45);
    ctx.globalAlpha = 1;
  }

  function drawConverger(x, z, piece, alpha = 1) {
    const cx = x + 0.5;
    const cz = z + 0.5;
    const base = project(cx, SUNLINE - 0.1, cz);
    const center = project(cx, SUNLINE + 0.75, cz);
    const charged = piece?.charged;
    const colors = piece?.colors ?? new Set();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = charged ? '#ffe9a8' : 'rgba(210, 196, 255, 0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, 15, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.4)';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(center.x, center.y + 7);
    ctx.stroke();

    drawGlow(center.x, center.y, charged ? 66 : 34, charged ? '#ffe9a8' : '#8f7bff', charged ? 0.75 : 0.35);
    // Three coloured receivers on a slowly turning ring.
    for (let i = 0; i < 3; i += 1) {
      const key = ['r', 'g', 'b'][i];
      const on = charged || colors.has(key);
      const a = age * 0.7 + (i / 3) * Math.PI * 2 + Math.PI / 2;
      const px = center.x + Math.cos(a) * 20;
      const py = center.y + Math.sin(a) * 8;
      ctx.fillStyle = on ? ['#ff5470', '#4ee08a', '#5aa8ff'][i] : 'rgba(120, 110, 150, 0.55)';
      ctx.beginPath();
      ctx.arc(px, py, on ? 3.2 : 2.2, 0, Math.PI * 2);
      ctx.fill();
      if (on) drawGlow(px, py, 11, ['#ff5470', '#4ee08a', '#5aa8ff'][i], 0.55);
    }
    // The core: a prismatic ring that turns gold once all three colours are caught.
    ctx.strokeStyle = charged ? '#fff3c2' : 'rgba(230, 220, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(center.x, center.y, 7.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = charged ? '#fff6dc' : '#d8ccff';
    ctx.beginPath();
    ctx.moveTo(center.x, center.y - 7);
    ctx.lineTo(center.x + 5, center.y);
    ctx.lineTo(center.x, center.y + 7);
    ctx.lineTo(center.x - 5, center.y);
    ctx.closePath();
    ctx.fill();
    if (charged) {
      const pulse = 0.5 + 0.5 * Math.sin(age * 4);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(center.x, center.y, 44 + pulse * 10, '#ffe9a8', 0.5);
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2 + age * 0.3;
        const ex = center.x + Math.cos(a) * 40;
        const ey = center.y + Math.sin(a) * 17;
        ctx.strokeStyle = rgba('#ffe9a8', 0.5);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(center.x + Math.cos(a) * 9, center.y + Math.sin(a) * 4);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawTether(x, z, game, alpha = 0.28, color = '#ffca63') {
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
    ctx.ellipse(a.x, a.y, HW * 0.3, HH * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawPieces(game) {
    for (const [key, piece] of game.pieces) {
      const [x, z] = key.split(',').map(Number);
      drawTether(x, z, game, piece.kind === 'converger' && piece.charged ? 0.45 : 0.24, piece.kind === 'converger' ? '#ffe9a8' : '#8ff5ff');
      if (piece.kind === 'mirror') drawMirror(x, z, piece.rot);
      else if (piece.kind === 'prism') drawPrism(x, z);
      else drawConverger(x, z, piece);
    }
  }

  // ---------------------------------------------------------------- beams

  const BEAM_STYLE = {
    white: { core: '#fffdf2', mid: '#ffe6b8', halo: 'rgba(255, 214, 150, 0.3)', glow: '#fff3c2' },
    r: { core: '#ffd9e2', mid: '#ff5470', halo: 'rgba(255, 60, 100, 0.28)', glow: '#ff5470' },
    g: { core: '#dcffe9', mid: '#4ee08a', halo: 'rgba(40, 220, 110, 0.26)', glow: '#4ee08a' },
    b: { core: '#d9eaff', mid: '#5aa8ff', halo: 'rgba(60, 140, 255, 0.28)', glow: '#5aa8ff' },
    gold: { core: '#fffdf2', mid: '#ffd166', halo: 'rgba(255, 190, 60, 0.38)', glow: '#ffe9a8' },
  };

  function drawBeams(game) {
    const beams = game.beams();
    if (beams.segments.length === 0) return;
    const paths = beams.segments.map((s) => ({
      a: project(s.ax, BEAM_Y, s.az),
      b: project(s.bx, BEAM_Y, s.bz),
      style: BEAM_STYLE[s.color] ?? BEAM_STYLE.white,
      color: s.color,
      depth: s.depth ?? 0,
    }));

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const path of paths) {
      const width = path.color === 'gold' ? 1.25 : path.color === 'white' ? 1 : 0.85;
      const pulse = 0.82 + 0.18 * Math.sin(age * 2.6 + path.depth * 1.4);
      for (const layer of [
        { w: (path.color === 'gold' ? 30 : 20) * width, c: path.style.halo, a: 0.9 },
        { w: (path.color === 'gold' ? 13 : 8) * width, c: path.style.mid, a: pulse },
        { w: (path.color === 'gold' ? 4.4 : 2.6) * width, c: path.style.core, a: 1 },
      ]) {
        ctx.globalAlpha = layer.a;
        ctx.strokeStyle = layer.c;
        ctx.lineWidth = layer.w;
        ctx.beginPath();
        ctx.moveTo(path.a.x, path.a.y);
        ctx.lineTo(path.b.x, path.b.y);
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

      // Beam-impact sparkles at every junction and terminus.
      const twinkle = 0.5 + 0.5 * Math.sin(age * 4 + i * 1.9);
      const spot = i % 2 === 0 ? p.b : p.a;
      ctx.strokeStyle = rgba(p.style.glow, 0.5 + 0.4 * twinkle);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(spot.x - 4 - twinkle * 2, spot.y);
      ctx.lineTo(spot.x + 4 + twinkle * 2, spot.y);
      ctx.moveTo(spot.x, spot.y - 4 - twinkle * 2);
      ctx.lineTo(spot.x, spot.y + 4 + twinkle * 2);
      ctx.stroke();
      drawGlow(spot.x, spot.y, 7 + twinkle * 5, p.style.glow, 0.5);

      // Dust motes hanging in the beam.
      const count = Math.min(3, 1 + Math.floor(len / 90));
      for (let k = 0; k < count; k += 1) {
        const t = (age * 0.1 + k / count + i * 0.17) % 1;
        const nx = -dy / len;
        const ny = dx / len;
        const drift = Math.sin(age * 1.6 + i + k * 2.1) * 7;
        const px = p.a.x + dx * t + nx * drift;
        const py = p.a.y + dy * t + ny * drift;
        ctx.fillStyle = rgba(p.style.glow, 0.5 + 0.4 * Math.sin(age * 2 + k));
        ctx.fillRect(px, py, 1.7, 1.7);
      }
    }
    ctx.restore();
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
    grad.addColorStop(0, 'rgba(96, 62, 166, 0.78)');
    grad.addColorStop(0.4, 'rgba(39, 23, 88, 0.9)');
    grad.addColorStop(1, 'rgba(11, 6, 28, 0.94)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.clip();
    const sheen = ctx.createLinearGradient(0, corners[0].y, 0, corners[0].y + 130);
    sheen.addColorStop(0, 'rgba(176, 140, 255, 0.18)');
    sheen.addColorStop(1, 'rgba(120, 90, 220, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, corners[0].y, W, 140);
    for (let i = 0; i < 9; i += 1) {
      const z = i * 4.6;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(143, 123, 255, 0.28)' : 'rgba(196, 160, 255, 0.16)';
      ctx.lineWidth = i % 2 === 0 ? 2 : 1.2;
      ctx.beginPath();
      for (let s = 0; s <= 24; s += 1) {
        const x = s * 1.7;
        const p = project(x, level, z + Math.sin(x * 0.55 + age * 1.1 + i) * 0.9);
        if (s === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 26; i += 1) {
      const wave = (age * 0.5 + i * 1.7) % 6.28;
      const p = project((i * 5.9 + age * 1.4) % SIZE, level, (i * 9.7 + Math.sin(age * 0.5 + i) * 3 + SIZE) % SIZE);
      const shimmer = 0.5 + 0.5 * Math.sin(wave);
      ctx.fillStyle = `rgba(226, 210, 255, ${0.16 + shimmer * 0.34})`;
      ctx.fillRect(p.x, p.y, 2, 2);
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(180, 139, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(corners[3].x, corners[3].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.lineTo(corners[1].x, corners[1].y);
    ctx.stroke();
  }

  // ---------------------------------------------------------------- flora, player, hover

  function drawFlora(game, item) {
    if (game.run.tide > item.gy + 0.35) return;
    const p = project(item.x + 0.5, item.gy, item.z + 0.5);
    const sway = Math.sin(age * 1.6 + item.x * 0.9 + item.z * 0.6) * 1.6;
    ctx.globalAlpha = 0.92;
    if (item.top === SANDSTONE) {
      ctx.strokeStyle = '#b98a4a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo(p.x + sway, p.y - 6, p.x + sway * 1.6, p.y - 10);
      ctx.stroke();
    } else if (item.variant === 0) {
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
      drawGlow(p.x, p.y - 5, 15, '#8ff5ff', 0.5);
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

  function drawPlayer(game, sun) {
    const p = game.player.state;
    const ground = game.world.topY(Math.floor(p.x), Math.floor(p.z));
    const bob = p.moving ? Math.sin(p.bob) * 0.045 : Math.sin(age * 2) * 0.015;
    const foot = project(p.x, p.y + bob, p.z);
    const shadowAt = project(p.x, ground + 0.04, p.z);

    // The walker's own long cast shadow, thrown along the live sun direction.
    const len = Math.min(90, 22 / Math.max(0.12, sun.elev));
    ctx.save();
    ctx.translate(shadowAt.x, shadowAt.y);
    ctx.rotate(Math.atan2((sun.lx + sun.lz) * HH, (sun.lx - sun.lz) * HW));
    ctx.fillStyle = 'rgba(5, 2, 12, 0.3)';
    ctx.beginPath();
    ctx.ellipse(len * 0.3, 0, len * 0.55, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    boxAt(p, bob, 0.24, 1.42, 0.55, { top: '#6f5fd8', right: '#4a3f9c', left: '#332a70' });
    boxAt(p, bob, 0.26, 1.3, 1.12, { top: '#ffca63', right: '#d8a24a', left: '#a87c34' });
    boxAt(p, bob, 0.17, 1.92, 1.5, { top: '#ffe2bd', right: '#d8b08d', left: '#a98568' });
    ctx.strokeStyle = 'rgba(143, 245, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(foot.x + 11, foot.y - 6);
    ctx.lineTo(foot.x + 15, foot.y - 42);
    ctx.stroke();
    drawGlow(foot.x + 15, foot.y - 46, 16, '#8ff5ff', 0.8);
  }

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

  function diamond(x, z, y) {
    const cx = centerX(x + 0.5, z + 0.5);
    const cy = screenY(x + 0.5, y, z + 0.5);
    ctx.beginPath();
    ctx.moveTo(cx, cy - HH);
    ctx.lineTo(cx + HW, cy);
    ctx.lineTo(cx, cy + HH);
    ctx.lineTo(cx - HW, cy);
    ctx.closePath();
    return { cx, cy };
  }

  function drawHover(game) {
    const info = game.hoverInfo(game.run.hover);
    if (!info) return;
    const top = game.world.topY(info.x, info.z);
    const color = info.valid ? '#8ff5ff' : '#ff6f8a';
    const diamondAt = diamond(info.x, info.z, top);
    ctx.fillStyle = rgba(color, 0.12);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    if (info.valid) drawGlow(diamondAt.cx, diamondAt.cy, 28, color, 0.26);

    if (info.tool === 'mirror' || info.tool === 'prism' || info.tool === 'converger') {
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.15)';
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
      drawTether(info.x, info.z, game, 0.36, color);
      const pulse = 0.62 + 0.16 * Math.sin(age * 4);
      if (info.tool === 'mirror') drawMirror(info.x, info.z, game.run.mirrorRot, pulse, info.valid ? '#e6ffff' : '#ff9fb4');
      else if (info.tool === 'prism') drawPrism(info.x, info.z, pulse);
      else drawConverger(info.x, info.z, { charged: false, colors: new Set() }, pulse);
    } else if (info.tool === 'stone' && info.valid) {
      const ghost = diamond(info.x, info.z, top + 1);
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.4)';
      ctx.fillStyle = 'rgba(200, 206, 222, 0.25)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.stroke();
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

  function vignette(game, sun) {
    const blaze = game ? game.run.blaze ?? 0 : 0;
    const warm = ctx.createRadialGradient(W * 0.7, H * 0.28, 40, W * 0.7, H * 0.28, W * 0.9);
    warm.addColorStop(0, rgba(sun.sun, 0.12 + blaze * 0.12));
    warm.addColorStop(0.6, rgba(sun.sun, 0.03 + blaze * 0.04));
    warm.addColorStop(1, rgba(sun.sun, 0));
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, W, H);
    const grad = ctx.createRadialGradient(W * 0.5, H * 0.46, H * 0.3, W * 0.5, H * 0.46, H * 0.92);
    grad.addColorStop(0, 'rgba(6, 3, 14, 0)');
    grad.addColorStop(1, `rgba(6, 3, 14, ${0.6 - blaze * 0.32})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  function draw(game, dt = 1 / 60) {
    if (atlas === null) {
      atlas = buildAtlas();
      SHADE = { top: makeShadeFace('top'), right: makeShadeFace('right'), left: makeShadeFace('left') };
    }
    age += dt;
    updateCamera(game, dt);
    const sun = sunInfo(game.run.sunT);
    updateShadow(game.world, sun);
    drawSky(game, sun);

    const built = buildList(game.world, game.shrines);
    const water = game.run.tide;

    // Under the tide first, so the dark water really covers low ground.
    for (const item of built.list) {
      if (item.kind === 'block' && item.y + 1 <= water + 0.01) drawBlock(item, sun);
    }
    drawTide(game);

    for (const item of built.list) {
      if (item.kind === 'block') {
        if (item.y + 1 > water + 0.01) drawBlock(item, sun);
      } else if (item.kind === 'flora') {
        drawFlora(game, item);
      } else if (item.kind === 'shrine') {
        drawShrineTower(game, game.shrines[item.index]);
      } else if (item.kind === 'sunspire') {
        drawSunspire(game);
      }
    }

    drawFalls(game.world, sun);

    for (const g of built.glows) {
      const block = BLOCKS[g.id];
      const p = project(g.x + 0.5, g.y + 1, g.z + 0.5);
      const color = g.id === POOL ? sun.water : block.glows;
      drawGlow(p.x, p.y, g.id === POOL ? 18 : 34, color, (g.id === POOL ? 0.2 : 0.32) + 0.08 * Math.sin(age * 2 + g.x));
    }

    drawBeams(game);
    drawPieces(game);
    drawPlayer(game, sun);
    drawHover(game);
    game.fx.draw(ctx, project);
    vignette(game, sun);
    const blaze = game.run.blaze ?? 0;
    if (blaze > 0.4) drawFinaleAurora(blaze);
  }

  /** The valley column under a point of the stage, front-most first. */
  function pick(world, mx, my) {
    for (const col of COLUMNS) {
      const top = world.topY(col.x, col.z);
      const cx = (col.x - col.z) * HW + cam.x;
      const cy = (col.x + col.z + 1) * HH - top * BH + cam.y;
      const dx = Math.abs(mx - cx) / HW;
      const dy = Math.abs(my - cy) / HH;
      if (dx + dy <= 1) return { x: col.x, z: col.z };
    }
    return null;
  }

  return { draw, pick, camera: cam, project };
}
