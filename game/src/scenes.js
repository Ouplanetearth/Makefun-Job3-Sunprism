// The four staged scenes behind ?scene=1..4. Each builds real run state — the same generated valley,
// the same piece placement, the same beam tracer and charge rules — then stops, so a screenshot is a
// real frame of the game. 1: title over a golden-hour split. 2: dawn gameplay through a ruin gate.
// 3: sunset convergence on the pool shrine. 4: the Valley Awakened finale.
import { digYield } from './world.js';
import { MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

const GOLD = ['#ffe9a8', '#ffca63', '#ff9d3d', '#fff6dc'];
const SPECTRUM = ['#ff5470', '#4ee08a', '#5aa8ff', '#ffe9a8'];

/** The three-ray convergence that charges a converger and fires gold down the Sapphire Shrine. */
const SUNSET_OPTICS = [
  [30, 22, 'prism', 0],
  [33, 22, 'mirror', 1],
  [33, 26, 'mirror', 0],
  [27, 22, 'mirror', 0],
  [27, 26, 'mirror', 1],
  [30, 26, 'converger', 0],
];

function dig(game, x, z) {
  const id = game.world.digTop(x, z);
  if (!id) return;
  game.run.mined += 1;
  game.run.score += 6;
  for (const [name, amount] of Object.entries(digYield(id))) game.run.inventory[name] += amount;
  const palette = id === 4 ? ['#b8fbff', '#8ff5ff', '#e9ffff'] : id === 5 ? ['#ffc8ec', '#ff8fd6', '#fff0fb'] : ['#a06c46', '#8a5a39', '#c8cede'];
  game.fx.burst(x + 0.5, game.world.topY(x, z) + 0.2, z + 0.5, palette, 16, { speed: 2.4, life: 1.1, size: 4, gravity: 7, voxel: true });
}

function stand(game, x, z) {
  game.player.spawn(x, z);
  game.camera.snap = true;
}

function placeAll(game, list) {
  for (const [x, z, kind, rot] of list) game.placePiece(x, z, kind, rot);
}

/**
 * Stage scene `n` (1..4) on `game`, returning the HUD/overlay mode main should show. Any other
 * value stages the title.
 */
export function stageScene(n, game) {
  game.reset();
  const { run } = game;

  if (n === 1 || n === undefined) {
    // Golden Hour: the light sweeps east and three splitters fan white beams into RGB over the
    // sandstone cliffs, the sunspire plaza and the crystal pools.
    game.setSun(2);
    placeAll(game, [
      [24, 10, 'prism', 0],
      [26, 20, 'prism', 0],
      [26, 30, 'prism', 0],
      [26, 14, 'mirror', 1],
      [24, 18, 'mirror', 1],
    ]);
    run.mode = MODE_TITLE;
    run.end = null;
    run.blaze = 0.18;
    run.score = 0;
    game.setSurge(2);
    run.tide = 0.7;
    run.tideTarget = 0.7;
    run.nextSurge = 17.4;
    stand(game, 25, 24);
    run.selected = 4;
    run.hover = { x: 29, z: 24 };
    run.anim = 16;
    game.fx.clear();
    for (const relic of game.shrines) {
      if (relic.lit) game.fx.burst(relic.x + 0.5, 10.6, relic.z + 0.5, GOLD, 6, { speed: 1.2, life: 1.6, size: 3, gravity: 1.2 });
    }
    return MODE_TITLE;
  }

  run.mode = MODE_PLAY;

  if (n === 2) {
    // Dawn: white light crosses under the obsidian gate and is split beside it; mirrors throw the
    // three colours out across the ruins and the pools. The walker has just carved a step down.
    game.setSun(0);
    placeAll(game, [
      [11, 20, 'prism', 0],
      [11, 24, 'mirror', 1],
      [11, 16, 'mirror', 0],
      [7, 20, 'mirror', 0],
    ]);
    stand(game, 17, 24);
    dig(game, 18, 25);
    dig(game, 18, 25);
    dig(game, 19, 26);
    dig(game, 18, 26);
    dig(game, 16, 23);
    run.selected = 3;
    run.hover = { x: 12, z: 20 };
    run.score = 1640;
    run.mined = 13;
    run.placed = 4;
    run.mirrors = 3;
    run.maxChain = Math.max(3, run.maxChain);
    run.inventory.crystal = 3;
    run.inventory.prism = 1;
    game.setSurge(3);
    run.tide = 1.2;
    run.tideTarget = 1.2;
    run.nextSurge = 12.6;
    run.toast = { text: 'Prism splitter anchored — light divides', life: 2.6 };
    game.fx.texts.length = 0;
    game.fx.burst(11.5, 10.4, 20.5, SPECTRUM, 18, { speed: 2.2, life: 1.2, size: 3.6, gravity: 2.4 });
    for (const [dx, dy, dz] of [[18, 0.4, 25], [19, 0.7, 26], [16, 0.3, 23]]) {
      game.fx.burst(dx + 0.5, game.world.topY(dx, dz) + dy, dz + 0.5, ['#4a3f6c', '#8f7bff', '#31c0e0'], 5, { speed: 1.9, life: 1.3, size: 3.8, gravity: 6, voxel: true });
    }
    run.anim = 26;
    return MODE_PLAY;
  }

  if (n === 3) {
    // Sunset: the long-shadow hour. Ruby, emerald and sapphire ride mirrors into one converger,
    // which fires a Golden Superbeam that wakes the Sapphire Shrine in a bloom of light.
    game.setSun(3);
    placeAll(game, SUNSET_OPTICS);
    placeAll(game, [[10, 22, 'prism', 0], [8, 22, 'mirror', 0], [12, 22, 'mirror', 1]]);
    stand(game, 27, 25);
    run.selected = 3;
    run.hover = { x: 29, z: 26 };
    run.score = 5240;
    run.mined = 24;
    run.placed = 9;
    run.mirrors = 6;
    run.maxChain = Math.max(5, run.maxChain);
    run.inventory.prism = 2;
    run.inventory.crystal = 3;
    if (game.litCount() === 0) game.forceLit(1);
    run.tide = 2;
    run.tideTarget = 2;
    run.nextSurge = 8.4;
    run.toast = { text: 'Spectrum reforged — the Golden Superbeam fires', life: 3 };
    game.fx.texts.length = 0;
    for (const shrine of game.shrines) {
      if (shrine.lit) game.fx.burst(shrine.x + 0.5, 10.6, shrine.z + 0.5, [...GOLD, shrine.color], 22, { speed: 2.2, life: 1.8, size: 3.4, gravity: 1.6, up: 2.4 });
    }
    game.fx.ring(30.5, 10.5, 26.5, '#ffe9a8', 26, 1.8);
    run.anim = 40;
    return MODE_PLAY;
  }

  // Scene 4: the Valley Awakened. The sunset convergence stays live, all three shrines and the
  // Grand Sunspire are woken, and the prism sky aurora crowns the valley behind the stats card.
  game.setSun(3);
  placeAll(game, SUNSET_OPTICS);
  placeAll(game, [[10, 22, 'prism', 0], [8, 22, 'mirror', 0], [12, 22, 'mirror', 1]]);
  stand(game, 25, 26);
  game.forceLit(3);
  game.sunspire.lit = true;
  game.sunspire.glow = 1.2;
  run.selected = 4;
  run.hover = { x: 31, z: 24 };
  run.tide = 0;
  run.tideTarget = 0;
  run.nextSurge = 19;
  run.time = 128.6;
  run.mined = 38;
  run.placed = 12;
  run.mirrors = 7;
  run.convergers = 1;
  run.maxChain = Math.max(6, run.maxChain);
  run.maxTide = 3;
  run.blaze = 1;
  run.score = 9120;
  run.mode = MODE_WON;
  run.end = { won: true, shrines: 3, chain: run.maxChain, convergers: 1, mirrors: 7, tide: 3, sun: 'Sunset', mined: 38, placed: 12, time: 128.6, score: 9120 };
  run.toast = { text: 'Valley Awakened', life: 0 };
  game.fx.clear();
  for (const shrine of game.shrines) {
    game.fx.burst(shrine.x + 0.5, 11.4, shrine.z + 0.5, [...GOLD, shrine.color], 26, { speed: 2.6, life: 2.4, size: 3.6, gravity: 1.8, up: 3 });
  }
  game.fx.burst(20.5, 14.6, 20.5, [...GOLD, '#ff5470', '#4ee08a', '#5aa8ff'], 40, { speed: 3, life: 2.6, size: 4, gravity: 1.4, up: 3.4 });
  run.anim = 62;
  return MODE_WON;
}
