import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { afterEach, describe, expect, test } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const SOURCE_FILE = /\.(ts|tsx)$/;
const IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g;

const SECRET_NAMES = [
  'service_role',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_ACCESS_TOKEN',
  'SUPABASE_DB_PASSWORD',
];

function filesUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
}

function importsOf(file: string): string[] {
  return [...readFileSync(file, 'utf-8').matchAll(IMPORT)].map((match) => match[1] as string);
}

/** Every `[file, import]` pair under the given folders of `src`. */
function importsUnder(...folders: string[]): [string, string][] {
  return folders
    .flatMap((folder) => filesUnder(path.join(ROOT, 'src', folder)))
    .filter((file) => SOURCE_FILE.test(file))
    .flatMap((file) =>
      importsOf(file).map((specifier): [string, string] => [path.relative(ROOT, file), specifier]),
    );
}

function reachesFolder(file: string, specifier: string, folder: string): boolean {
  if (!specifier.startsWith('.')) return specifier.includes(`src/${folder}`);
  const target = path.resolve(ROOT, path.dirname(file), specifier);
  return (
    target === path.join(ROOT, 'src', folder) ||
    target.startsWith(path.join(ROOT, 'src', folder, path.sep))
  );
}

/** What names the local game master bridge and its development panel: its adapter, header, dev paths, token file, address, calls path, the panel's route, component, export name and styles. */
const BRIDGE_MARKERS = [
  'createBridgeGm',
  'X-Bridge-Token',
  '__gm-bridge',
  'gm-bridge-token',
  '127.0.0.1:8787',
  'bridgeProtocol',
  '/calls',
  '/dev/ia',
  'AiDevPanel',
  'ia-llamadas',
  'ai-dev-call',
];

function findNames(directory: string, names: readonly string[]): string[] {
  return filesUnder(directory).flatMap((file) => {
    const content = readFileSync(file, 'utf-8');
    return names
      .filter((name) => content.includes(name))
      .map((name) => `${path.relative(directory, file)}: ${name}`);
  });
}

const findSecrets = (directory: string) => findNames(directory, SECRET_NAMES);

describe('the import scanner', () => {
  test('sees static, dynamic and side-effect imports and nothing else', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'arch-'));
    const file = path.join(dir, 'a.ts');
    writeFileSync(
      file,
      [
        "import { a } from './a';",
        "import type { B } from '../b';",
        "import './c';",
        "const d = await import('./d');",
        "export { e } from './e';",
        "const text = 'from nowhere';",
      ].join('\n'),
    );
    expect(importsOf(file)).toStrictEqual(['./a', '../b', './c', './d', './e']);
    rmSync(dir, { recursive: true });
  });

  test('knows when a relative path ends up inside a folder of src', () => {
    expect(reachesFolder('src/ui/a.ts', '../server/dice/x', 'server')).toBe(true);
    expect(reachesFolder('src/ui/a/b.ts', '../../server', 'server')).toBe(true);
    expect(reachesFolder('src/ui/a.ts', '../servers/x', 'server')).toBe(false);
    expect(reachesFolder('src/ui/a.ts', './server', 'server')).toBe(false);
    expect(reachesFolder('src/ui/a.ts', 'src/server/x', 'server')).toBe(true);
    expect(reachesFolder('src/ui/a.ts', 'preact', 'server')).toBe(false);
  });
});

