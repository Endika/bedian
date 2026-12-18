import { describe, expect, test } from 'vitest';
import { withStartingHp } from '../../../src/server/board/startingHp';
import { boardToken } from './boardFixtures';

const bestiary = (averages: Record<string, number>) => ({
  asked: [] as string[],
  async averageHitPoints(_profileId: string, monsterId: string) {
    this.asked.push(monsterId);
    return averages[monsterId] ?? null;
  },
});

describe('withStartingHp', () => {
  test('gives a creature the average of its stat block as what is left and the most', async () => {
    const [token] = await withStartingHp(
      [boardToken({ side: 'foe', monsterId: 'ogre' })],
      'srd-5.2',
      bestiary({ ogre: 59 }),
    );
    expect(token).toMatchObject({ hpCurrent: 59, hpMax: 59 });
  });

  test('keeps the hit points a token has, and a token that is no creature, or a character', async () => {
    const book = bestiary({ ogre: 59 });
    const own = boardToken({ side: 'foe', monsterId: 'ogre', hpCurrent: 3, hpMax: 9 });
    const plain = boardToken({ side: 'foe' });
    const sheet = boardToken({ monsterId: 'ogre', characterId: 'c1' });
    expect(await withStartingHp([own, plain, sheet], 'srd-5.2', book)).toStrictEqual([
      own,
      plain,
      sheet,
    ]);
    expect(book.asked).toStrictEqual([]);
  });

  test('leaves a creature the bestiary does not know, or one with an average the database refuses', async () => {
    const lost = boardToken({ side: 'foe', monsterId: 'lost' });
    const huge = boardToken({ side: 'foe', monsterId: 'huge' });
    expect(await withStartingHp([lost, huge], 'srd-5.2', bestiary({ huge: 10_000 }))).toStrictEqual(
      [lost, huge],
    );
  });

  test('asks the bestiary of the profile it is given', async () => {
    const seen: string[] = [];
    await withStartingHp([boardToken({ side: 'foe', monsterId: 'ogre' })], 'house-rules', {
      averageHitPoints: async (profileId) => {
        seen.push(profileId);
        return null;
      },
    });
    expect(seen).toStrictEqual(['house-rules']);
  });
});
