// Generated from src/server/board/startingHp.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { startingHp } from '../../domain/board/hitPoints.ts';
import type { Bestiary } from './ports.ts';

/**
 * The tokens with the hit points their creature starts with: a token made from a creature of the
 * bestiary that has none of its own gets the average of the stat block. One that has some (the game
 * master chose them), or is no creature, or stands for a character, whose points are the sheet's, is
 * left as it is.
 */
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
      const hp = average === null ? null : startingHp(average);
      return hp ? { ...token, hpCurrent: hp.current, hpMax: hp.max } : token;
    }),
  );
}
