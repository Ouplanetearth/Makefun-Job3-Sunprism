// Sunprism Valley's tuning table: the world's size, the voxel palette, the sunline, the shadow-tide
// clock, the six relic sites and the hotbar. Tiles are one world unit; seconds are seconds.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;
/** The logical drawing surface; the whole stage is scaled to fit the window. */
export const VIEW = { width: 1280, height: 720 };
/** The default world seed: ?seed=N overrides it, scenes are always this valley. */
export const SEED = 20261128;

/** The voxel valley: `size` columns square, `height` blocks tall. */
export const WORLD = { size: 40, height: 16 };
/** Isometric tile geometry, in logical pixels. */
export const ISO = { tileW: 56, tileH: 28, blockH: 26 };

/** The sunline: the height at which golden beams, mirrors and relic crowns all live. */
export const SUNLINE = 10;
/** The y the beams are drawn and traced at. */
export const BEAM_Y = SUNLINE + 0.55;

/** Seconds between shadow-tide surges. */
export const TIDE_PERIOD = 15;
/** The tide level that swallows the whole valley: reaching it ends the run. */
export const TIDE_MAX = 9;
/** How long the tide takes to ease toward a new level, in seconds-ish. */
export const TIDE_EASE = 0.75;

/** The Sky Obelisk's column. Its four beams leave along the axes. */
export const OBELISK = { x: 20, z: 20 };
/** How far the player can dig or build from its feet, in cells. */
export const REACH = 7;
/** Walk speed, in cells per second. */
export const SPEED = 5.4;

/** Block ids. */
export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const CRYSTAL = 4;
export const PRISM_ORE = 5;
export const PLINTH = 6;
export const SHADOW_ROCK = 7;

/**
 * The block palette: a name and the three face colours (top, right/front-east, left/front-south)
 * the isometric renderer shades from. `ore` names the resource a dig yields.
 */
export const BLOCKS = [
  { id: AIR, name: 'Air', top: null, right: null, left: null, ore: null, solid: false },
  { id: GRASS, name: 'Sun Grass', top: '#5f9a56', right: '#4b7a46', left: '#365c38', ore: null, solid: true },
  { id: DIRT, name: 'Warm Dirt', top: '#8b5c3b', right: '#73492f', left: '#553424', ore: null, solid: true },
  { id: STONE, name: 'Valley Stone', top: '#7f889c', right: '#656d80', left: '#4c5364', ore: 'stone', solid: true },
  { id: CRYSTAL, name: 'Dawn Crystal', top: '#b8fbff', right: '#4fc4dd', left: '#2b87a3', ore: 'crystal', solid: true, glows: '#8ff5ff' },
  { id: PRISM_ORE, name: 'Prism Ore', top: '#ffc8ec', right: '#d777cf', left: '#9a4aa8', ore: 'prism', solid: true, glows: '#ff8fd6' },
  { id: PLINTH, name: 'Obelisk Stone', top: '#443f6c', right: '#332f5a', left: '#232040', ore: 'stone', solid: true },
  { id: SHADOW_ROCK, name: 'Shadow Rock', top: '#292444', right: '#1e1a33', left: '#141124', ore: 'stone', solid: true },
];

/** How many relics stand in the valley. */
export const RELIC_COUNT = 6;

/** The six Sun Relics: their column, the tide height that drowns them, and their name. */
export const RELICS = [
  { x: 26, z: 24, base: 4, name: 'Amber Crown' },
  { x: 17, z: 13, base: 6, name: 'Dawn Needle' },
  { x: 13, z: 16, base: 5, name: 'Gilded Eye' },
  { x: 24, z: 30, base: 7, name: 'High Solstice' },
  { x: 24, z: 9, base: 8, name: 'Last Light' },
  { x: 11, z: 27, base: 3, name: 'Low Ember' },
];

/**
 * The hotbar, in key order. `kind` is the tool / block the click uses; `cost` is what one placement
 * spends from the carried resources.
 */
export const HOTBAR = [
  { kind: 'pick', name: 'Pickaxe', cost: null },
  { kind: 'stone', name: 'Stone', cost: { stone: 1 } },
  { kind: 'mirror', name: 'Mirror', cost: { crystal: 1 } },
  { kind: 'prism', name: 'Prism', cost: { prism: 1 } },
  { kind: 'torch', name: 'Sun Torch', cost: { shard: 1 } },
];

/** The resources a run starts with: enough for one mirror, one splitter and a torch. */
export const START_CARRIED = { stone: 10, crystal: 3, prism: 2, shard: 3 };

/** Score awards. */
export const SCORE = { relic: 500, dig: 6, ore: 18, mirror: 30, prism: 45, torch: 40, win: 750, drown: -40 };

/** The tide's own colours, shared by the renderer and the HUD. */
export const TIDE_COLORS = { deep: '#0b0620', mid: '#241348', foam: '#8f7bff', glow: '#b48bff' };
