import { describe, expect, it } from 'vitest';
import { skillBonuses } from '../../../../src/domain/mechanics/srd/skillBonuses';
import { srdDerivation } from '../../../../src/domain/mechanics/srd/srdDerivation';
import {
  abilityScores,
  classLevels,
  makeCharacter,
  srdProfile,
} from '../../character/characterFixtures';

const profile = await srdProfile();

describe('skillBonuses', () => {
  const rogue = makeCharacter({
    classes: [classLevels('rogue', 4)],
    baseAbilityScores: abilityScores(10, 16, 12, 14, 13, 8),
    proficiencies: {
      skillIds: ['stealth', 'perception'],
      expertiseSkillIds: ['stealth'],
      toolIds: [],
      backgroundToolId: null,
      languageIds: [],
      weaponIds: [],
    },
  });

  it('gives a sheet the bonus of every skill that its stats derive', () => {
    const bonuses = skillBonuses(profile, { sheet: rogue });
    const derived = srdDerivation.derive(rogue, profile).skills;
    expect(bonuses.size).toBe(18);
    expect(bonuses).toEqual(new Map(derived.map(({ skillId, bonus }) => [skillId, bonus])));
    expect(bonuses.get('perception')).toBe(3);
    expect(bonuses.get('stealth')).toBe(7);
    expect(bonuses.get('arcana')).toBe(2);
  });

  it('gives neither sheet nor creature 0 in every skill', () => {
    const bonuses = skillBonuses(profile, {});
    expect(bonuses.size).toBe(18);
    expect([...bonuses.values()].every((bonus) => bonus === 0)).toBe(true);
    expect(bonuses.has('perception')).toBe(true);
  });
});
