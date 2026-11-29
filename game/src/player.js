// The sun-walker. Movement is screen-relative, one block of step-up is free, taller walls stop it,
// and its feet ease to the top of whatever column it stands on so walking over voxel hills is smooth.
import { SHRINES, SPEED, SUNSPIRE } from './config.js';

const RADIUS = 0.34;

export function createPlayer(world) {
  const state = {
    x: SUNSPIRE.x + 0.5,
    z: SUNSPIRE.z + 6.5,
    y: 6,
    facing: { x: 0, z: -1 },
    moving: false,
    bob: 0,
    step: 0,
  };

  function groundUnder(x, z) {
    const cx = Math.floor(x);
    const cz = Math.floor(z);
    if (cx < 0 || cz < 0 || cx >= world.size || cz >= world.size) return 0;
    return world.topY(cx, cz);
  }

  function blocked(x, z) {
    const cx = Math.floor(x);
    const cz = Math.floor(z);
    if (world.blockedAt(cx, cz)) return true;
    for (const shrine of SHRINES) {
      if (Math.hypot(shrine.x + 0.5 - x, shrine.z + 0.5 - z) < 0.85) return true;
    }
    if (Math.hypot(SUNSPIRE.x + 0.5 - x, SUNSPIRE.z + 0.5 - z) < 1.5) return true;
    return false;
  }

  /** Can the walker stand with its feet at (x, z)? Cliffs stop it; one block up is a step. */
  function canStand(x, z, from) {
    if (x < 0.4 || z < 0.4 || x > world.size - 0.4 || z > world.size - 0.4) return false;
    if (blocked(x, z)) return false;
    for (let i = 0; i < 4; i += 1) {
      const ox = x + Math.cos(i * Math.PI * 0.5 + Math.PI * 0.25) * RADIUS;
      const oz = z + Math.sin(i * Math.PI * 0.5 + Math.PI * 0.25) * RADIUS;
      if (blocked(ox, oz)) return false;
      if (groundUnder(ox, oz) > from + 1.15) return false;
    }
    return true;
  }

  function spawn(x = SUNSPIRE.x + 0.5, z = SUNSPIRE.z + 6.5) {
    state.x = x;
    state.z = z;
    state.y = groundUnder(x, z);
    state.moving = false;
    state.bob = 0;
  }

  function update(dt, move) {
    const len = Math.hypot(move.x, move.z);
    state.moving = len > 0.01;
    if (state.moving) {
      state.facing = { x: move.x / len, z: move.z / len };
      state.bob += dt * 10;
      const from = state.y;
      const nx = state.x + move.x * SPEED * dt;
      if (canStand(nx, state.z, from)) state.x = nx;
      const nz = state.z + move.z * SPEED * dt;
      if (canStand(state.x, nz, from)) state.z = nz;
    }

    const target = groundUnder(state.x, state.z);
    if (target > state.y) state.y = Math.min(target, state.y + dt * 14);
    else if (target < state.y) state.y = Math.max(target, state.y - dt * 18);
  }

  return { state, spawn, update, groundUnder, canStand };
}
