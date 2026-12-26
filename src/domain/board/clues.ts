import type { Clue } from './GridMap';

export const sameClue = (a: Clue | undefined, b: Clue | undefined): boolean =>
  a?.text === b?.text && a?.sense === b?.sense && a?.feet === b?.feet;
