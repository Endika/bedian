import type { ClueSense } from '../../../domain/board/GridMap';
import type { FoundClue } from '../BoardGateway';

/** What each sense is called, to choose it and to name it. */
export const CLUE_SENSE_LABELS: Readonly<Record<ClueSense, string>> = {
  sight: 'Vista',
  sound: 'Oído',
  smell: 'Olfato',
};

/** What the person does when the sense catches the clue, to put the words of the clue after. */
const CLUE_VERBS: Readonly<Record<ClueSense, string>> = {
  sight: 'Ves',
  sound: 'Oyes',
  smell: 'Hueles',
};

/** The words of a clue as the person who found it is told them: «Oyes: un siseo tras el muro». */
export const clueLine = ({ text, sense }: FoundClue): string => `${CLUE_VERBS[sense]}: ${text}`;
