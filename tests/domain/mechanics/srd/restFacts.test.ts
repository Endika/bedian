import { describe, expect, test } from 'vitest';
import { srdRestFacts } from '../../../../src/domain/mechanics/srd/restFacts';
import { srdDerivation } from '../../../../src/domain/mechanics/srd/srdDerivation';
import { full } from '../../../application/ai/contextFixtures';
import { abilityScores, classLevels, makeCharacter } from '../../character/characterFixtures';

describe('srdRestFacts', () => {
  test('gives the maximum hit points, the Constitution modifier and the die of each class', () => {
    const character = makeCharacter({
      classes: [classLevels('fighter', 3), classLevels('cleric', 2)],
      baseAbilityScores: abilityScores(10, 10, 14, 10, 10, 10),
    });
    expect(srdRestFacts(character, full)).toStrictEqual({
      maxHitPoints: srdDerivation.derive(character, full).maxHitPoints,
      constitutionModifier: 2,
      saveBonuses: { str: 3, dex: 0, con: 5, int: 0, wis: 0, cha: 0 },
      classDice: [
        { level: 3, die: 10 },
        { level: 2, die: 8 },
      ],
    });
  });

  test('gives a negative modifier for a low Constitution', () => {
    const character = makeCharacter({ baseAbilityScores: abilityScores(10, 10, 6, 10, 10, 10) });
    expect(srdRestFacts(character, full).constitutionModifier).toBe(-2);
  });
});
