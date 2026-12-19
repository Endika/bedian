import { describe, expect, it } from 'vitest';
import { skillBonuses } from '../../../../src/domain/mechanics/srd/skillBonuses';
import { srdDerivation } from '../../../../src/domain/mechanics/srd/srdDerivation';
import { goblin, monster } from '../../../fakes/compendiumData';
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

  it('gives a creature the bonus its stat block lists, and the modifier of the ability for the rest', () => {
    const watcher = monster({
      id: 'watcher',
      name: 'Vigía',
      abilities: goblin.abilities.map((ability) =>
        ability.abilityId === 'wis' ? { ...ability, modifier: 2 } : ability,
      ),
      skills: [{ skillId: 'stealth', bonus: 6 }],
    });
    const bonuses = skillBonuses(profile, { creature: watcher });
    expect(bonuses.size).toBe(18);
    expect(bonuses.get('stealth')).toBe(6);
    expect(bonuses.get('perception')).toBe(2);
    expect(bonuses.get('insight')).toBe(2);
    expect(bonuses.get('athletics')).toBe(0);
    expect(bonuses.get('acrobatics')).toBe(1);
  });

  it('gives neither sheet nor creature 0 in every skill', () => {
    const bonuses = skillBonuses(profile, {});
    expect(bonuses.size).toBe(18);
    expect([...bonuses.values()].every((bonus) => bonus === 0)).toBe(true);
    expect(bonuses.has('perception')).toBe(true);
  });
});
