# Sunprism Valley

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/Ouplanetearth/Makefun-Job3-Sunprism/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/Ouplanetearth/Makefun-Job3-Sunprism/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

**Sunprism Valley** is a voxel light sandbox with a spectrum-reforging twist. White sunbeams rake across a four-biome valley along the live sun arc; you raise mirrors to steer them, split them into ruby, emerald and sapphire with prisms, and reunite all three colours in a Color Converger to fire a Golden Superbeam. Gold wakes the three Biome Shrines — Ruby Mesa, Emerald Terrace and Sapphire Pool — and waking all three rouses the Grand Sunspire at the valley's heart. All the while the shadow-tide climbs every 22 seconds, drowning low ground and any shrine it reaches.

The v3 update rebuilds the run around the spectrum: a movable sun arc (Dawn, Noon, Golden Hour, Sunset) that changes beam entry and shadow length, three Biome Shrines in place of six relics, prisms that fan three coloured rays, and convergers that reforge them into the gold that actually wakes a shrine. The valley itself is crisper — warm daylight, long sunset shadows, warm bloom and dust motes along every beam, tumbling voxel debris, a live mini-map, a CHAIN multiplier badge and a tide-surge warning, plus a prism-sky aurora over the Valley Awakened finale.

The game is plain static files in `game/` (canvas and ES modules, no library, no network requests) and plays offline in a desktop browser.

## Run it

```sh
node main.ts
```

This copies `game/` and `screenshots/` to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes the dossier. To play locally instead, serve `game/` with `node serve.ts` and open http://localhost:8080.

## Controls

- **WASD / arrow keys** — walk the valley
- **1–5** — pickaxe, stone, mirror, splitter, converger
- **Click** — mine, place, or remove a piece
- **R** — rotate a mirror
- **Q / E** — turn the sun arc back or forward (or drag the HUD slider)
- **Enter** — start or restart a run

## Rules

- Beams travel along the sunline one block above the ground, entering from whichever side the sun stands. A mirror turns a beam 90 degrees; a prism splits white light into ruby (left), emerald (straight) and sapphire (right).
- A Color Converger drinks the coloured rays it catches. Once it has seen all three, it fires a Golden Superbeam out along all four axes, and only gold wakes a shrine.
- Digging crystal yields mirror material, prism-ore yields splitters, and stone builds back what you remove. Convergers cost one crystal and one prism.
- A shrine a Golden Superbeam touches stays lit, and each lit shrine pushes the tide back. The shadow-tide rises with every surge; if it reaches the top of the valley the run is over.
- Each mirror, splitter and converger a beam passes through lengthens its chain; the CHAIN badge and the relic payout both grow with the deepest chain you have lit.
- The valley mini-map marks the Grand Sunspire, all three shrines (their colour when lit), every optic and you.
- Score comes from shrines lit (multiplied by chain), ore mined, light pieces placed and the winning bonus, minus any shrine the tide drowns.
