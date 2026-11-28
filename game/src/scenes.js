// The four staged scenes behind ?scene=1..4. Each one builds the real run state — the same world,
// the same piece placement and the same beam tracer — then stops, so the screenshot is a real frame
// of the game rather than a drawing. 1: title over a living valley. 2: digging and placing mirrors.
// 3: multi-beam refraction over a high tide. 4: the victory summary.
import { digYield } from './world.js';
import { MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

const GOLD = ['#ffe9a8', '#ffca63', '#ff9d3d', '#fff6dc'];

/** The intended chain: two prisms split the four obelisk beams, mirrors turn the branches into relics. */
const SOLUTION = [
  [17, 20, 'prism', 0],
  [24, 20, 'prism', 0],
  [17, 24, 'mirror', 1],
  [20, 16, 'mirror', 1],
  [20, 27, 'mirror', 0],
];

/** Dig a column for the staging, with the same resources and score a real click would give. */
function dig(game, x, z) {
  const id = game.world.digTop(x, z);
  if (!id) return;
  game.run.mined += 1;
  game.run.score += 6;
  for (const [name, amount] of Object.entries(digYield(id))) game.run.inventory[name] += amount;
  game.fx.burst(x + 0.5, game.world.topY(x, z) + 0.2, z + 0.5, ['#a06c46', '#8a5a39', '#c8cede'], 9, { speed: 1.5, life: 0.8 });
}

function stand(game, x, z) {
  game.player.spawn(x, z);
  game.camera.snap = true;
}

function placeAll(game, list) {
  for (const [x, z, kind, rot] of list) game.placePiece(x, z, kind, rot);
}

/**
 * Stage scene `n` (1..4) on `game`, returning the HUD/overlay mode main should show. Any other value
 * stages the title.
 */
export function stageScene(n, game) {
  game.reset();
  const { run } = game;

  if (n === 1 || n === undefined) {
    run.mode = MODE_TITLE;
    game.placePiece(24, 14, 'mirror', 1);
    placeAll(game, SOLUTION);
    game.setSurge(6);
    run.tide = 1.1;
    stand(game, 15.5, 25.5);
    run.hover = { x: 17, z: 23 };
    run.selected = 2;
    run.anim = 12;
    game.fx.clear();
    return MODE_TITLE;
  }

  run.mode = MODE_PLAY;

  if (n === 2) {
    stand(game, 13.8, 22.6);
    dig(game, 14, 23);
    dig(game, 14, 23);
    dig(game, 15, 23);
    dig(game, 15, 24);
    dig(game, 15, 24);
    dig(game, 14, 24);
    dig(game, 13, 23);
    placeAll(game, [[17, 20, 'prism', 0], [17, 24, 'mirror', 1]]);
    game.placePiece(21, 25, 'mirror', 0);
    game.torches.set('12,22', { x: 12, z: 22 });
    run.torches = 1;
    game.retrace();
    game.setSurge(3);
    run.tide = 1;
    run.nextSurge = 7.4;
    run.selected = 2;
    run.mirrorRot = 0;
    run.hover = { x: 16, z: 23 };
    run.score = 1180;
    run.mined = 11;
    run.placed = 3;
    run.inventory.crystal = 2;
    run.toast = { text: 'Mirror anchored to the sunline', life: 2.5 };
    game.fx.texts.length = 0;
    game.fx.burst(17.5, game.world.topY(17, 24) + 0.2, 24.5, ['#8ff5ff', '#fff6dc'], 10, { speed: 1.4, life: 0.9 });
    run.anim = 22;
    return MODE_PLAY;
  }

  if (n === 3) {
    // This mirror turns the east prism's north branch away before it reaches Last Light, so the
    // scene shows five relics burning and one still waiting on the sunline.
    game.placePiece(24, 14, 'mirror', 1);
    placeAll(game, SOLUTION);
    game.setSurge(11);
    run.tide = 6;
    run.nextSurge = 4.6;
    run.selected = 3;
    run.hover = { x: 22, z: 26 };
    run.score = 3480;
    run.mined = 26;
    run.placed = 6;
    run.inventory.prism = 1;
    run.toast = { text: 'Light divides — two more relics wake', life: 2.8 };
    stand(game, 19.5, 24.8);
    game.fx.texts.length = 0;
    for (const relic of game.relics) {
      if (relic.lit) game.fx.burst(relic.x + 0.5, 10.6, relic.z + 0.5, GOLD, 5, { speed: 1.1, life: 1.4, size: 3, gravity: 1.4 });
    }
    run.anim = 34;
    return MODE_PLAY;
  }

  // Scene 4: the victory summary over a valley that has just lit every relic.
  placeAll(game, SOLUTION);
  run.selected = 2;
  run.hover = { x: 18, z: 23 };
  stand(game, 20.5, 27.5);
  run.tide = 0;
  run.nextSurge = 12;
  run.time = 96.4;
  run.mined = 41;
  run.placed = 5;
  run.score = 6120;
  run.mode = MODE_WON;
  run.end = { won: true, relics: 6, mined: 41, placed: 5, time: 96.4, score: 6120 };
  run.toast = { text: 'Every Sun Relic blazes', life: 0 };
  run.anim = 50;
  return MODE_WON;
}

