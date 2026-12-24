import type { BoardToken } from '../../domain/board/BoardToken';
import type { Seat } from '../campaign/CampaignSeats';

/**
 * The token of the person that stands for a character, the first if they have several: its sheet is the person's own.
 * The characters an AI plays are of whoever made them too, so they come after those the person plays.
 */
export function ownCharacterToken(
  tokens: readonly BoardToken[],
  userId: string,
  seats: readonly Seat[],
): BoardToken | null {
  const own = tokens.filter((token) => token.ownerId === userId && token.characterId !== null);
  const playedByAi = seats
    .filter(({ controller }) => controller === 'ai')
    .flatMap(({ characters }) => characters.map(({ id }) => id));
  return (
    own.find(({ characterId }) => !playedByAi.includes(characterId as string)) ?? own[0] ?? null
  );
}
