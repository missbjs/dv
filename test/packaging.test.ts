import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { listProfiles } from '../src/profiles.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const readJSON = (file: string) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
const normalize = (bins: Record<string, string>) => Object.fromEntries(
  Object.entries(bins).map(([name, file]) => [name, file.replace(/^\.\//, '')]),
);

describe('fixed-profile package entry points', () => {
  it('keeps package and lockfile bins identical to the 128-profile registry', () => {
    const pinned = Object.fromEntries(listProfiles().map(({ name }) => [name, `bin/${name}.cjs`]));
    expect(Object.keys(pinned)).toHaveLength(128);
    // `dv` is only the npx dispatcher (`npx github:missbjs/dv dv60 …`): it
    // demands a dvN first argument and is never a profile itself.
    expect(pinned).not.toHaveProperty('dv');
    const expected = { dv: 'bin/dv.cjs', ...pinned };
    expect(normalize(readJSON('package.json').bin)).toEqual(expected);
    expect(normalize(readJSON('package-lock.json').packages[''].bin)).toEqual(expected);
    expect(expected).not.toHaveProperty('dv129');
  });

  const runDispatcher = (argv: string[]) => {
    const source = readFileSync(path.join(root, 'bin', 'dv.cjs'), 'utf8');
    const env: Record<string, string> = {};
    const proc = {
      env, argv: ['node', 'dv', ...argv],
      exit: vi.fn((code: number) => { throw new Error(`exit ${code}`); }),
    };
    const require = vi.fn();
    let error: unknown;
    try { runInNewContext(source, { process: proc, require, console: { error: () => {} } }); } catch (e) { error = e; }
    return { env, proc, require, error };
  };

  it('dv dispatcher pins the dvN given as first argument and drops it from argv', () => {
    const { env, proc, require, error } = runDispatcher(['dv60', 'status', '--tab', 'x']);
    expect(error).toBeUndefined();
    expect(env.DV_BIN_NAME).toBe('dv60');
    expect(proc.argv).toEqual(['node', 'dv', 'status', '--tab', 'x']);
    expect(require).toHaveBeenCalledExactlyOnceWith('../dist/cli.js');
  });

  it.each([[[]], [['status']], [['dv0']], [['dv129', 'status']], [['dv060']], [['--profile', 'dv1']]])(
    'dv dispatcher refuses %j without loading the CLI', argv => {
      const { env, require, error } = runDispatcher(argv);
      expect(String(error)).toContain('exit 1');
      expect(env.DV_BIN_NAME).toBeUndefined();
      expect(require).not.toHaveBeenCalled();
    },
  );

  it.each(Array.from({ length: 128 }, (_, i) => `dv${i + 1}`))(
    '%s wrapper literally pins its own name before loading the CLI', name => {
      const source = readFileSync(path.join(root, 'bin', `${name}.cjs`), 'utf8');
      expect(source).toContain(`process.env.DV_BIN_NAME = '${name}';`);
      const env = { DV_BIN_NAME: 'dv1' };
      const require = vi.fn((file: string) => {
        expect(env.DV_BIN_NAME).toBe(name);
        expect(file).toBe('../dist/cli.js');
      });
      // Execute just the wrapper with a stub loader: never import the real CLI,
      // spawn a subprocess, or access any Chrome profile.
      runInNewContext(source, { process: { env }, require });
      expect(require).toHaveBeenCalledExactlyOnceWith('../dist/cli.js');
      expect(env.DV_BIN_NAME).toBe(name);
    },
  );
});
