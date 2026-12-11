import { describe, expect, it } from 'vitest';
import { srdAdvancement } from '../../../../src/domain/mechanics/srd/srdAdvancement';
import type { CharacterClass, Feat, FeatureOption } from '../../../../src/domain/rules/RuleProfile';
import { classLevels, makeCharacter, srdProfile } from '../../character/characterFixtures';

const profile = await srdProfile();
const classNamed = (id: string) =>
  profile.classes.find((entry) => entry.id === id) as CharacterClass;

describe('the score maximum', () => {
  it('is 20 for a general feat and 30 for an epic boon', () => {
    expect(srdAdvancement.abilityScoreMaximum({ category: 'general' })).toBe(20);
    expect(
      srdAdvancement.abilityScoreMaximum({ category: 'epic-boon' } as Pick<Feat, 'category'>),
    ).toBe(30);
  });
});

describe('the options a level lets through', () => {
  const option = (prerequisite: FeatureOption['prerequisite']) =>
    ({ id: 'x', prerequisite }) as FeatureOption;

  it('asks the class level and the options picked with it', () => {
    expect(srdAdvancement.optionMet(option(undefined), 1, [])).toBe(true);
    expect(srdAdvancement.optionMet(option({ level: 5 }), 4, [])).toBe(false);
    expect(srdAdvancement.optionMet(option({ level: 5 }), 5, [])).toBe(true);
    expect(srdAdvancement.optionMet(option({ optionId: 'a' }), 5, [])).toBe(false);
    expect(srdAdvancement.optionMet(option({ optionId: 'a' }), 5, ['a'])).toBe(true);
  });
});

describe('the spells a subclass always has prepared', () => {
  const cleric = classNamed('cleric');

  it('are those up to the class level', () => {
    expect(srdAdvancement.alwaysPreparedSpellIds(cleric, 'life-domain', 2, [])).toStrictEqual([]);
    expect(srdAdvancement.alwaysPreparedSpellIds(cleric, 'life-domain', 3, [])).toStrictEqual([
      'aid',
      'bless',
      'cure-wounds',
      'lesser-restoration',
    ]);
    expect(srdAdvancement.alwaysPreparedSpellIds(cleric, 'life-domain', 5, [])).toContain(
      'revivify',
    );
  });

  it('are none without a subclass, or with another one', () => {
    expect(srdAdvancement.alwaysPreparedSpellIds(cleric, null, 5, [])).toStrictEqual([]);
    expect(srdAdvancement.alwaysPreparedSpellIds(cleric, 'nothing', 5, [])).toStrictEqual([]);
  });

  it('depend on the option picked when the subclass asks for one', () => {
    const druid = classNamed('druid');
    const of = (picked: string[]) =>
      srdAdvancement.alwaysPreparedSpellIds(druid, 'circle-of-the-land', 3, picked);
    expect(of(['arid'])).toStrictEqual(['blur', 'fire-bolt', 'burning-hands']);
    expect(of(['polar'])).toStrictEqual(['hold-person', 'fog-cloud', 'ray-of-frost']);
    expect(of([])).toStrictEqual([]);
  });
});

describe('the skills a choice offers', () => {
  it('are worked out for the character as the rules resolve it', () => {
    const rogue = classNamed('rogue');
    const character = makeCharacter({
      classes: [classLevels('rogue', 1)],
      proficiencies: { ...makeCharacter().proficiencies, skillIds: ['stealth'] },
    });
    const choice = { kind: 'skill', pool: { source: 'proficient', skillIds: null } } as never;
    expect(srdAdvancement.offeredSkillIds(character, profile, choice, rogue)).toContain('stealth');
  });
});
