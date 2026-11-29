// Boot and the one loop. The URL chooses the valley seed and, for screenshots, one of four staged
// scenes (?scene=1..4) that build real game state and set window.__shotReady. Otherwise the title
// card waits for Start; the loop feeds input (including the live sun arc) into the rules and the
// renderer.
import { SEED, VIEW } from './config.js';
import { createRandom } from './random.js';
import { createGame, MODE_LOST, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { createUi } from './ui.js';
import { stageScene } from './scenes.js';
import { sfxSelect, sfxStart, unlockAudio } from './audio.js';

const params = new URLSearchParams(window.location.search);
const sceneParam = params.get('scene');
const scene = sceneParam === null ? null : Number.parseInt(sceneParam, 10);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : SEED;

const stage = document.getElementById('stage');
const canvas = document.getElementById('game');
const game = createGame(createRandom(seed));
const renderer = createRenderer(canvas);
const ui = createUi();

/** Fit the fixed 1280x720 stage into the window, letterboxed and centred. */
function fit() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  stage.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fit);
fit();

if (scene !== null) {
  runScene(scene);
} else {
  runGame();
}

/** ?scene=N: stage the state, paint it a few times, and tell the screenshot hook it is ready. */
function runScene(n) {
  const mode = stageScene(n, game);
  ui.update(game);
  if (mode === MODE_WON) {
    ui.showPlay();
    ui.showEnd(game.run.end);
  } else if (mode === MODE_TITLE) ui.showTitle();
  else ui.showPlay();

  let painted = 0;
  function paint() {
    renderer.draw(game, 1 / 60);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  stageScene(1, game);
  ui.showTitle();
  ui.update(game);

  const input = createInput(canvas, stage);
  let endShown = false;

  function startGame() {
    unlockAudio();
    sfxStart();
    game.start();
    endShown = false;
    ui.showPlay();
    ui.update(game);
  }

  ui.on('onStart', startGame);
  ui.on('onRestart', startGame);
  ui.on('onSelect', (index) => {
    if (index >= 0 && index < 5) {
      game.run.selected = index;
      sfxSelect();
    }
  });
  ui.on('onSun', (value) => {
    unlockAudio();
    game.setSun(value);
    ui.update(game);
  });

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      const mode = game.mode();
      if (mode === MODE_TITLE || mode === MODE_WON || mode === MODE_LOST) startGame();
    }
  });
  window.addEventListener('pointerdown', unlockAudio, { once: true });

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;

    const playing = game.mode() === MODE_PLAY;
    const hover = playing ? renderer.pick(game.world, input.mouse.x, input.mouse.y) : null;
    const clicks = input.takeClicks(now)
      .map((click) => renderer.pick(game.world, click.x, click.y))
      .filter(Boolean);
    const slots = input.takeSlots();
    const rotate = input.takeRotation();
    const sun = input.takeSun();

    game.step(dt, { move: input.move(), clicks, slots, rotate, sun, hover });
    ui.update(game);

    if (!endShown && (game.mode() === MODE_WON || game.mode() === MODE_LOST)) {
      endShown = true;
      ui.showEnd(game.run.end);
    }
    renderer.draw(game, dt);
  }
  requestAnimationFrame(frame);
}

// A small handle for debugging a staged scene from the console.
window.__sunprism = { game, renderer };
