import { hasIllustration } from '../../domain/board/creaturePortrait';
import { withBase } from '../navigation/paths';

/** The address of the illustration of a monster, or null when it has none. */
export const creatureImageUrl = (monsterId: string | null | undefined): string | null =>
  hasIllustration(monsterId) ? withBase(`/creatures/${monsterId}.webp`) : null;
