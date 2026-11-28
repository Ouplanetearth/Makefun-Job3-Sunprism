// The rules of a run. The Sky Obelisk's light is re-traced whenever a mirror, prism or relic changes;
// the shadow-tide rises on a fifteen-second clock and pushes the valley's darkness up over the relic
// bases; digging fills the hotbar resources; and a relic that the light reaches stays lit forever.
import {
  AIR, BEAM_Y, BLOCKS, CRYSTAL, HOTBAR, OBELISK, PRISM_ORE, REACH, RELICS, SCORE, START_CARRIED,
  STONE, SUNLINE, TIDE_MAX, TIDE_PERIOD, WORLD,
} from './config.js';
import { nextRot, pieceKey, traceBeams } from './beams.js';
import { createFx } from './fx.js';
import { createPlayer } from './player.js';
import { blockLabel, createWorld, digYield } from './world.js';
import {
  sfxBuild, sfxDeny, sfxDrown, sfxLightPiece, sfxMine, sfxRelic, sfxRemove, sfxRotate, sfxSelect,
  sfxSurge, sfxTorch, sfxWin, sfxLose,
} from './audio.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const GOLD = ['#ffe9a8', '#ffca63', '#ff9d3d', '#fff6dc'];

export function createGame(random) {
  const world = createWorld(random);
  const player = createPlayer(world);
  const fx = createFx();
  const camera = { x: 0, y: 0, snap: true };

  const pieces = new Map();
  const torches = new Map();
  const relics = RELICS.map((relic) => ({ ...relic, lit: false, drowned: false, wasDrowned: false, glow: 0 }));

  const run = {
    mode: MODE_TITLE,
    time: 0,
    score: 0,
    mined: 0,
    placed: 0,
    torches: 0,
    mirrors: 0,
    maxChain: 0,
    maxTide: 0,
    blaze: 0,
    surgeCount: 0,
    nextSurge: TIDE_PERIOD,
    tide: 0,
    tideTarget: 0,
    selected: 0,
    mirrorRot: 0,
    inventory: { ...START_CARRIED },
    hover: null,
    pieces,
    torches,
    relics,
    toast: { text: '', life: 0 },
    end: null,
    anim: 0,
  };

  let beams = { segments: [], lit: new Set(), beams: 0, chain: 1, y: BEAM_Y };

  const litCount = () => relics.reduce((n, r) => n + (r.lit ? 1 : 0), 0);
  const tideWard = () => litCount() + Math.floor(run.torches / 2);
  const key = pieceKey;

  function say(text, life = 2.2) {
    run.toast.text = text;
    run.toast.life = life;
  }

  function refreshTide() {
    run.tideTarget = Math.max(0, Math.min(TIDE_MAX, run.surgeCount - tideWard()));
  }

  function ignite(index) {
    const relic = relics[index];
    if (relic.lit || relic.drowned) return;
    relic.lit = true;
    relic.glow = 1;
    run.score += SCORE.relic * Math.max(1, beams.chain);
    refreshTide();
    sfxRelic();
    fx.burst(relic.x + 0.5, SUNLINE + 0.4, relic.z + 0.5, GOLD, 46, { speed: 3.4, life: 1.3, size: 4, up: 3, gravity: 3.5 });
    fx.ring(relic.x + 0.5, SUNLINE + 0.2, relic.z + 0.5, '#ffd166', 26, 1.3);
    fx.say(relic.x + 0.5, SUNLINE + 1.7, relic.z + 0.5, `${relic.name} awakened!`);
    say(`${relic.name} blazes — the tide recedes`, 2.6);
    if (litCount() === relics.length) finish(true);
  }

  /** Re-trace every beam, then wake the relics the light now reaches. */
  function retrace() {
    beams = traceBeams(pieces, relics);
    run.maxChain = Math.max(run.maxChain, beams.chain);
    for (const index of beams.lit) {
      const relic = relics[index];
      if (!relic.lit && !relic.drowned) ignite(index);
    }
    refreshTide();
  }

  function finish(won) {
    if (run.mode === MODE_WON || run.mode === MODE_LOST) return;
    run.mode = won ? MODE_WON : MODE_LOST;
    if (won) {
      const bonus = SCORE.win + Math.max(0, TIDE_MAX - run.surgeCount) * 150;
      run.score += bonus;
      run.blaze = 1;
      sfxWin();
      for (const relic of relics) {
        if (relic.lit) fx.burst(relic.x + 0.5, SUNLINE + 0.5, relic.z + 0.5, GOLD, 18, { speed: 2.2, life: 1.4, size: 3.6, gravity: 2 });
      }
    } else {
      sfxLose();
    }
    run.end = {
      won,
      relics: litCount(),
      chain: run.maxChain,
      mirrors: run.mirrors,
      tide: Math.max(1, Math.ceil(run.maxTide)),
      mined: run.mined,
      placed: run.placed,
      time: run.time,
      score: run.score,
    };
  }

  function has(cost) {
    if (!cost) return true;
    for (const [name, amount] of Object.entries(cost)) {
      if ((run.inventory[name] ?? 0) < amount) return false;
    }
    return true;
  }

  function spend(cost) {
    if (!cost) return;
    for (const [name, amount] of Object.entries(cost)) run.inventory[name] -= amount;
  }

  function refund(cost) {
    if (!cost) return;
    for (const [name, amount] of Object.entries(cost)) run.inventory[name] += amount;
  }

  function inReach(x, z) {
    return Math.hypot(x + 0.5 - player.state.x, z + 0.5 - player.state.z) <= REACH;
  }

  function isReserved(x, z) {
    if (Math.hypot(x - OBELISK.x, z - OBELISK.z) < 2) return true;
    return relics.some((r) => r.x === x && r.z === z);
  }

  /** Everything the hover ghost and HUD need to know about the cell under the pointer. */
  function hoverInfo(hover) {
    if (!hover) return null;
    const { x, z } = hover;
    if (x < 0 || z < 0 || x >= WORLD.size || z >= WORLD.size) return null;
    const tool = HOTBAR[run.selected];
    const piece = pieces.get(key(x, z));
    const torch = torches.get(key(x, z));
    const top = world.topBlock(x, z);
    const reach = inReach(x, z);
    const reserved = isReserved(x, z);
    let valid = reach;
    let why = '';
    if (!reach) why = 'Too far — walk closer';
    else if (tool.kind === 'pick') {
      valid = Boolean(piece || torch || top !== AIR);
      why = valid ? '' : 'Nothing here to break';
    } else if (tool.kind === 'stone') {
      valid = !piece && !torch && !reserved && world.topY(x, z) < WORLD.height - 2 && has(tool.cost);
      why = piece ? 'The sunline is occupied' : !has(tool.cost) ? 'Needs 1 stone' : 'Cannot build here';
    } else if (tool.kind === 'torch') {
      valid = !piece && !torch && !reserved && has(tool.cost);
      why = torch ? 'A torch already burns here' : !has(tool.cost) ? 'Needs 1 sun shard' : 'Cannot place here';
    } else {
      valid = !piece && !reserved && has(tool.cost);
      why = piece ? 'That beam cell is taken' : !has(tool.cost) ? (tool.kind === 'mirror' ? 'Needs 1 dawn crystal' : 'Needs 1 prism ore') : 'Cannot place here';
    }
    return { x, z, piece, torch, top, reach, valid, why, tool: tool.kind };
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
    const itemKey = key(x, z);
    const tool = HOTBAR[run.selected];

    if (tool.kind === 'pick') {
      if (info.piece) {
        pieces.delete(itemKey);
        refund(info.piece.kind === 'mirror' ? { crystal: 1 } : { prism: 1 });
        run.placed = Math.max(0, run.placed - 1);
        say('Light piece lifted back into your pack', 1.6);
        fx.burst(x + 0.5, SUNLINE + 0.4, z + 0.5, ['#ffe9a8', '#8ff5ff'], 10, { speed: 1.6, life: 0.6 });
        sfxRemove();
        retrace();
        return;
      }
      if (info.torch) {
        torches.delete(itemKey);
        run.torches = Math.max(0, run.torches - 1);
        run.inventory.shard += 1;
        say('Sun Torch doused', 1.4);
        sfxRemove();
        refreshTide();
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
      const palette = id === CRYSTAL ? ['#b8fbff', '#8ff5ff', '#e9ffff'] : id === PRISM_ORE ? ['#ffc8ec', '#ff8fd6', '#fff0fb'] : ['#a06c46', '#8a5a39', '#9aa3b5'];
      fx.burst(x + 0.5, top + 0.15, z + 0.5, palette, 16, { speed: 2.1, life: 0.8, size: 3.6, gravity: 8, voxel: true });
      const gained = Object.entries(yieldNow).map(([name, n]) => `+${n} ${name}`).join('  ');
      say(`${blockLabel(id)}  ${gained}`, 1.6);
      sfxMine(id === CRYSTAL ? 'crystal' : id === PRISM_ORE ? 'prism' : 'stone');
      return;
    }

    if (!has(tool.cost)) {
      say(info.why, 1.6);
      sfxDeny();
      return;
    }

    if (tool.kind === 'stone') {
      if (info.piece || info.torch || isReserved(x, z)) {
        sfxDeny();
        return;
      }
      if (!world.buildOn(x, z, STONE)) {
        sfxDeny();
        return;
      }
      spend(tool.cost);
      run.placed += 1;
      run.score += 6;
      say('Valley stone raised', 1.2);
      fx.burst(x + 0.5, world.topY(x, z), z + 0.5, ['#9aa3b5', '#7b8496', '#c8cede'], 10, { speed: 1.5, life: 0.6, voxel: true });
      sfxBuild();
      return;
    }

    if (tool.kind === 'torch') {
      if (info.piece || info.torch || isReserved(x, z)) {
        sfxDeny();
        return;
      }
      spend(tool.cost);
      torches.set(itemKey, { x, z });
      run.torches += 1;
      run.score += SCORE.torch;
      refreshTide();
      say('Sun Torch lit — the tide slows', 1.8);
      fx.burst(x + 0.5, world.topY(x, z) + 0.6, z + 0.5, GOLD, 14, { speed: 1.2, life: 0.9, up: 2.2, gravity: 1.5 });
      fx.ring(x + 0.5, world.topY(x, z) + 0.1, z + 0.5, '#ffca63', 14, 0.7);
      sfxTorch();
      return;
    }

    // Mirror or prism splitter.
    if (info.piece || isReserved(x, z)) {
      sfxDeny();
      return;
    }
    spend(tool.cost);
    pieces.set(itemKey, { kind: tool.kind, rot: tool.kind === 'mirror' ? run.mirrorRot : 0 });
    if (tool.kind === 'mirror') run.mirrors += 1;
    run.placed += 1;
    run.score += tool.kind === 'mirror' ? SCORE.mirror : SCORE.prism;
    say(tool.kind === 'mirror' ? 'Mirror anchored to the sunline' : 'Prism splitter anchored — light divides', 1.8);
    fx.ring(x + 0.5, SUNLINE + 0.2, z + 0.5, tool.kind === 'mirror' ? '#8ff5ff' : '#ff8fd6', 16, 0.9);
    fx.burst(x + 0.5, SUNLINE + 0.5, z + 0.5, tool.kind === 'mirror' ? ['#8ff5ff', '#fff6dc'] : ['#ff8fd6', '#ffca63', '#8f7bff'], 12, { speed: 1.6, life: 0.7, gravity: 3 });
    sfxLightPiece();
    retrace();
  }

  /** Rotate the mirror under the pointer, else the next mirror to be placed. */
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
    for (const relic of relics) {
      if (relic.lit) {
        relic.drowned = false;
        continue;
      }
      const drowned = run.tide > relic.base + 0.06;
      if (drowned && !relic.wasDrowned) {
        run.score += SCORE.drown;
        fx.burst(relic.x + 0.5, relic.base + 0.5, relic.z + 0.5, ['#3b2b5c', '#8f7bff', '#1a1230'], 20, { speed: 1.4, life: 1.1, up: 2.2, gravity: 2 });
        fx.say(relic.x + 0.5, relic.base + 1.6, relic.z + 0.5, `${relic.name} drowned`, '#b8a6ff');
        say(`The tide swallows ${relic.name}`, 2);
        sfxDrown();
      }
      relic.drowned = drowned;
      relic.wasDrowned = drowned;
    }
  }

  function step(dt, controls) {
    run.anim += dt;
    fx.update(dt);
    run.toast.life = Math.max(0, run.toast.life - dt);
    for (const relic of relics) relic.glow = Math.max(0, relic.glow - dt * 0.7);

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

  /** Advance the title screen's diorama without taking input. */
  function animate(dt) {
    run.anim += dt;
    fx.update(dt);
    run.toast.life = Math.max(0, run.toast.life - dt);
    run.tide += (run.tideTarget - run.tide) * Math.min(1, dt * 1.5);
    for (const relic of relics) relic.glow = Math.max(0, relic.glow - dt * 0.7);
  }

  function reset() {
    world.generate();
    pieces.clear();
    torches.clear();
    player.spawn(OBELISK.x + 0.5, OBELISK.z + 6.5);
    Object.assign(run, {
      time: 0,
      score: 0,
      mined: 0,
      placed: 0,
      torches: 0,
      mirrors: 0,
      maxChain: 0,
      maxTide: 0,
      blaze: 0,
      surgeCount: 0,
      nextSurge: TIDE_PERIOD,
      tide: 0,
      tideTarget: 0,
      selected: 0,
      mirrorRot: 0,
      inventory: { ...START_CARRIED },
      end: null,
      anim: 0,
      toast: { text: '', life: 0 },
      hover: null,
    });
    for (const relic of relics) {
      relic.lit = false;
      relic.drowned = false;
      relic.wasDrowned = false;
      relic.glow = 0;
    }
    fx.clear();
    camera.snap = true;
    retrace();
  }

  function start() {
    reset();
    run.mode = MODE_PLAY;
    say('Dig crystal, raise a mirror, bend the light', 3);
  }

  /** Staging hooks for the screenshot scenes: real world edits, no cost, no messages. */
  function placePiece(x, z, kind, rot = 0) {
    const fresh = !pieces.has(key(x, z));
    pieces.set(key(x, z), { kind, rot });
    if (fresh && kind === 'mirror') run.mirrors += 1;
    run.placed += fresh ? 1 : 0;
    retrace();
  }

  function removePiece(x, z) {
    pieces.delete(key(x, z));
    retrace();
  }

  function setSurge(count) {
    run.surgeCount = count;
    run.nextSurge = TIDE_PERIOD * 0.35;
    refreshTide();
    run.tide = run.tideTarget;
    drownCheck();
  }

  function forceLit(count) {
    relics.forEach((relic, i) => {
      relic.lit = i < count;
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
    relics,
    pieces,
    torches,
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
    litCount,
    tideWard,
    mode: () => run.mode,
  };
}
