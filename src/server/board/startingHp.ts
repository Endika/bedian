import type { BoardToken } from '../../domain/board/BoardToken';
import { startingHp } from '../../domain/board/hitPoints';
import type { Bestiary } from './ports';

/** Only bestiary tokens with no hit points of their own; never characters. */
export async function withStartingHp(
  tokens: readonly BoardToken[],
  profileId: string,
  bestiary: Bestiary,
): Promise<BoardToken[]> {
  return Promise.all(
    tokens.map(async (token) => {
      if (token.monsterId === null || token.characterId !== null || token.hpMax !== null) {
        return token;
      }
      const average = await bestiary.averageHitPoints(profileId, token.monsterId);
      const hp = startingHp(average);
      return hp ? { ...token, hpCurrent: hp.current, hpMax: hp.max } : token;
    }),
  );
}
