import type { BoardToken } from '../../domain/board/BoardToken';

/** The token of the person that stands for a character, the first if they have several: its sheet is the person's own. */
export const ownCharacterToken = (
  tokens: readonly BoardToken[],
  userId: string,
): BoardToken | null =>
  tokens.find((token) => token.ownerId === userId && token.characterId !== null) ?? null;
