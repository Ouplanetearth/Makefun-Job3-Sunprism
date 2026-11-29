// Sunprism Valley v3's tuning table: the valley, its four biomes, the sun-arc presets, the three
// Biome Shrines and the Grand Sunspire, the shadow-tide clock, the hotbar and the scoring.

/** The logical drawing surface; the stage is scaled to fit the window. */
export const VIEW = { width: 1280, height: 720 };
/** The default valley seed: ?seed=N overrides it, staged scenes always use this valley. */
export const SEED = 20261128;

/** The voxel valley: `size` columns square, `height` blocks tall. */
export const WORLD = { size: 40, height: 16 };
/** Isometric tile geometry, in logical pixels. */
export const ISO = { tileW: 56, tileH: 28, blockH: 26 };

/** The sunline: the height every light piece, beam, shrine crown and shadow gate lives on. */
export const SUNLINE = 10;
/** The y beams are drawn and traced at, and the block layer they collide with. */
export const BEAM_Y = SUNLINE + 0.55;
export const BEAM_LAYER = Math.floor(BEAM_Y);
/** The three white sunbeams enter along these rows (east/west light) or files (north/south light). */
export const BEAM_LINES = [10, 20, 30];

/** Seconds between shadow-tide surges. */
export const TIDE_PERIOD = 22;
/** The tide level that swallows the whole valley. */
export const TIDE_MAX = 9;
/** How far the player can dig or build, in cells. */
export const REACH = 8;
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
export const SANDSTONE = 8;
export const MOSS_ROCK = 9;
export const OBSIDIAN = 10;
export const POOL = 11;

/**
 * The palette each voxel face is drawn from: a dark, base and light tone for the pixel-art texture.
 * `ore` names what a dig yields, `glows` marks a block with a light of its own.
 */
export const BLOCKS = [
  { id: AIR, name: 'Air', solid: false },
  { id: GRASS, name: 'Sun Moss', tones: ['#3f7a48', '#5c9c55', '#7cc06a', '#a8e07a'], ore: null, solid: true },
  { id: DIRT, name: 'Warm Loam', tones: ['#5f3f28', '#7a5133', '#8d603c', '#a3714a'], ore: null, solid: true },
  { id: STONE, name: 'Valley Stone', tones: ['#4d5263', '#626879', '#767d90', '#8d95a8'], ore: 'stone', solid: true },
  { id: CRYSTAL, name: 'Dawn Crystal', tones: ['#2f7f9e', '#4cb8d2', '#8ff0fa', '#e4ffff'], ore: 'crystal', solid: true, glows: '#8ff5ff' },
  { id: PRISM_ORE, name: 'Prism Ore', tones: ['#7d3f93', '#b25fc0', '#e58ddd', '#ffe0fa'], ore: 'prism', solid: true, glows: '#ff8fd6' },
  { id: PLINTH, name: 'Sun Marble', tones: ['#8a7448', '#b8a06a', '#ddc78f', '#fff0bd'], ore: 'stone', solid: true },
  { id: SHADOW_ROCK, name: 'Obsidian Bedrock', tones: ['#141022', '#211a38', '#302750', '#45376c'], ore: 'stone', solid: true },
  { id: SANDSTONE, name: 'Amber Sandstone', tones: ['#8f5f34', '#b87a42', '#d99a52', '#f0bd74'], ore: 'stone', solid: true },
  { id: MOSS_ROCK, name: 'Emerald Mossrock', tones: ['#2f5238', '#3f6b46', '#528757', '#6aa46a'], ore: 'stone', solid: true },
  { id: OBSIDIAN, name: 'Ancient Obsidian', tones: ['#181428', '#252039', '#332c4e', '#4a3f6c'], ore: 'stone', solid: true },
  { id: POOL, name: 'Crystal Pool', tones: ['#123a52', '#1d5d78', '#2f88a0', '#63c8d8'], ore: 'stone', solid: true, glows: '#7fe6ff' },
];

/** The valley's four mini-biomes, named for the dossier and shown in the HUD. */
export const BIOMES = [
  { key: 'sand', name: 'Golden Sandstone Cliffs', accent: '#f0bd74' },
  { key: 'moss', name: 'Mossy Emerald Terraces', accent: '#7cc06a' },
  { key: 'pool', name: 'Reflective Crystal Pools', accent: '#63c8d8' },
  { key: 'ruin', name: 'Ancient Obsidian Ruins', accent: '#8f7bff' },
];

/**
 * The sun's arc. The sun slider (and Q / E) moves continuously through these four presets; `light`
 * is the direction the white sunbeams travel (0 north, 1 east, 2 south, 3 west), `elev` the sun's
 * sine of elevation, which sets shadow length, and `sky` the five stops of the sky gradient.
 */
export const SUN_PHASES = [
  { key: 'dawn', name: 'Dawn', light: 3, dir: 'west', elev: 0.2, sun: '#ffd9a8', water: '#ffb98a', haze: '255,170,120', sky: ['#150c34', '#452155', '#b05a6b', '#f2a26a', '#ffe0ae'] },
  { key: 'noon', name: 'Noon', light: 0, dir: 'north', elev: 1, sun: '#ffffff', water: '#9ff2e4', haze: '220,255,235', sky: ['#071a36', '#124066', '#2f7f9e', '#8fd8cf', '#f0fff6'] },
  { key: 'golden', name: 'Golden Hour', light: 1, dir: 'east', elev: 0.38, sun: '#ffcf82', water: '#ffc27a', haze: '255,175,100', sky: ['#1a0b28', '#4a1d48', '#9a4550', '#e08a4f', '#ffd08a'] },
  { key: 'sunset', name: 'Sunset', light: 2, dir: 'south', elev: 0.12, sun: '#ff8f6a', water: '#ff8f7a', haze: '255,120,90', sky: ['#100720', '#34123f', '#6f2049', '#c1443f', '#ff9a63'] },
];

/** The three Biome Shrines. `base` is the tide height that drowns each one. */
export const SHRINES = [
  { key: 'sand', name: 'Ruby Mesa Shrine', short: 'Ruby', x: 30, z: 10, base: 5, color: '#ff5470' },
  { key: 'moss', name: 'Emerald Terrace Shrine', short: 'Emerald', x: 10, z: 10, base: 5, color: '#4ee08a' },
  { key: 'pool', name: 'Sapphire Pool Shrine', short: 'Sapphire', x: 30, z: 30, base: 3, color: '#5aa8ff' },
];

/** The Grand Sunspire at the valley's heart; it wakes when all three shrines burn. */
export const SUNSPIRE = { x: 20, z: 20 };

/** The hotbar, in key order. `cost` is what one placement spends from the carried resources. */
export const HOTBAR = [
  { kind: 'pick', name: 'Pickaxe', cost: null },
  { kind: 'stone', name: 'Stone', cost: { stone: 1 } },
  { kind: 'mirror', name: 'Mirror', cost: { crystal: 1 } },
  { kind: 'prism', name: 'Splitter', cost: { prism: 1 } },
  { kind: 'converger', name: 'Converger', cost: { crystal: 1, prism: 1 } },
];

/** The resources a run starts with: enough for a full RGB convergence puzzle. */
export const START_CARRIED = { stone: 14, crystal: 9, prism: 7 };

/** Score awards. */
export const SCORE = { shrine: 900, converger: 120, mirror: 30, prism: 45, dig: 6, ore: 18, win: 1500, drown: -40 };

/** The shadow-tide's colours, shared by the renderer and the HUD. */
export const TIDE_COLORS = { deep: '#0b0620', mid: '#241348', foam: '#8f7bff', glow: '#b48bff' };
