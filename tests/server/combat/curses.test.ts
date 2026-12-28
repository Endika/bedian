import { expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import { CONCENTRATING } from '../../../src/domain/board/tokenConditions';
import { withCurses } from '../../../src/server/combat/curses';
import type { LastingEffect } from '../../../src/server/combat/lastingEffects';
import type { Fighters } from '../../../src/server/combat/ports';
import { ARIA, BRAN, cast, GOB1 } from './world';

const plain = { initiativeModifier: 0, attacksPerAction: 1 };
const damage = { dice: '1d6', damageTypeId: 'necrotic' };
const hex: LastingEffect = {
  name: 'Maleficio',
  when: 'hit',
  save: null,
  damage,
  halfOnSuccess: false,
  conditionId: null,
  reach: { targetIds: [GOB1] },
  spares: [],
};
const TABLE = { campaignId: 'c', profileId: 'srd-5.2' };

/** The fighters of Aria, who keeps `effect` up, and of Bran, who does not. */
async function cursing(effect: LastingEffect, conditions = [CONCENTRATING]) {
  const asked: (readonly string[])[] = [];
  const fighters: Fighters = {
    of: async (_, tokens) => new Map(tokens.map(({ id }) => [id, plain])),
  };
  const effects = {
    of: async (ids: readonly string[]) => {
      asked.push(ids);
      return [{ casterId: ARIA, effect }];
    },
  };
  const tokens = cast()
    .filter(({ id }) => id === ARIA || id === BRAN)
    .map((token): BoardToken => (token.id === ARIA ? { ...token, conditions } : token));
  const found = await withCurses(fighters, effects).of(TABLE, tokens);
  return { asked, aria: found.get(ARIA), bran: found.get(BRAN) };
}

test('goes with whoever keeps it up, and with nobody else', async () => {
  expect(await cursing(hex)).toStrictEqual({
    asked: [[ARIA]],
    aria: { ...plain, curse: { targetIds: [GOB1], damage } },
    bran: plain,
  });
});

test('is not looked for when nobody concentrates', async () => {
  expect(await cursing(hex, [])).toStrictEqual({ asked: [], aria: plain, bran: plain });
});

test.each<[string, Partial<LastingEffect>]>([
  ['comes with the turn', { when: 'start' }],
  ['does no damage', { damage: null, conditionId: 'prone' }],
  ['is of an area', { reach: { aroundFeet: 10 } }],
])('is not an effect that %s', async (_, over) => {
  expect((await cursing({ ...hex, ...over })).aria).toStrictEqual(plain);
});
