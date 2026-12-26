import type { BoardToken } from '../../domain/board/BoardToken';
import type { Seat } from '../campaign/CampaignSeats';

/**
 * The first. AI played characters also belong to their maker, so they come after the person's own.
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