describe('the layers', () => {
  test('there is code to look at', () => {
    expect(importsUnder('ui').length).toBeGreaterThan(50);
    expect(importsUnder('application').length).toBeGreaterThan(20);
    expect(importsUnder('domain').length).toBeGreaterThan(20);
  });

  test('the domain and the application know nothing of the content, the adapters or the screens', () => {
    const outer = ['content', 'infrastructure', 'composition', 'bootstrap', 'ui'];
    const offenders = importsUnder('domain', 'application').filter(([file, specifier]) =>
      outer.some((folder) => reachesFolder(file, specifier, folder)),
    );
    expect(offenders).toStrictEqual([]);
  });

  test('the domain and the application are given the ids they write, never make them up', () => {
    const offenders = ['domain', 'application']
      .flatMap((folder) => filesUnder(path.join(ROOT, 'src', folder)))
      .filter((file) => readFileSync(file, 'utf-8').includes('randomUUID'))
      .map((file) => path.relative(ROOT, file));
    expect(offenders).toStrictEqual([]);
  });

  test('the domain does not know the application', () => {
    const offenders = importsUnder('domain').filter(([file, specifier]) =>
      reachesFolder(file, specifier, 'application'),
    );
    expect(offenders).toStrictEqual([]);
  });

  test('ui, application and domain never import the server code', () => {
    const offenders = importsUnder('ui', 'application', 'domain', 'bootstrap').filter(
      ([file, specifier]) => reachesFolder(file, specifier, 'server'),
    );
    expect(offenders).toStrictEqual([]);
  });

  test('nothing in src imports the service role stores or the R2 client: only the Edge Functions and the server composition do', () => {
    const offenders = importsUnder('.')
      .filter(([file]) => !file.startsWith(path.join('src', 'composition') + path.sep))
      .filter(([, specifier]) =>
        /serverRollStore|serverBoardStore|serverCombatStore|serverFighters|serverAssetStore|serverAiLedger|r2ObjectStorage/.test(
          specifier,
        ),
      );
    expect(offenders).toStrictEqual([]);
  });

  test('nothing outside the local bridge imports it', () => {
    const offenders = importsUnder('.')
      .filter(([file]) => !file.startsWith(path.join('src', 'dev') + path.sep))
      .filter(([file, specifier]) => reachesFolder(file, specifier, 'dev'));
    expect(offenders).toStrictEqual([]);
  });

  test('only the local bridge imports the server composition', () => {
    const offenders = importsUnder('.')
      .filter(([file]) => !/^src[\\/](dev|composition)[\\/]/.test(file))
      .filter(([file, specifier]) => reachesFolder(file, specifier, 'composition'));
    expect(offenders).toStrictEqual([]);
  });

  test('the supabase client library is imported only by the infrastructure', () => {
    const offenders = importsUnder('ui', 'application', 'domain', 'bootstrap', 'server', 'content')
      .filter(
        ([, specifier]) =>
          specifier === '@supabase/supabase-js' || specifier.startsWith('@supabase/supabase-js/'),
      )
      .map(([file]) => file);
    expect(offenders).toStrictEqual([]);
  });

  test('the server code depends on the domain and itself, not on the app', () => {
    const offenders = importsUnder('server').filter(
      ([file, specifier]) =>
        reachesFolder(file, specifier, 'ui') ||
        reachesFolder(file, specifier, 'application') ||
        reachesFolder(file, specifier, 'infrastructure'),
    );
    expect(offenders).toStrictEqual([]);
  });
});

describe('the secret scanner', () => {
  const made: string[] = [];
  afterEach(() => {
    for (const dir of made.splice(0)) rmSync(dir, { recursive: true });
  });

  test('finds every secret name in any file of any depth', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dist-'));
    made.push(dir);
    mkdirSync(path.join(dir, 'assets'));
    writeFileSync(path.join(dir, 'assets', 'app.js'), 'const k = "service_role";');
    writeFileSync(path.join(dir, 'index.html'), 'SUPABASE_SERVICE_ROLE_KEY SUPABASE_ACCESS_TOKEN');
    writeFileSync(path.join(dir, 'clean.js'), 'const anon = 1;');
    writeFileSync(path.join(dir, 'db.txt'), 'SUPABASE_DB_PASSWORD');
    expect(findSecrets(dir).sort()).toStrictEqual([
      'assets/app.js: service_role',
      'db.txt: SUPABASE_DB_PASSWORD',
      'index.html: SUPABASE_ACCESS_TOKEN',
      'index.html: SUPABASE_SERVICE_ROLE_KEY',
    ]);
  });
});

describe('the bridge scanner', () => {
  test('finds each marker in any file of any depth', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dist-'));
    try {
      mkdirSync(path.join(dir, 'assets'));
      writeFileSync(path.join(dir, 'assets', 'app.js'), 'x = createBridgeGm; y = "X-Bridge-Token"');
      writeFileSync(path.join(dir, 'index.html'), 'fetch("/__gm-bridge/token") .gm-bridge-token');
      writeFileSync(
        path.join(dir, 'other.js'),
        'u = "http://127.0.0.1:8787"; import "./bridgeProtocol"',
      );
      writeFileSync(
        path.join(dir, 'panel.js'),
        'fetch(base + "/calls"); path = "/dev/ia"; AiDevPanel; "ia-llamadas-"; ".ai-dev-call"',
      );
      writeFileSync(path.join(dir, 'clean.js'), 'const bridge = 1;');
      expect(findNames(dir, BRIDGE_MARKERS).sort()).toStrictEqual([
        'assets/app.js: X-Bridge-Token',
        'assets/app.js: createBridgeGm',
        'index.html: __gm-bridge',
        'index.html: gm-bridge-token',
        'other.js: 127.0.0.1:8787',
        'other.js: bridgeProtocol',
        'panel.js: /calls',
        'panel.js: /dev/ia',
        'panel.js: AiDevPanel',
        'panel.js: ai-dev-call',
        'panel.js: ia-llamadas',
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the build', () => {
  test('contains neither the service role nor the names of the secrets, nor any of the local game master bridge', async () => {
    const outDir = mkdtempSync(path.join(tmpdir(), 'bedian-dist-'));
    try {
      await build({ root: ROOT, logLevel: 'silent', build: { outDir, emptyOutDir: true } });
      expect(filesUnder(outDir).length).toBeGreaterThan(5);
      expect(findSecrets(outDir)).toStrictEqual([]);
      expect(findNames(outDir, BRIDGE_MARKERS)).toStrictEqual([]);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  }, 180_000);
});
