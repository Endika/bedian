import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  outOfDate,
  renderShared,
  SHARED_SOURCES,
  SHARED_TARGET,
  syncShared,
  withExtensions,
} from '../../scripts/sync-functions-shared.mjs';

const REAL_ROOT = path.resolve(import.meta.dirname, '../..');

describe('the committed copies of the shared code', () => {
  // Mutation instruments the sources in its sandbox, so only the real tree can be compared.
  test.skipIf(process.env.MUTATION_RUN)('are exactly what the sync would write', () => {
    expect(outOfDate(REAL_ROOT)).toStrictEqual([]);
  });

  test('cover the dice domain, the CSPRNG, the server code and the store', () => {
    expect(Object.keys(renderShared(REAL_ROOT)).sort()).toStrictEqual([
      'src/domain/dice/DiceSpec.ts',
      'src/domain/dice/DiceSpecError.ts',
      'src/domain/dice/RollOutcome.ts',
      'src/domain/dice/commitment.ts',
      'src/domain/dice/evaluateSpec.ts',
      'src/domain/dice/outcomeFromFaces.ts',
      'src/domain/dice/parseDiceSpec.ts',
      'src/domain/dice/rollDice.ts',
      'src/domain/shared/Rng.ts',
      'src/domain/shared/lists.ts',
      'src/infrastructure/random/cryptoRng.ts',
      'src/infrastructure/supabase/serverRollStore.ts',
      'src/server/auth.ts',
      'src/server/dice/ports.ts',
      'src/server/dice/revealHandler.ts',
      'src/server/dice/rollBody.ts',
      'src/server/dice/rollHandler.ts',
      'src/server/dice/rollHttp.ts',
      'src/server/env.ts',
    ]);
    expect(SHARED_SOURCES).toContain('src/server');
    expect(SHARED_TARGET).toBe('supabase/functions/_shared');
  });

  test('only ever import files that are copied too', () => {
    const copied = new Set(Object.keys(renderShared(REAL_ROOT)));
    for (const [file, content] of Object.entries(renderShared(REAL_ROOT))) {
      for (const [, specifier] of content.matchAll(/\bfrom\s+'(\.{1,2}\/[^']+)'/g)) {
        const target = path.posix.normalize(
          path.posix.join(path.posix.dirname(file), specifier as string),
        );
        expect([file, target, copied.has(target)]).toStrictEqual([file, target, true]);
      }
    }
  });
});

describe('withExtensions', () => {
  test('adds .ts to relative imports and exports, keeping the quotes and the rest', () => {
    const source = [
      "import { a } from './a';",
      "import type { B } from '../b/c';",
      "export { d } from '../../d';",
      "import e from './e.ts';",
      "import { f } from 'npm:f';",
      "import { g } from '@scope/g';",
      'const text = "from \'./not-an-import\'";',
    ].join('\n');
    expect(withExtensions(source)).toBe(
      [
        "import { a } from './a.ts';",
        "import type { B } from '../b/c.ts';",
        "export { d } from '../../d.ts';",
        "import e from './e.ts';",
        "import { f } from 'npm:f';",
        "import { g } from '@scope/g';",
        'const text = "from \'./not-an-import\'";',
      ].join('\n'),
    );
  });

  test('also rewrites imports for side effects and dynamic imports', () => {
    expect(
      withExtensions("import './x';\nconst m = await import('./y');\nawait import('npm:z');"),
    ).toBe("import './x.ts';\nconst m = await import('./y.ts');\nawait import('npm:z');");
  });

  test('leaves alone what only looks like an import in the middle of a line', () => {
    const source = [
      "// see import { a } from './a'",
      "// see export { d } from './d'",
      "// see import './x'",
    ].join('\n');
    expect(withExtensions(source)).toBe(source);
  });

  test('copes with any spacing after from, import and import(', () => {
    expect(
      withExtensions("export { a } from  './a';\nimport  './x';\nconst m = import(\n  './y');"),
    ).toBe("export { a } from  './a.ts';\nimport  './x.ts';\nconst m = import(\n  './y.ts');");
  });

  test('rewrites parent folders and names of any length in every kind of import', () => {
    expect(
      withExtensions(
        "import { a } from '../abc';\nimport '../xyz';\nconst m = import('../yz');\nconst n = import('./yz');\nimport './xyz';",
      ),
    ).toBe(
      "import { a } from '../abc.ts';\nimport '../xyz.ts';\nconst m = import('../yz.ts');\nconst n = import('./yz.ts');\nimport './xyz.ts';",
    );
  });

  test('handles imports that span several lines', () => {
    expect(withExtensions("import {\n  a,\n  b,\n} from './x';")).toBe(
      "import {\n  a,\n  b,\n} from './x.ts';",
    );
  });
});

describe('syncShared', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'sync-'));
    const write = (file: string, content: string) => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), content);
    };
    write('src/domain/dice/a.ts', "import { b } from './b';\n");
    write('src/domain/dice/deep/b.ts', 'export const b = 1;\n');
    write('src/domain/shared/Rng.ts', 'export type Rng = 1;\n');
    write('src/domain/shared/lists.ts', 'export const sum = 1;\n');
    write('src/domain/shared/other.ts', 'export const other = 1;\n');
    write('src/infrastructure/random/cryptoRng.ts', 'export const c = 1;\n');
    write('src/infrastructure/supabase/serverRollStore.ts', 'export const s = 1;\n');
    write('src/server/dice/x.ts', 'export const x = 1;\n');
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const copy = (file: string) => readFileSync(path.join(root, SHARED_TARGET, file), 'utf-8');

  test('writes every copy with a header that says where it came from and how to refresh it', () => {
    const changed = syncShared(root);
    expect(changed).toHaveLength(7);
    expect(copy('src/domain/dice/a.ts')).toBe(
      "// Generated from src/domain/dice/a.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.\nimport { b } from './b.ts';\n",
    );
    expect(copy('src/domain/dice/deep/b.ts')).toContain('export const b = 1;');
    expect(() => copy('src/domain/shared/other.ts')).toThrow();
  });

  test('changes nothing the second time', () => {
    syncShared(root);
    expect(syncShared(root)).toStrictEqual([]);
    expect(outOfDate(root)).toStrictEqual([]);
  });

  test('rewrites a copy that was edited and reports it', () => {
    syncShared(root);
    writeFileSync(path.join(root, SHARED_TARGET, 'src/server/dice/x.ts'), 'tampered');
    expect(outOfDate(root)).toStrictEqual(['src/server/dice/x.ts']);
    expect(syncShared(root)).toStrictEqual(['src/server/dice/x.ts']);
    expect(copy('src/server/dice/x.ts')).toContain('export const x = 1;');
  });

  test('reports a source that has no copy yet', () => {
    expect(outOfDate(root)).toHaveLength(7);
  });

  test('removes a copy whose source is gone, and says so', () => {
    syncShared(root);
    rmSync(path.join(root, 'src/server/dice/x.ts'));
    expect(outOfDate(root)).toStrictEqual(['src/server/dice/x.ts']);
    expect(syncShared(root)).toStrictEqual(['src/server/dice/x.ts']);
    expect(() => copy('src/server/dice/x.ts')).toThrow();
  });

  test('has nothing to remove when the target does not exist', () => {
    expect(outOfDate(root)).toHaveLength(7);
    expect(syncShared(root)).toHaveLength(7);
  });
});
