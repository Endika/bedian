// Generated from src/domain/board/creaturePortrait.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The prefix of the stock portrait name that stands for the illustration of a monster. */
export const CREATURE_STOCK = 'creature:';

export const creatureStockName = (monsterId: string): string => `${CREATURE_STOCK}${monsterId}`;
