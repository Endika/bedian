import { expect, test } from 'vitest';
import { isMonkWeapon } from '../../../../src/domain/mechanics/srd/martialArts';
import { full } from '../../../application/ai/contextFixtures';

test.each([
  ['quarterstaff', true],
  ['shortsword', true],
  ['longsword', false],
  ['shortbow', false],
  ['hand-crossbow', false],
])('a monk fights with a %s as with its body: %s', (weaponId, own) => {
  const weapon = full.weapons.find(({ id }) => id === weaponId);
  expect(weapon && isMonkWeapon(weapon)).toBe(own);
});
