import { expect, test } from 'vitest';
import type { InitiativeEntry } from '../../../src/domain/mechanics/CombatPolicy';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { groupsOf, orderOf } from '../../../src/server/combat/initiative';
import { cast, GOB1, GOB2 } from './world';

test('tells the rules of the profile which creatures share each slot', () => {
  const goblins = cast().filter(({ id }) => id === GOB1 || id === GOB2);
  const groups = groupsOf(goblins, new Set(), () => ({ controller: 'gm', seatId: null }));
  const told: InitiativeEntry[] = [];
  const policy = {
    ...srdCombat,
    order: <T extends InitiativeEntry>(entries: readonly T[]): T[] => {
      told.push(...entries);
      return [...entries];
    },
  };
  const roll = { id: 'r', spec: '1d20+2', total: 12, natural: 10 };
  orderOf(
    policy,
    groups.map((group) => ({ group, modifier: 2, roll })),
    () => 7,
  );
  expect(told).toMatchObject([
    { ids: [GOB1, GOB2], initiative: 12, modifier: 2, side: 'foe', tiebreak: 7 },
  ]);
});
