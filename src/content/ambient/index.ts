import type { AmbientScript } from '../../domain/ambient/AmbientScript';

/** The library of ambient characters, in Spanish. It loads lazily, so it stays out of the initial bundle. */
export async function loadAmbientScripts(): Promise<readonly AmbientScript[]> {
  // Stryker disable next-line ObjectLiteral,StringLiteral: equivalent under Vitest, see loadSrdLayer
  const scripts = await import('./scripts.es.json', { with: { type: 'json' } });
  return scripts.default as readonly AmbientScript[];
}
