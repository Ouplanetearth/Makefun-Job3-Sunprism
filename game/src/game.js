// The rules of a run. White sunbeams enter along the sunline from wherever the sun stands; mirrors
// steer them, prism splitters fan them into Ruby, Emerald and Sapphire, and Color Convergers reforge
// the three into a Golden Superbeam that wakes the Biome Shrines. The sun arc is live: Q/E and the
// HUD slider move it and the light reroutes. The shadow-tide climbs on its own clock, and waking all
// three shrines wakes the Grand Sunspire.
import {
  AIR, BLOCKS, CRYSTAL, HOTBAR, OBSIDIAN, PRISM_ORE, REACH, SANDSTONE, SCORE, SHRINES,
  START_CARRIED, STONE, SUNLINE, SUNSPIRE, SUN_PHASES, TIDE_MAX, TIDE_PERIOD, WORLD,
} from './config.js';
import { nextRot, pieceKey, traceBeams } from './beams.js';
import { createFx } from './fx.js';
import { createPlayer } from './player.js';
import { blockLabel, createWorld, digYield } from './world.js';
import {
  sfxBuild, sfxCharged, sfxDeny, sfxDrown, sfxLightPiece, sfxMine, sfxRelic, sfxRemove, sfxRotate,
  sfxSelect, sfxStart, sfxSun, sfxSurge, sfxWin, sfxLose,
} from './audio.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const GOLD = ['#ffe9a8', '#ffca63', '#ff9d3d', '#fff6dc'];
const SPECTRUM = { r: ['#ff8fae', '#ff5470', '#ff2d5e'], g: ['#a8ffc8', '#4ee08a', '#1fbf62'], b: ['#a8d4ff', '#5aa8ff', '#2f7bff'] };
const DEEP_COST = { crystal: 1, prism: 1 };
const phaseAt = (t) => SUN_PHASES[Math.round(t) % 4];

