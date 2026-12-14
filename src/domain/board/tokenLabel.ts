import { trimSpaces } from '../shared/trimSpaces';
import { isCleanText } from './cleanText';
import { MAX_LABEL_LENGTH } from './GridMap';

/** The label without the spaces around it, or null when nothing of it is left, it is too long or it is not clean text. */
export function cleanTokenLabel(label: string): string | null {
  const trimmed = trimSpaces(label);
  const { length } = [...trimmed];
  return length >= 1 && length <= MAX_LABEL_LENGTH && isCleanText(trimmed) ? trimmed : null;
}
