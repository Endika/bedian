import { trimSpaces } from '../shared/trimSpaces';
import { isCleanText } from './cleanText';

/** In code points, as the database counts them. */
export const BOARD_NAME_MAX_LENGTH = 60;

export const DEFAULT_BOARD_NAME = 'Tablero';

/** Trims only spaces, as `btrim` does. Null when empty, too long or not clean text. */
export function cleanBoardName(name: string): string | null {
  const trimmed = trimSpaces(name);
  const { length } = [...trimmed];
  return length >= 1 && length <= BOARD_NAME_MAX_LENGTH && isCleanText(trimmed) ? trimmed : null;
}
