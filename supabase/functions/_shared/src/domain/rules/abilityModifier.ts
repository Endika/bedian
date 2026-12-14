// Generated from src/domain/rules/abilityModifier.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export const abilityModifier = (score: number): number => Math.floor((score - 10) / 2);
