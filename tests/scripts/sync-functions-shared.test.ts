import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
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

/** Every file a function uploads: its entry point and whatever it reaches through relative imports. */
function reachedFrom(entry: string, reached = new Set<string>()): Set<string> {
  if (reached.has(entry)) return reached;
  reached.add(entry);
  if (entry.endsWith('.json')) return reached;
  const imports = readFileSync(entry, 'utf-8').matchAll(
    /(?:\bfrom|^import|\bimport\()\s*'(\.{1,2}\/[^']+)'/gm,
  );
  for (const [, specifier] of imports) {
    reachedFrom(path.join(path.dirname(entry), specifier as string), reached);
  }
  return reached;
}

describe('the size of the functions', () => {
  const FUNCTIONS = path.join(REAL_ROOT, 'supabase/functions');
  // Supabase rejects a deploy over 5 MB, and it counts some 900 bytes of headers for each file.
  const LIMIT = 4_800_000;
  const HEADERS = 900;

  const names = readdirSync(FUNCTIONS).filter((name) => !name.startsWith('_'));

  test.skipIf(process.env.MUTATION_RUN).each(names)('leaves room to deploy %s', (name) => {
    const files = [...reachedFrom(path.join(FUNCTIONS, name, 'index.ts'))];
    const size = files.reduce((total, file) => total + statSync(file).size + HEADERS, 0);
    expect(size).toBeLessThan(LIMIT);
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

  test('keeps the extension of an import of data, and its attributes', () => {
    const source = "const m = import('./x.json', { with: { type: 'json' } });";
    expect(withExtensions(source)).toBe(source);
  });

  test('adds .ts to a name with .ts or .json only in the middle', () => {
    expect(withExtensions("import { a } from './rows.tsv';")).toBe(
      "import { a } from './rows.tsv.ts';",
    );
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

const isFile = (entry: string) => /\.(ts|json)$/.test(entry);

describe('syncShared', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'sync-'));
    const write = (file: string, content: string) => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), content);
    };
    write('src/application/ai/GameMasterAI.ts', 'export const a = 1;\n');
    write('src/application/ai/gmTools.ts', 'export const t = 1;\n');
    write('src/application/ai/narration.ts', 'export const n = 1;\n');
    write('src/application/ai/renderAmbient.ts', 'export const r = 1;\n');
    write('src/content/ambient/index.ts', 'export const a = 1;\n');
    write('src/content/ambient/scripts.es.json', '[]\n');
    write('src/content/creatures/images.ts', 'export const i = 1;\n');
    write('src/content/people/portraits.ts', 'export const p = 1;\n');
    write('src/domain/ambient/x.ts', 'export const x = 1;\n');
    write('src/application/ai/GmGateway.ts', 'export const client = 1;\n');
    write('src/application/board/MapRepository.ts', 'export const r = 1;\n');
    write('src/application/board/fogCodec.ts', 'export const f = 1;\n');
    write('src/application/board/mapCodec.ts', 'export const c = 1;\n');
    write('src/application/board/other.ts', 'export const o = 1;\n');
    write('src/domain/shared/schema.ts', 'export const s = 1;\n');
    write('src/composition/composeGm.ts', 'export const compose = 1;\n');
    write('src/infrastructure/supabase/serverBoardStore.ts', 'export const b = 1;\n');
    write('src/domain/board/g.ts', 'export const g = 1;\n');
    write('src/domain/mechanics/MovementPolicy.ts', 'export type M = 1;\n');
    write('src/domain/mechanics/VisionPolicy.ts', 'export type V = 1;\n');
    write('src/domain/mechanics/srd/srdMovement.ts', 'export const m = 1;\n');
    write('src/domain/mechanics/srd/srdVision.ts', 'export const v = 1;\n');
    write('src/domain/mechanics/Other.ts', 'export const o = 1;\n');
    write('src/domain/ai/l.ts', 'export const l = 1;\n');
    write('src/domain/campaign/dossier/d.ts', 'export const d = 1;\n');
    write('src/domain/campaign/proposal/p.ts', 'export const p = 1;\n');
    write('src/domain/campaign/turn/t.ts', 'export const t = 1;\n');
    write('src/application/board/generated/x.ts', 'export const x = 1;\n');
    write('src/application/campaign/companion/x.ts', 'export const x = 1;\n');
    write('src/application/character/companion/x.ts', 'export const x = 1;\n');
    write('src/application/character/levelUp/x.ts', 'export const x = 1;\n');
    write('src/application/character/wizard/x.ts', 'export const x = 1;\n');
    write('src/application/compendium/x.ts', 'export const x = 1;\n');
    write('src/domain/campaign/companion/x.ts', 'export const x = 1;\n');
    write('src/domain/assets/h.ts', 'export const h = 1;\n');
    write('src/domain/dice/a.ts', "import { b } from './b';\n");
    write('src/domain/dice/deep/b.ts', 'export const b = 1;\n');
    write('src/domain/shared/Rng.ts', 'export type Rng = 1;\n');
    write('src/domain/shared/lists.ts', 'export const sum = 1;\n');
    write('src/domain/shared/other.ts', 'export const other = 1;\n');
    write('src/infrastructure/ai/jsonShape.ts', 'export const j = 1;\n');
    write('src/infrastructure/ai/narrationReply.ts', 'export const n = 1;\n');
    write('src/infrastructure/ai/toolSchema.ts', 'export const ts = 1;\n');
    write('src/infrastructure/ai/scriptedGameMaster.ts', 'export const g = 1;\n');
    write('src/infrastructure/ai/unavailableGameMaster.ts', 'export const u = 1;\n');
    write('src/infrastructure/ai/bedrockGameMaster.ts', 'export const bedrock = 1;\n');
    write('src/infrastructure/ai/localGameMaster.ts', 'export const local = 1;\n');
    write('src/infrastructure/supabase/serverAiLedger.ts', 'export const l = 1;\n');
    write('src/infrastructure/r2/r2ObjectStorage.ts', 'export const r = 1;\n');
    write('src/infrastructure/supabase/serverAssetStore.ts', 'export const a = 1;\n');
    write('src/infrastructure/random/cryptoRng.ts', 'export const c = 1;\n');
    write('src/infrastructure/supabase/serverRollStore.ts', 'export const s = 1;\n');
    write('src/infrastructure/supabase/tokenRow.ts', 'export const row = 1;\n');
    write('src/server/dice/x.ts', 'export const x = 1;\n');
    write('src/domain/character/c.ts', 'export const c = 1;\n');
    write('src/domain/combat/c.ts', 'export const c = 1;\n');
    write('src/domain/rules/r.ts', 'export const r = 1;\n');
    for (const file of SHARED_SOURCES.filter(isFile)) {
      if (!existsSync(path.join(root, file))) {
        write(file, file.endsWith('.json') ? '{ "data": 1 }\n' : 'export const s = 1;\n');
      }
    }
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const everyCopy = () => Object.keys(renderShared(root));
  const copy = (file: string) => readFileSync(path.join(root, SHARED_TARGET, file), 'utf-8');

  test('writes every copy with a header that says where it came from and how to refresh it', () => {
    const changed = syncShared(root);
    expect(changed).toStrictEqual(everyCopy());
    expect(changed).toEqual(expect.arrayContaining(SHARED_SOURCES.filter(isFile)));
    expect(copy('src/domain/dice/a.ts')).toBe(
      "// Generated from src/domain/dice/a.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.\nimport { b } from './b.ts';\n",
    );
    expect(copy('src/domain/dice/deep/b.ts')).toContain('export const b = 1;');
    expect(() => copy('src/domain/shared/other.ts')).toThrow();
    expect(() => copy('src/infrastructure/ai/localGameMaster.ts')).toThrow();
    expect(() => copy('src/application/ai/GmGateway.ts')).toThrow();
  });

  test('copies the data without a header, as JSON has no comments, and without its spaces', () => {
    syncShared(root);
    expect(copy('src/content/srd-5.2/classes.json')).toBe('{"data":1}\n');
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
    expect(outOfDate(root)).toStrictEqual(everyCopy());
  });

  test('removes a copy whose source is gone, and says so', () => {
    syncShared(root);
    rmSync(path.join(root, 'src/server/dice/x.ts'));
    expect(outOfDate(root)).toStrictEqual(['src/server/dice/x.ts']);
    expect(syncShared(root)).toStrictEqual(['src/server/dice/x.ts']);
    expect(() => copy('src/server/dice/x.ts')).toThrow();
  });

  test('has nothing to remove when the target does not exist', () => {
    expect(outOfDate(root)).toStrictEqual(everyCopy());
    expect(syncShared(root)).toStrictEqual(everyCopy());
  });
});
