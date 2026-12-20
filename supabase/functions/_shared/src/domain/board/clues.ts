// Generated from src/domain/board/clues.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Clue } from './GridMap.ts';

/** Whether two clues say the same, in the same sense and from the same distance; two zones without one agree. */
export const sameClue = (a: Clue | undefined, b: Clue | undefined): boolean =>
  a?.text === b?.text && a?.sense === b?.sense && a?.feet === b?.feet;
