import { describe, expect, it } from 'vitest';
import { proficientSkillIds } from '../../../../src/domain/mechanics/srd/proficiencies';
import { resolveCharacter } from '../../../../src/domain/mechanics/srd/resolveCharacter';
import { offeredSkillIds } from '../../../../src/domain/mechanics/srd/skillOffers';
import type {
  CharacterClass,
  FeatureChoice,
  SkillPool,
} from '../../../../src/domain/rules/RuleProfile';
import { classLevels, makeCharacter, srdProfile } from '../../character/characterFixtures';

const profile = await srdProfile();
const rogue = profile.classes.find(({ id }) => id === 'rogue') as CharacterClass;
const resolved = resolveCharacter(
  makeCharacter({
    classes: [classLevels('rogue', 1)],
    proficiencies: {
      skillIds: ['stealth', 'perception'],
      expertiseSkillIds: [],
      toolIds: [],
      backgroundToolId: null,
      languageIds: [],
      weaponIds: [],
    },
  }),
  profile,
);

const choice = (pool: SkillPool) =>
  ({ kind: 'skill', id: 'pick', pool, expertise: false }) as unknown as Extract<
    FeatureChoice,
    { kind: 'skill' }
  >;

describe('offeredSkillIds', () => {
  it('offers the skills the character is proficient in when the pool says so', () => {
    const trained = [...proficientSkillIds(resolved)];
    expect(trained).toContain('stealth');
    expect(
      offeredSkillIds(choice({ source: 'proficient', skillIds: null }), resolved, rogue),
    ).toStrictEqual(trained);
  });

  it('narrows a pool to the skills the choice names, and only those the pool holds', () => {
    expect(
      offeredSkillIds(
        choice({ source: 'proficient', skillIds: ['stealth', 'arcana'] }),
        resolved,
        rogue,
      ),
    ).toStrictEqual(['stealth']);
  });

  it('offers the skills of the class list, or any skill of the profile', () => {
    expect(
      offeredSkillIds(choice({ source: 'class-skills', skillIds: null }), resolved, rogue),
    ).toStrictEqual(rogue.skillChoices.options);
    expect(
      offeredSkillIds(choice({ source: 'any', skillIds: ['stealth', 'arcana'] }), resolved, rogue),
    ).toStrictEqual(['arcana', 'stealth']);
    expect(
      offeredSkillIds(choice({ source: 'any', skillIds: null }), resolved, rogue),
    ).toStrictEqual(profile.skills.map(({ id }) => id));
  });
});
