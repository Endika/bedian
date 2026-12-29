// Generated from src/domain/campaign/gmDoing.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** What the AI game master is busy with, in words that give nothing of the scene away. */
export const GM_DOINGS = [
  'reading',
  'looking',
  'moving',
  'travelling',
  'fighting',
  'resolving',
  'telling',
] as const;

export type GmDoing = (typeof GM_DOINGS)[number];
