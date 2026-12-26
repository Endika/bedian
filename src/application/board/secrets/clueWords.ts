import type { ClueSense } from '../../../domain/board/GridMap';
import type { FoundClue } from '../BoardGateway';

export const CLUE_SENSE_LABELS: Readonly<Record<ClueSense, string>> = {
  sight: 'Vista',
  sound: 'Oído',
  smell: 'Olfato',
};

const CLUE_VERBS: Readonly<Record<ClueSense, string>> = {
  sight: 'Ves',
  sound: 'Oyes',
  smell: 'Hueles',
};

export const clueLine = ({ text, sense }: FoundClue): string => `${CLUE_VERBS[sense]}: ${text}`;
