import { describe, expect, it } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import { levelUpOptions } from '../../../../src/domain/character/levelUp';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { abilityScores, classLevels, srdProfile } from '../../character/characterFixtures';
import { fighterCharacter, wizardCharacter } from '../../character/creationFixtures';
import { fighterAt } from '../../character/levelUpFixtures';

const profile = await srdProfile();

const optionIds = (character: Character, against: RuleProfile = profile): string[] =>
  levelUpOptions(character, against).classes.map(({ classId }) => classId);

describe('when a character can take its next level', () => {
  it('needs the XP of the next level, from the profile', () => {
    expect(levelUpOptions(fighterAt(1, 299), profile)).toStrictEqual({
      totalLevel: 1,
      xpRequired: 300,
      blocked: 'not-enough-xp',
      classes: [],
      barred: [],
    });
    expect(levelUpOptions(fighterAt(1, 0), profile).blocked).toBe('not-enough-xp');
    expect(levelUpOptions(fighterAt(1, 300), profile).blocked).toBeNull();
    expect(levelUpOptions(fighterAt(1, 100_000), profile).blocked).toBeNull();
  });

  it('stops at the maximum level of the profile, with the XP it would ask for', () => {
    expect(levelUpOptions(fighterAt(20, 400_000), profile)).toStrictEqual({
      totalLevel: 20,
      xpRequired: null,
      blocked: 'max-level',
      classes: [],
      barred: [],
    });
    const house: RuleProfile = { ...profile, maxLevel: 5 };
    expect(levelUpOptions(fighterAt(5, 400_000), house).blocked).toBe('max-level');
    expect(levelUpOptions(fighterAt(4, 400_000), house).blocked).toBeNull();
  });
});

describe('the classes a level can be taken in', () => {
  it('are those the character has, and those whose multiclass prerequisites it meets', () => {
    expect(optionIds(fighterAt(1, 300))).toEqual(['barbarian', 'fighter', 'rogue']);
  });

  it('ask for it in the classes the character has already, too', () => {
    const wizard = (int: number, str: number, classes = [classLevels('wizard', 1)]) =>
      wizardCharacter({
        classes,
        xp: 900,
        baseAbilityScores: abilityScores(str, 8, 13, int, 10, 8),
        backgroundAbilityIncreases: {},
      });
    expect(optionIds(wizard(12, 15))).toEqual(['wizard']);
    expect(optionIds(wizard(13, 15))).toEqual(['barbarian', 'fighter', 'wizard']);
    const both = [classLevels('wizard', 1), classLevels('barbarian', 1)];
    expect(optionIds(wizard(13, 15, both))).toEqual(['barbarian', 'fighter', 'wizard']);
    expect(optionIds(wizard(13, 12, both))).toEqual(['barbarian', 'wizard']);
  });
});

describe('the classes a level cannot be taken in', () => {
  const barredIn = (
    scores: Parameters<typeof abilityScores>,
    classes = [classLevels('wizard', 1)],
  ) =>
    new Map(
      levelUpOptions(
        wizardCharacter({
          classes,
          xp: 900,
          baseAbilityScores: abilityScores(...scores),
          backgroundAbilityIncreases: {},
        }),
        profile,
      ).barred.map(({ classId, unmet }) => [classId, unmet]),
    );
  const short = (classId: string, match: 'all' | 'any', scores: Record<string, number>) => ({
    classId,
    match,
    minimum: 13,
    scores: Object.entries(scores).map(([abilityId, score]) => ({ abilityId, score })),
  });

  it('say which scores fall short, and only those when all are asked for', () => {
    const barred = barredIn([8, 14, 14, 17, 12, 10]);
    expect([...barred.keys()].sort()).toEqual([
      'barbarian',
      'bard',
      'cleric',
      'druid',
      'monk',
      'paladin',
      'ranger',
      'sorcerer',
      'warlock',
    ]);
    expect(barred.get('cleric')).toStrictEqual([short('cleric', 'all', { wis: 12 })]);
    expect(barred.get('monk')).toStrictEqual([short('monk', 'all', { wis: 12 })]);
    expect(barred.get('paladin')).toStrictEqual([short('paladin', 'all', { str: 8, cha: 10 })]);
  });

  it('say every score when any would do', () => {
    expect(barredIn([8, 12, 14, 17, 12, 10]).get('fighter')).toStrictEqual([
      short('fighter', 'any', { str: 8, dex: 12 }),
    ]);
  });

  it('ask of the class it has already too, which is never barred itself', () => {
    const barred = barredIn([15, 8, 13, 12, 10, 8]);
    expect(barred.has('wizard')).toBe(false);
    expect(barred.get('barbarian')).toStrictEqual([short('wizard', 'all', { int: 12 })]);
    expect(barred.get('rogue')).toStrictEqual([
      short('rogue', 'all', { dex: 8 }),
      short('wizard', 'all', { int: 12 }),
    ]);
  });
});

