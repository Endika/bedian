// Generated from src/domain/board/TokenTraits.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SizeCategory } from './GridMap.ts';

/** What a token needs of the creature behind it: the size of its square, the walk of its turn and how far it sees in the dark. */
export type TokenTraits = {
  category: SizeCategory;
  speedFeet: number;
  darkvisionFeet: number;
};
