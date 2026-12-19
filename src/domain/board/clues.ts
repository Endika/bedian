import type { Clue } from './GridMap';

/** Whether two clues say the same, in the same sense and from the same distance; two zones without one agree. */
export const sameClue = (a: Clue | undefined, b: Clue | undefined): boolean =>
  a?.text === b?.text && a?.sense === b?.sense && a?.feet === b?.feet;