describe('what a level in a class gives to pick', () => {
  const optionOf = (character: Character, classId: string) =>
    levelUpOptions(character, profile).classes.find((option) => option.classId === classId);

  it('has the hit die and the fixed hit points of the class, and the level it reaches', () => {
    expect(optionOf(fighterAt(1, 300), 'fighter')).toMatchObject({
      isNew: false,
      newLevel: 2,
      hitDie: 10,
      fixedHitPoints: 6,
    });
    expect(optionOf(fighterAt(1, 300), 'rogue')).toMatchObject({
      isNew: true,
      newLevel: 1,
      hitDie: 8,
      fixedHitPoints: 5,
    });
  });

  it('has no feats to take for a pick that is not a feat', () => {
    const hunter = fighterCharacter({
      classes: [classLevels('ranger', 6, { subclassId: 'hunter' })],
      xp: 23000,
      baseAbilityScores: abilityScores(8, 15, 13, 10, 14, 8),
      feats: [],
    });
    expect(
      optionOf(hunter, 'ranger')?.featureChoices.map(({ featureId, count, eligibleFeatIds }) => [
        featureId,
        count,
        eligibleFeatIds,
      ]),
    ).toEqual([['hunter-defensive-tactics', 1, []]]);
  });
});

describe('what the spells allow after the level', () => {
  const optionOf = (character: Character, classId: string) =>
    levelUpOptions(character, profile).classes.find((option) => option.classId === classId);

  const limits = (
    classId: string,
    cantrips: number,
    prepared: number,
    maxSpellLevel: number,
    spellbook: number | null = null,
  ) => ({ classId, cantrips, prepared, maxSpellLevel, spellbook });

  it('has no spells for a class that does not cast', () => {
    expect(optionOf(fighterAt(1, 300), 'fighter')?.spells).toStrictEqual({
      classes: [],
      bonusCantrips: [],
    });
  });

  it('keeps the classes apart: each prepares as if it were the only one, by its own table', () => {
    const multiclass = wizardCharacter({
      classes: [classLevels('wizard', 1), classLevels('cleric', 1)],
      xp: 900,
      baseAbilityScores: abilityScores(8, 12, 13, 15, 14, 10),
      classFeatureChoices: { 'cleric-divine-order': { order: ['protector'] } },
    });
    expect(optionOf(multiclass, 'wizard')?.spells.classes).toStrictEqual([
      limits('wizard', 3, 5, 1, 8),
      limits('cleric', 3, 4, 1),
    ]);
  });
});

describe('what joining a class gives', () => {
  const optionOf = (character: Character, classId: string) =>
    levelUpOptions(character, profile).classes.find((option) => option.classId === classId);
  const bard = fighterAt(1, 300, { baseAbilityScores: abilityScores(8, 13, 13, 8, 8, 14) });

  it('is a skill of any kind, whatever the skills the class lists', () => {
    const narrow: RuleProfile = {
      ...profile,
      classes: profile.classes.map((definition) =>
        definition.id === 'bard'
          ? { ...definition, skillChoices: { count: 3, options: ['arcana'] } }
          : definition,
      ),
    };
    const grant = levelUpOptions(bard, narrow).classes.find(
      ({ classId }) => classId === 'bard',
    )?.multiclass;
    expect(grant?.skills.skillIds).toHaveLength(profile.skills.length - 5);
  });

  it('is nothing for a class that gives nothing, and nothing for a class already held', () => {
    expect(optionOf(fighterAt(1, 300), 'barbarian')?.multiclass).toStrictEqual({
      skills: { count: 0, skillIds: [] },
      tools: { count: 0, toolIds: [] },
    });
    expect(optionOf(fighterAt(1, 300), 'fighter')?.multiclass).toBeNull();
  });
});
