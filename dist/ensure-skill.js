// First-run skill installer. pnpm >=10 blocks install scripts for git-hosted
// deps (ERR_PNPM_GIT_DEP_PREPARE_NOT_ALLOWED), so prepare/ may never run.
// Instead, sync the bundled skill to the user's agent skill folders on the
// first dvN invocation. Content-checked and non-fatal: runs ~1ms once the
// files match, and any failure just skips installation.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const SKILL_REL = join('bundled-skills', 'dv', 'SKILL.md');
let done = false;
export function ensureSkill() {
    if (done)
        return;
    done = true;
    try {
        const src = join(dirname(fileURLToPath(import.meta.url)), '..', SKILL_REL);
        const bundled = readFileSync(src, 'utf8');
        for (const root of [join(homedir(), '.claude'), join(homedir(), '.codex')]) {
            try {
                const dest = join(root, 'skills', 'dv', 'SKILL.md');
                let current = null;
                try {
                    current = readFileSync(dest, 'utf8');
                }
                catch { /* not installed yet */ }
                if (current === bundled)
                    continue; // already current
                mkdirSync(dirname(dest), { recursive: true });
                writeFileSync(dest, bundled);
            }
            catch { /* folder unwritable — skip this target */ }
        }
    }
    catch { /* bundled skill missing (e.g. dev checkout) — skip */ }
}
//# sourceMappingURL=ensure-skill.js.map