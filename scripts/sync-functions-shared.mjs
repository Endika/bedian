import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** What the Edge Functions share with the web app: whole folders and single files under `src`. */
export const SHARED_SOURCES = [
  'src/application/ai/GameMasterAI.ts',
  'src/application/ai/gmTools.ts',
  'src/application/ai/narration.ts',
  'src/application/board/MapRepository.ts',
  'src/application/board/fogCodec.ts',
  'src/application/board/mapCodec.ts',
  'src/application/character/schema.ts',
  'src/composition',
  'src/domain/ai',
  'src/domain/assets',
  'src/domain/board',
  'src/domain/dice',
  'src/domain/mechanics/MovementPolicy.ts',
  'src/domain/mechanics/VisionPolicy.ts',
  'src/domain/mechanics/srd/srdMovement.ts',
  'src/domain/mechanics/srd/srdVision.ts',
  'src/domain/shared/Rng.ts',
  'src/domain/shared/lists.ts',
  'src/infrastructure/ai/bedrockGameMaster.ts',
  'src/infrastructure/ai/jsonShape.ts',
  'src/infrastructure/ai/scriptedGameMaster.ts',
  'src/infrastructure/ai/toolSchema.ts',
  'src/infrastructure/ai/unavailableGameMaster.ts',
  'src/infrastructure/r2/r2ObjectStorage.ts',
  'src/infrastructure/random/cryptoRng.ts',
  'src/infrastructure/supabase/serverAiLedger.ts',
  'src/infrastructure/supabase/serverAssetStore.ts',
  'src/infrastructure/supabase/serverBoardStore.ts',
  'src/infrastructure/supabase/serverRollStore.ts',
  'src/infrastructure/supabase/tokenRow.ts',
  'src/server',
];

export const SHARED_TARGET = 'supabase/functions/_shared';

const HEADER = (source) =>
  `// Generated from ${source} by scripts/sync-functions-shared.mjs. Do not edit: run \`npm run functions:sync\`.\n`;

function listFiles(directory, root) {
  return readdirSync(directory, { withFileTypes: true, recursive: true })
    .filter((item) => item.isFile())
    .map((item) => path.relative(root, path.join(item.parentPath, item.name)));
}

/** Deno wants the extension in relative imports; the web app's imports have none. */
export function withExtensions(source) {
  const extend = (_, start, specifier, end) =>
    `${start}${specifier.endsWith('.ts') ? specifier : `${specifier}.ts`}${end}`;
  return source
    .replace(/^((?:import|export)\b[^;]*?\bfrom\s+')(\.{1,2}\/[^']*)(')/gm, extend)
    .replace(/^(import\s+')(\.{1,2}\/[^']*)(')/gm, extend)
    .replace(/(\bimport\(\s*')(\.{1,2}\/[^']*)(')/g, extend);
}

/** The files the function folder should hold, as `{ [path under the target]: content }`. */
export function renderShared(root) {
  const rendered = {};
  for (const entry of SHARED_SOURCES) {
    const files = entry.endsWith('.ts') ? [entry] : listFiles(path.join(root, entry), root);
    for (const file of files) {
      const content = readFileSync(path.join(root, file), 'utf-8');
      rendered[file] = HEADER(file) + withExtensions(content);
    }
  }
  return rendered;
}

/** Writes the copies and removes the ones no longer shared. Returns the paths that changed. */
export function syncShared(root) {
  const rendered = renderShared(root);
  const target = path.join(root, SHARED_TARGET);
  const changed = [];
  for (const [file, content] of Object.entries(rendered)) {
    const destination = path.join(target, file);
    if (readFileOrNull(destination) !== content) {
      mkdirSync(path.dirname(destination), { recursive: true });
      writeFileSync(destination, content);
      changed.push(file);
    }
  }
  for (const stale of staleFiles(root, rendered)) {
    rmSync(path.join(target, stale));
    changed.push(stale);
  }
  return changed;
}

/** The paths where the committed copies differ from what `syncShared` would write. */
export function outOfDate(root) {
  const rendered = renderShared(root);
  const target = path.join(root, SHARED_TARGET);
  const differing = Object.entries(rendered)
    .filter(([file, content]) => readFileOrNull(path.join(target, file)) !== content)
    .map(([file]) => file);
  return [...differing, ...staleFiles(root, rendered)];
}

function staleFiles(root, rendered) {
  const target = path.join(root, SHARED_TARGET);
  if (!existsSync(target)) return [];
  return listFiles(target, target).filter((file) => !(file in rendered));
}

function readFileOrNull(file) {
  return existsSync(file) ? readFileSync(file, 'utf-8') : null;
}

/* v8 ignore start */
// Stryker disable all
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const changed = syncShared(root);
  process.stdout.write(
    changed.length === 0 ? 'Already in sync.\n' : `Updated:\n${changed.join('\n')}\n`,
  );
}
// Stryker restore all
/* v8 ignore stop */
