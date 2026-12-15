// Generated from src/content/ambient/index.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AmbientScript } from '../../domain/ambient/AmbientScript.ts';

/** The library of ambient characters, in Spanish. It loads lazily, so it stays out of the initial bundle. */
export async function loadAmbientScripts(): Promise<readonly AmbientScript[]> {
  // Stryker disable next-line ObjectLiteral,StringLiteral: equivalent under Vitest, see loadSrdLayer
  const scripts = await import('./scripts.es.json', { with: { type: 'json' } });
  return scripts.default as readonly AmbientScript[];
}
