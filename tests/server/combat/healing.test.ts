import { expect, test } from 'vitest';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { healed } from '../../../src/server/combat/healing';
import { boardToken } from '../board/boardFixtures';

test('no healing at all does not wake whoever is down', () => {
  const down = boardToken({
    characterId: 'c1',
    hpCurrent: 0,
    hpMax: 10,
    conditions: ['unconscious'],
  });
  expect(healed(srdCombat, down, 0)).toStrictEqual({
    change: { id: down.id, hpCurrent: 0 },
    sheet: { characterId: 'c1', current: 0 },
    gained: 0,
  });
  expect(healed(srdCombat, down, 1).change).toMatchObject({ hpCurrent: 1, conditions: [] });
});
