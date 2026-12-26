// Generated from src/application/character/wizard/RandomSource.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The wizard's only source of chance. */
export type RandomSource = {
  seed(): number;
  characterId(): string;
};