export function createGame(random) {
  const world = createWorld(random);
  const player = createPlayer(world);
  const fx = createFx();
  const camera = { x: 0, y: 0, snap: true };

  const pieces = new Map();
  const shrines = SHRINES.map((shrine) => ({ ...shrine, lit: false, drowned: false, wasDrowned: false, glow: 0 }));
  const sunspire = { lit: false, touched: false, glow: 0 };

  const run = {
    mode: MODE_TITLE,
    time: 0,
    score: 0,
    mined: 0,
    placed: 0,
    mirrors: 0,
    convergers: 0,
    maxChain: 0,
    maxTide: 0,
    blaze: 0,
    surgeCount: 0,
    nextSurge: TIDE_PERIOD,
    tide: 0,
    tideTarget: 0,
    selected: 0,
    mirrorRot: 0,
    sunT: 2,
    inventory: { ...START_CARRIED },
    hover: null,
    pieces,
    shrines,
    sunspire,
    toast: { text: '', life: 0 },
    end: null,
    anim: 0,
  };

  let beams = { segments: [], hitShrines: new Set(), hitSunspire: false, charge: new Map(), chain: 1, beams: 0 };

  const litCount = () => shrines.reduce((n, shrine) => n + (shrine.lit ? 1 : 0), 0);
  const tideWard = () => litCount() * 3;
  const key = pieceKey;

  function say(text, life = 2.2) {
    run.toast.text = text;
    run.toast.life = life;
  }

  function refreshTide() {
    run.tideTarget = Math.max(0, Math.min(TIDE_MAX, run.surgeCount - tideWard()));
  }

  /** Move the sun; the white beams change side when the light direction crosses a preset. */
  function setSun(t, announce = false) {
    const next = Math.max(0, Math.min(SUN_PHASES.length - 1, t));
    const changed = phaseAt(next).light !== phaseAt(run.sunT).light;
    run.sunT = next;
    if (changed) retrace();
    if (announce) {
      say(`${phaseAt(next).name} — sunlight sweeps ${phaseAt(next).dir}`, 2);
      sfxSun();
    }
  }

  function wakeSunspire() {
    if (sunspire.lit) return;
    sunspire.lit = true;
    sunspire.glow = 1.4;
    run.score += SCORE.win;
    run.blaze = 1;
    sfxWin();
    fx.burst(SUNSPIRE.x + 0.5, SUNLINE + 2, SUNSPIRE.z + 0.5, GOLD, 70, { speed: 4, life: 2, size: 4.4, up: 5, gravity: 2 });
    fx.ring(SUNSPIRE.x + 0.5, SUNLINE + 0.4, SUNSPIRE.z + 0.5, '#fff3c2', 40, 2.4);
    finish(true);
  }

  function ignite(index) {
    const shrine = shrines[index];
    if (shrine.lit || shrine.drowned) return;
    shrine.lit = true;
    shrine.glow = 1;
    run.score += SCORE.shrine * Math.max(1, beams.chain);
    refreshTide();
    sfxRelic();
    fx.burst(shrine.x + 0.5, SUNLINE + 0.6, shrine.z + 0.5, GOLD, 52, { speed: 3.6, life: 1.6, size: 4.4, up: 3.4, gravity: 3 });
    fx.ring(shrine.x + 0.5, SUNLINE + 0.3, shrine.z + 0.5, shrine.color, 30, 1.6);
    fx.say(shrine.x + 0.5, SUNLINE + 2, shrine.z + 0.5, `${shrine.short} Shrine awakened!`);
    say(`${shrine.short} Shrine blazes — the tide falls back`, 2.6);
    if (litCount() === shrines.length) wakeSunspire();
  }

  /** Re-trace the valley's light, apply the colours convergers caught, then wake what gold reaches. */
  function retrace(quiet = false) {
    const light = phaseAt(run.sunT).light;
    let result = traceBeams(pieces, shrines, world, light);

    let grew = false;
    for (const [at, colors] of result.charge) {
      const piece = pieces.get(at);
      if (!piece || piece.kind !== 'converger') continue;
      if (!piece.colors) piece.colors = new Set();
      for (const color of colors) {
        if (!piece.colors.has(color)) {
          piece.colors.add(color);
          grew = true;
        }
      }
      if (!piece.charged && piece.colors.size >= 3) {
        piece.charged = true;
        grew = true;
        if (!quiet) {
          sfxCharged();
          const [x, z] = at.split(',').map(Number);
          fx.ring(x + 0.5, SUNLINE + 0.4, z + 0.5, '#ffe9a8', 28, 1.5);
          fx.burst(x + 0.5, SUNLINE + 0.6, z + 0.5, [...SPECTRUM.r, ...SPECTRUM.g, ...SPECTRUM.b, '#ffe9a8'], 36, { speed: 3, life: 1.2, size: 3.4, gravity: 2 });
          fx.say(x + 0.5, SUNLINE + 1.8, z + 0.5, 'Golden Superbeam!');
          say('Spectrum reforged — the Golden Superbeam fires', 2.4);
        }
      }
    }
    if (grew) result = traceBeams(pieces, shrines, world, light);

    beams = result;
    run.maxChain = Math.max(run.maxChain, beams.chain);
    for (const index of beams.hitShrines) {
      const shrine = shrines[index];
      if (!shrine.lit && !shrine.drowned) ignite(index);
    }
    if (beams.hitSunspire && !sunspire.touched) {
      sunspire.touched = true;
      run.score += 250;
      if (!quiet) say('The Superbeam grazes the Grand Sunspire', 2);
    }
    refreshTide();
  }

  function finish(won) {
    if (run.mode === MODE_WON || run.mode === MODE_LOST) return;
    run.mode = won ? MODE_WON : MODE_LOST;
    if (!won) sfxLose();
    else run.blaze = 1;
    run.end = {
      won,
      shrines: litCount(),
      chain: run.maxChain,
      convergers: run.convergers,
      mirrors: run.mirrors,
      tide: Math.max(1, Math.ceil(run.maxTide)),
      sun: phaseAt(run.sunT).name,
      mined: run.mined,
      placed: run.placed,
      time: run.time,
      score: run.score,
    };
  }

  function has(cost) {
    if (!cost) return true;
    return Object.entries(cost).every(([name, amount]) => (run.inventory[name] ?? 0) >= amount);
  }

  function spend(cost) {
    if (!cost) return;
    for (const [name, amount] of Object.entries(cost)) run.inventory[name] -= amount;
  }

  function refund(cost) {
    if (!cost) return;
    for (const [name, amount] of Object.entries(cost)) run.inventory[name] += amount;
  }

  const inReach = (x, z) => Math.hypot(x + 0.5 - player.state.x, z + 0.5 - player.state.z) <= REACH;

  function isReserved(x, z) {
    if (Math.abs(x - SUNSPIRE.x) <= 1 && Math.abs(z - SUNSPIRE.z) <= 1) return true;
    return shrines.some((shrine) => shrine.x === x && shrine.z === z);
  }

  /** Everything the hover ghost and HUD need to know about the cell under the pointer. */
  function hoverInfo(hover) {
    if (!hover) return null;
    const { x, z } = hover;
    if (x < 0 || z < 0 || x >= WORLD.size || z >= WORLD.size) return null;
    const tool = HOTBAR[run.selected];
    const piece = pieces.get(key(x, z));
    const top = world.topBlock(x, z);
    const reach = inReach(x, z);
    const reserved = isReserved(x, z);
    const tall = world.topY(x, z) > SUNLINE;
    let valid = reach;
    let why = '';
    if (!reach) why = 'Too far — walk closer';
    else if (tool.kind === 'pick') {
      valid = Boolean(piece || top !== AIR);
      why = valid ? '' : 'Nothing here to break';
    } else if (tool.kind === 'stone') {
      valid = !piece && !reserved && world.topY(x, z) < WORLD.height - 2 && has(tool.cost);
      why = piece ? 'The sunline is occupied' : !has(tool.cost) ? 'Needs 1 stone' : 'Cannot build here';
    } else {
      valid = !piece && !reserved && !tall && has(tool.cost);
      why = piece ? 'That sunline cell is taken' : reserved ? 'The shrines are warded' : tall ? 'The cliff is above the sunline' : !has(tool.cost) ? (tool.kind === 'prism' ? 'Needs 1 prism ore' : 'Needs 1 crystal' + (tool.kind === 'converger' ? ' + 1 prism' : '')) : 'Cannot place here';
    }
    return { x, z, piece, top, reach, valid, why, tool: tool.kind, tall };
  }

  function useAt(hover) {
    const info = hoverInfo(hover);
    if (!info) return;
    if (!info.reach) {
      say('Too far from that column', 1.4);
      sfxDeny();
      return;
    }
    const { x, z } = info;
    const at = key(x, z);
    const tool = HOTBAR[run.selected];

    if (tool.kind === 'pick') {
      if (info.piece) {
        pieces.delete(at);
        refund(info.piece.kind === 'mirror' ? { crystal: 1 } : info.piece.kind === 'prism' ? { prism: 1 } : DEEP_COST);
        run.placed = Math.max(0, run.placed - 1);
        if (info.piece.kind === 'mirror') run.mirrors = Math.max(0, run.mirrors - 1);
        if (info.piece.kind === 'converger') run.convergers = Math.max(0, run.convergers - 1);
        say('Light piece lifted back into your pack', 1.6);
        fx.burst(x + 0.5, SUNLINE + 0.4, z + 0.5, ['#ffe9a8', '#8ff5ff'], 12, { speed: 1.6, life: 0.7 });
        sfxRemove();
        retrace();
        return;
      }
      const id = world.digTop(x, z);
      if (id === AIR) {
        sfxDeny();
        return;
      }
      run.mined += 1;
      run.score += SCORE.dig;
      const yieldNow = digYield(id);
      for (const [name, amount] of Object.entries(yieldNow)) run.inventory[name] += amount;
      if (BLOCKS[id].ore) run.score += SCORE.ore;
      const top = world.topY(x, z);
      const palette = id === CRYSTAL ? ['#b8fbff', '#8ff5ff', '#e9ffff'] : id === PRISM_ORE ? ['#ffc8ec', '#ff8fd6', '#fff0fb'] : id === SANDSTONE ? ['#f0bd74', '#d99a52', '#8f5f34'] : id === OBSIDIAN ? ['#4a3f6c', '#332c4e', '#181428'] : ['#a06c46', '#8a5a39', '#9aa3b5'];
      fx.burst(x + 0.5, top + 0.15, z + 0.5, palette, 16, { speed: 2.1, life: 0.8, size: 3.6, gravity: 8, voxel: true });
      const gained = Object.entries(yieldNow).map(([name, n]) => `+${n} ${name}`).join('  ');
      say(`${blockLabel(id)}  ${gained}`, 1.6);
      sfxMine(id === CRYSTAL ? 'crystal' : id === PRISM_ORE ? 'prism' : 'stone');
      retrace(true);
      return;
    }

    if (!has(tool.cost)) {
      say(info.why, 1.6);
      sfxDeny();
      return;
    }

    if (tool.kind === 'stone') {
      if (info.piece || isReserved(x, z) || !world.buildOn(x, z, STONE)) {
        sfxDeny();
        return;
      }
      spend(tool.cost);
      run.placed += 1;
      run.score += 6;
      say('Sun Stone raised — moments cast new shadows', 1.2);
      fx.burst(x + 0.5, world.topY(x, z), z + 0.5, ['#9aa3b5', '#7b8496', '#c8cede'], 10, { speed: 1.5, life: 0.6, voxel: true });
      sfxBuild();
      retrace(true);
      return;
    }

    if (info.piece || isReserved(x, z) || info.tall) {
      sfxDeny();
      return;
    }
    spend(tool.cost);
    const piece = { kind: tool.kind, rot: tool.kind === 'mirror' ? run.mirrorRot : 0 };
    if (tool.kind === 'converger') {
      piece.colors = new Set();
      piece.charged = false;
      run.convergers += 1;
      run.score += SCORE.converger;
    }
    pieces.set(at, piece);
    if (tool.kind === 'mirror') run.mirrors += 1;
    run.placed += 1;
    run.score += tool.kind === 'mirror' ? SCORE.mirror : tool.kind === 'prism' ? SCORE.prism : 0;
    say(tool.kind === 'mirror' ? 'Mirror anchored to the sunline' : tool.kind === 'prism' ? 'Prism splitter anchored — light divides' : 'Color Converger anchored — reunite R + G + B', 1.9);
    fx.ring(x + 0.5, SUNLINE + 0.2, z + 0.5, tool.kind === 'mirror' ? '#8ff5ff' : tool.kind === 'prism' ? '#ff8fd6' : '#ffe9a8', 18, 1);
    fx.burst(x + 0.5, SUNLINE + 0.5, z + 0.5, tool.kind === 'mirror' ? ['#8ff5ff', '#fff6dc'] : tool.kind === 'prism' ? ['#ff8fd6', '#ffca63', '#8f7bff'] : ['#ff5470', '#4ee08a', '#5aa8ff'], 14, { speed: 1.6, life: 0.8, gravity: 3 });
    sfxLightPiece();
    retrace();
  }

  function rotate() {
    const info = hoverInfo(run.hover);
    if (info && info.piece && info.piece.kind === 'mirror') {
      info.piece.rot = nextRot(info.piece.rot);
      fx.ring(info.x + 0.5, SUNLINE + 0.3, info.z + 0.5, '#8ff5ff', 10, 0.6);
      sfxRotate();
      retrace();
      say('Mirror turned', 1);
      return;
    }
    run.mirrorRot = nextRot(run.mirrorRot);
    sfxRotate();
    say(run.mirrorRot === 0 ? 'Next mirror: / angle' : 'Next mirror: \\ angle', 1.2);
  }

  function drownCheck() {
    for (const shrine of shrines) {
      if (shrine.lit) {
        shrine.drowned = false;
        continue;
      }
      const drowned = run.tide > shrine.base + 0.06;
      if (drowned && !shrine.wasDrowned) {
        run.score += SCORE.drown;
        fx.burst(shrine.x + 0.5, shrine.base + 0.5, shrine.z + 0.5, ['#3b2b5c', '#8f7bff', '#1a1230'], 20, { speed: 1.4, life: 1.1, up: 2.2, gravity: 2 });
        fx.say(shrine.x + 0.5, shrine.base + 1.6, shrine.z + 0.5, `${shrine.short} drowned`, '#b8a6ff');
        say(`The shadow-tide swallows the ${shrine.short} Shrine`, 2);
        sfxDrown();
      }
      shrine.drowned = drowned;
      shrine.wasDrowned = drowned;
    }
  }

  function step(dt, controls) {
    run.anim += dt;
    fx.update(dt);
    run.toast.life = Math.max(0, run.toast.life - dt);
    for (const shrine of shrines) shrine.glow = Math.max(0, shrine.glow - dt * 0.7);
    sunspire.glow = Math.max(0, sunspire.glow - dt * 0.5);

    if (run.mode !== MODE_PLAY) {
      run.tide += (run.tideTarget - run.tide) * Math.min(1, dt * 2.2);
      return;
    }

    run.time += dt;
    run.hover = controls.hover ?? null;

    for (const slot of controls.slots ?? []) {
      if (slot >= 0 && slot < HOTBAR.length && slot !== run.selected) {
        run.selected = slot;
        sfxSelect();
      }
    }
    if (controls.rotate) rotate();
    if (controls.sun) setSun(run.sunT + controls.sun, true);

    for (const click of controls.clicks ?? []) {
      useAt(click);
      if (run.mode !== MODE_PLAY) break;
    }

    if (run.mode !== MODE_PLAY) return;
    player.update(dt, controls.move ?? { x: 0, z: 0 });

    run.nextSurge -= dt;
    if (run.nextSurge <= 0) {
      run.surgeCount += 1;
      run.nextSurge += TIDE_PERIOD;
      refreshTide();
      sfxSurge();
      say('The shadow-tide surges upward', 2.4);
    }

    run.tide += (run.tideTarget - run.tide) * Math.min(1, dt * 2.2);
    if (Math.abs(run.tideTarget - run.tide) < 0.003) run.tide = run.tideTarget;
    run.maxTide = Math.max(run.maxTide, run.tide);
    drownCheck();
    if (run.tide >= TIDE_MAX - 0.01) finish(false);
  }

  function animate(dt) {
    run.anim += dt;
    fx.update(dt);
    run.toast.life = Math.max(0, run.toast.life - dt);
    run.tide += (run.tideTarget - run.tide) * Math.min(1, dt * 1.5);
    for (const shrine of shrines) shrine.glow = Math.max(0, shrine.glow - dt * 0.7);
    sunspire.glow = Math.max(0, sunspire.glow - dt * 0.5);
  }

  function reset() {
    world.generate();
    pieces.clear();
    player.spawn(SUNSPIRE.x + 0.5, SUNSPIRE.z + 6.5);
    Object.assign(run, {
      time: 0,
      score: 0,
      mined: 0,
      placed: 0,
      mirrors: 0,
      convergers: 0,
      maxChain: 0,
      maxTide: 0,
      blaze: 0,
      surgeCount: 0,
      nextSurge: TIDE_PERIOD,
      tide: 0,
      tideTarget: 0,
      selected: 0,
      mirrorRot: 0,
      sunT: 2,
      inventory: { ...START_CARRIED },
      end: null,
      anim: 0,
      toast: { text: '', life: 0 },
      hover: null,
    });
    for (const shrine of shrines) {
      shrine.lit = false;
      shrine.drowned = false;
      shrine.wasDrowned = false;
      shrine.glow = 0;
    }
    sunspire.lit = false;
    sunspire.touched = false;
    sunspire.glow = 0;
    fx.clear();
    camera.snap = true;
    retrace(true);
  }

  function start() {
    reset();
    run.mode = MODE_PLAY;
    say('White light crosses the sunline — split it, steer it, reforge it', 3.6);
  }

  /** Staging hooks for the screenshot scenes: real world edits, no cost, no messages. */
  function placePiece(x, z, kind, rot = 0) {
    const fresh = !pieces.has(key(x, z));
    const piece = { kind, rot };
    if (kind === 'converger') {
      piece.colors = new Set();
      piece.charged = false;
      if (fresh) run.convergers += 1;
    }
    pieces.set(key(x, z), piece);
    if (fresh && kind === 'mirror') run.mirrors += 1;
    run.placed += fresh ? 1 : 0;
    retrace(true);
  }

  function removePiece(x, z) {
    pieces.delete(key(x, z));
    retrace(true);
  }

  function setSurge(count) {
    run.surgeCount = count;
    run.nextSurge = TIDE_PERIOD * 0.35;
    refreshTide();
    run.tide = run.tideTarget;
    drownCheck();
  }

  function forceLit(count) {
    shrines.forEach((shrine, i) => {
      shrine.lit = i < count;
    });
    refreshTide();
    run.tide = run.tideTarget;
  }

  reset();

  return {
    world,
    player,
    fx,
    camera,
    run,
    shrines,
    sunspire,
    pieces,
    beams: () => beams,
    step,
    animate,
    reset,
    start,
    finish,
    retrace,
    rotate,
    hoverInfo,
    placePiece,
    removePiece,
    setSurge,
    forceLit,
    setSun,
    phase: () => phaseAt(run.sunT),
    lightDir: () => SUN_PHASES[Math.round(run.sunT) % 4].light,
    litCount,
    tideWard,
    mode: () => run.mode,
  };
}
