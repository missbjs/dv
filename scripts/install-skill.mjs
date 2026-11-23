#!/usr/bin/env node
// Copies the bundled dv skill into the user's agent skill folders on install.
// Runs via the "prepare" script (fires after `pnpm i -g github:missbjs/dv`).
import { copyFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'bundled-skills', 'dv', 'SKILL.md');

// Destination folders that read ~/.<agent>/skills/<name>/SKILL.md
const targets = [join(homedir(), '.claude'), join(homedir(), '.codex')];

for (const root of targets) {
  try {
    const dir = join(root, 'skills', 'dv');
    mkdirSync(dir, { recursive: true });
    copyFileSync(src, join(dir, 'SKILL.md'));
    console.log(`[dv] skill installed -> ${join(root, 'skills', 'dv', 'SKILL.md')}`);
  } catch (err) {
    // Non-fatal: skill folder may be unwritable; dv itself still works.
    console.warn(`[dv] could not install skill to ${root}: ${err.message}`);
  }
}
