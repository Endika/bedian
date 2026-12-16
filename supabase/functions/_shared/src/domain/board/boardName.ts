// Generated from src/domain/board/boardName.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { trimSpaces } from '../shared/trimSpaces.ts';
import { isCleanText } from './cleanText.ts';

/** The most characters (code points, as the database counts them) a board's name may have. */
export const BOARD_NAME_MAX_LENGTH = 60;

/** What the database calls a board made with no name. */
export const DEFAULT_BOARD_NAME = 'Tablero';

/** The name without the spaces around it (only spaces, as `btrim` does), or null when nothing of it is left, it is too long or it is not clean text. */
export function cleanBoardName(name: string): string | null {
  const trimmed = trimSpaces(name);
  const { length } = [...trimmed];
  return length >= 1 && length <= BOARD_NAME_MAX_LENGTH && isCleanText(trimmed) ? trimmed : null;
}
