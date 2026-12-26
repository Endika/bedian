// Generated from src/domain/shared/seedOf.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** To seed a generator. */
export function seedOf(text: string): number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}
