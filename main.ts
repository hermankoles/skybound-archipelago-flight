// SPDX-License-Identifier: MIT
// Skybound Archipelago hand-in program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ into the output
// directory the grader provides (MAKEFUN_OUTPUT_DIR outside the grader,
// /output inside it) and writes dossier.json there with the vendored
// make.fun library, so the judge reads exactly the files that were handed in.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Create the output subfolders we own; never chmod or chown the output
// root itself, which belongs to the grader.
mkdirSync(join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps for this bounty: only text_max_bytes shapes the dossier
// bytes; the rest refuse an entry the gate would refuse anyway.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const dossier = buildDossier(out, caps);
writeFileSync(join(out, 'dossier.json'), dossier, { mode: 0o644 });
console.log(
  `Skybound Archipelago handed in: game/, screenshots/, dossier.json (${dossier.length} bytes)`,
);
