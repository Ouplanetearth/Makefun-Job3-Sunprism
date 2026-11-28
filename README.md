# Sunprism Valley

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/Ouplanetearth/Makefun-Job3-Sunprism/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/Ouplanetearth/Makefun-Job3-Sunprism/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

**Sunprism Valley** is a voxel sandbox with a light-bending twist. A Sky Obelisk pours golden sunbeams across the high sunline; you dig crystal and prism-ore out of the valley, raise and rotate mirrors, and split the light with prisms until every beam reaches one of six Sun Relics. All the while the shadow-tide climbs from the valley floor every 15 seconds, drowning low ground and any relic it reaches. Wake all six relics before the dark swallows the valley.

The v2 update sharpens the valley: crisp voxel corner ambient occlusion, a warmer sunset sky, volumetric golden bloom and drifting dust motes along every beam, pulsing crystalline halos on lit relics, and shimmering indigo ripples on the rising tide. Digging now throws tumbling voxel debris, prisms visibly fan their rays into golden and amber branches, and the HUD adds a live valley mini-map, a CHAIN multiplier badge and a surge warning bar alongside the victory breakdown.

The game is plain static files in `game/` (canvas and ES modules, no library, no network requests) and plays offline in a desktop browser.

## Run it

```sh
node main.ts
```

This copies `game/` and `screenshots/` to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes the dossier. To play locally instead, serve `game/` with `node serve.ts` and open http://localhost:8080.

## Controls

- **WASD / arrow keys** — walk the valley
- **1–5** — pickaxe, stone, mirror, prism, sun torch
- **Click** — mine, place, or remove a piece
- **R** — rotate a mirror
- **Enter** — start or restart a run

## Rules

- Beams travel along the sunline one block above the ground. A mirror turns a beam 90 degrees; a prism splits it in two.
- Digging crystal yields mirror material, prism-ore yields splitters, and stone builds back what you remove.
- A relic that a beam touches stays lit forever. The shadow-tide rises with each surge, and if it reaches the sunline the run is over.
- Each mirror and prism a beam passes through lengthens its chain; the live CHAIN badge and the relic payout both grow with the deepest chain you have lit.
- The valley mini-map marks the Sky Obelisk, all six relics (gold when lit, slate when not), every mirror and prism, and you.
- Score comes from relics lit, ore mined, and light pieces placed, with a bonus for finishing the valley.
