// Generated from src/domain/board/tokenLabel.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { trimSpaces } from '../shared/trimSpaces.ts';
import { isCleanText } from './cleanText.ts';
import { MAX_LABEL_LENGTH } from './GridMap.ts';

/** The label without the spaces around it, or null when nothing of it is left, it is too long or it is not clean text. */
export function cleanTokenLabel(label: string): string | null {
  const trimmed = trimSpaces(label);
  const { length } = [...trimmed];
  return length >= 1 && length <= MAX_LABEL_LENGTH && isCleanText(trimmed) ? trimmed : null;
}
