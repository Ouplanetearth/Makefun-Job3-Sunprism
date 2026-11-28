// Sunprism Valley v2 entry point (Node 22, standard library only).
//
// The game lives beside this file as plain static files in game/: a canvas and ES modules that a
// desktop browser loads offline, with no library and no network request. This program hands the
// entry in: it mirrors game/ and screenshots/ into the output directory and writes dossier.json,
// the summary the judge reads, using the vendored make.fun library.
//
// Sunprism Valley is a voxel sandbox with a light-bending twist: a Sky Obelisk pours golden sunbeams
// along the sunline, and you dig crystal and prism-ore, raise and rotate mirrors and split light with
// prisms until every one of six Sun Relics is lit, while the shadow-tide climbs from the valley floor.
//
// Run it with `node main.ts`, or serve the game locally with `node serve.ts` and open
// http://localhost:8080. Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

/** Where the game and its screenshots live: beside this file. */
const ENTRY_DIR = fileURLToPath(new URL('.', import.meta.url));

/** Everything the entry needs: its source directories and the caps the dossier is built under. */
const SUNPRISM_CONFIG = {
  gameDir: join(ENTRY_DIR, 'game'),
  screenshotsDir: join(ENTRY_DIR, 'screenshots'),
  outputDir: process.env.MAKEFUN_OUTPUT_DIR ?? '/output',
  // The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the rest make
  // this program refuse an entry the scorer would refuse (more than 4 screenshots or one over
  // 256 KiB; more than 993 files in game/ or 48 MiB of game files, in all, or a path under game/
  // over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its screenshots/ and
  // dossier.json).
  dossierCaps: {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  } as const satisfies DossierCaps,
} as const;

/** Copy a directory's contents into `dstDir`, skipped when `srcDir` does not exist. */
function mirrorDirectory(srcDir: string, dstDir: string): void {
  mkdirSync(dstDir, { recursive: true });
  if (existsSync(srcDir)) cpSync(srcDir, dstDir, { recursive: true });
}

/** Build the entry: mirror the game and its screenshots, then write the dossier. */
function runEntry(): void {
  const { gameDir, screenshotsDir, outputDir, dossierCaps } = SUNPRISM_CONFIG;

  mirrorDirectory(gameDir, join(outputDir, 'game'));
  mirrorDirectory(screenshotsDir, join(outputDir, 'screenshots'));

  const dossier = buildDossier(outputDir, dossierCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
}

runEntry();
