import { describe, expect, it } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import { levelUpOptions } from '../../../../src/domain/character/levelUp';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { abilityScores, classLevels, srdProfile } from '../../character/characterFixtures';
import { fighterCharacter, wizardCharacter } from '../../character/creationFixtures';
import { fighterAt, wizardAt } from '../../character/levelUpFixtures';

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
    });
    expect(levelUpOptions(fighterAt(1, 0), profile).blocked).toBe('not-enough-xp');
    expect(levelUpOptions(fighterAt(1, 300), profile).blocked).toBeNull();
    expect(levelUpOptions(fighterAt(1, 100_000), profile).blocked).toBeNull();
  });

  it('counts the XP of the total level, whatever the class', () => {
    const multiclass = fighterCharacter({
      classes: [classLevels('fighter', 2), classLevels('rogue', 1)],
      xp: 2699,
    });
    expect(levelUpOptions(multiclass, profile)).toMatchObject({
      totalLevel: 3,
      xpRequired: 2700,
      blocked: 'not-enough-xp',
    });
    expect(levelUpOptions({ ...multiclass, xp: 2700 }, profile).blocked).toBeNull();
  });

  it('follows the table of XP of a house profile', () => {
    const house: RuleProfile = { ...profile, xpByLevel: [0, 10, 20, 30] };
    expect(levelUpOptions(fighterAt(1, 9), house).xpRequired).toBe(10);
    expect(levelUpOptions(fighterAt(1, 9), house).blocked).toBe('not-enough-xp');
    expect(levelUpOptions(fighterAt(1, 10), house).blocked).toBeNull();
  });

  it('stops at the maximum level of the profile, with the XP it would ask for', () => {
    expect(levelUpOptions(fighterAt(20, 400_000), profile)).toStrictEqual({
      totalLevel: 20,
      xpRequired: null,
      blocked: 'max-level',
      classes: [],
    });
    const house: RuleProfile = { ...profile, maxLevel: 5 };
    expect(levelUpOptions(fighterAt(5, 400_000), house).blocked).toBe('max-level');
    expect(levelUpOptions(fighterAt(4, 400_000), house).blocked).toBeNull();
  });

  it('is not given for a character the profile cannot work out', () => {
    expect(() => levelUpOptions(fighterCharacter({ speciesId: 'tabaxi' }), profile)).toThrow(
      'unknown-species: "tabaxi"',
    );
  });
});

describe('the classes a level can be taken in', () => {
  it('are those the character has, and those whose multiclass prerequisites it meets', () => {
    expect(optionIds(fighterAt(1, 300))).toEqual(['barbarian', 'fighter', 'rogue']);
  });

  const withScores = (str: number, dex: number, wis: number, cha: number) =>
    fighterAt(1, 300, {
      baseAbilityScores: abilityScores(str, dex, 13, 8, wis, cha),
      backgroundAbilityIncreases: {},
    });

  it('ask for 13 in the primary abilities of the new class, in any of them when it says any', () => {
    expect(optionIds(withScores(13, 8, 8, 8))).toEqual(['barbarian', 'fighter']);
    expect(optionIds(withScores(12, 13, 8, 8))).toEqual(['fighter', 'rogue']);
    expect(optionIds(withScores(13, 13, 8, 8))).toEqual(['barbarian', 'fighter', 'rogue']);
  });

  it('ask for 13 in all of them when the class says all', () => {
    expect(optionIds(withScores(8, 13, 13, 8))).toEqual([
      'cleric',
      'druid',
      'fighter',
      'monk',
      'ranger',
      'rogue',
    ]);
    expect(optionIds(withScores(8, 13, 12, 8))).toEqual(['fighter', 'rogue']);
    expect(optionIds(withScores(8, 12, 13, 8))).toEqual(['fighter']);
    expect(optionIds(withScores(13, 8, 8, 13))).toEqual([
      'barbarian',
      'bard',
      'fighter',
      'paladin',
      'sorcerer',
      'warlock',
    ]);
    expect(optionIds(withScores(13, 8, 8, 12))).toEqual(['barbarian', 'fighter']);
    expect(optionIds(withScores(12, 13, 8, 13))).toEqual([
      'bard',
      'fighter',
      'rogue',
      'sorcerer',
      'warlock',
    ]);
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

  it('count the increases of the background and of the feats towards the minimum', () => {
    const base = fighterAt(1, 300, {
      baseAbilityScores: abilityScores(12, 8, 13, 8, 8, 8),
      backgroundAbilityIncreases: {},
      feats: [],
    });
    expect(optionIds(base)).toEqual(['fighter']);
    expect(optionIds({ ...base, backgroundAbilityIncreases: { str: 1 } })).toEqual([
      'barbarian',
      'fighter',
    ]);
    const boosted = fighterAt(4, 6500, {
      baseAbilityScores: abilityScores(12, 8, 13, 8, 8, 8),
      backgroundAbilityIncreases: {},
      feats: [
        {
          featId: 'ability-score-improvement',
          source: { kind: 'class', classId: 'fighter', level: 4 },
          choices: null,
          abilityIncreases: { str: 1, wis: 1 },
        },
      ],
    });
    expect(optionIds(boosted)).toEqual(['barbarian', 'fighter']);
  });

  it('follow the multiclass table of the profile rather than a fixed minimum', () => {
    const house: RuleProfile = {
      ...profile,
      multiclassing: { ...profile.multiclassing, minimumScore: 17 },
    };
    expect(optionIds(fighterAt(1, 300), house)).toEqual(['barbarian', 'fighter']);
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

  it('has the subclasses to pick from at the level the class gives it, and not after', () => {
    expect(optionOf(fighterAt(1, 300), 'fighter')?.subclasses).toStrictEqual([]);
    expect(optionOf(fighterAt(2, 900), 'fighter')?.subclasses).toStrictEqual([
      { subclassId: 'champion', featureChoices: [] },
    ]);
    expect(
      optionOf(
        fighterAt(2, 900, { classes: [classLevels('fighter', 2, { subclassId: 'champion' })] }),
        'fighter',
      )?.subclasses,
    ).toStrictEqual([]);
  });

  it('still offers the subclass when a level past the one that gives it comes without one', () => {
    expect(optionOf(fighterAt(4, 6500), 'fighter')?.subclasses).toHaveLength(1);
  });

  it('has the picks the features of the subclass ask for', () => {
    const druid = fighterCharacter({
      classes: [classLevels('druid', 2)],
      xp: 900,
      baseAbilityScores: abilityScores(8, 12, 13, 10, 15, 8),
      classFeatureChoices: { 'druid-primal-order': { order: ['warden'] } },
      feats: [],
    });
    const [land] = (optionOf(druid, 'druid')?.subclasses ?? []).filter(
      ({ subclassId }) => subclassId === 'circle-of-the-land',
    );
    expect(land?.featureChoices.map(({ featureId, count }) => [featureId, count])).toEqual([
      ['land-circle-of-the-land-spells', 1],
    ]);
    expect(land?.featureChoices[0]?.choice).toMatchObject({ kind: 'options', id: 'terrain' });
  });

  it('has the picks of the features of the subclass the character has, at the level they come', () => {
    const champion = fighterAt(6, 23000, {
      classes: [classLevels('fighter', 6, { subclassId: 'champion' })],
    });
    expect(
      optionOf(champion, 'fighter')?.featureChoices.map(({ featureId, count, eligibleFeatIds }) => [
        featureId,
        count,
        eligibleFeatIds,
      ]),
    ).toEqual([
      [
        'champion-additional-fighting-style',
        1,
        ['defense', 'great-weapon-fighting', 'two-weapon-fighting'],
      ],
    ]);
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

  it('has the picks of the features of the new level: feat and the feats it can take', () => {
    const [request] = optionOf(fighterAt(3, 2700), 'fighter')?.featureChoices ?? [];
    expect(request?.featureId).toBe('fighter-ability-score-improvement');
    expect(request?.count).toBe(1);
    expect(request?.eligibleFeatIds).toEqual([
      'magic-initiate',
      'skilled',
      'ability-score-improvement',
      'grappler',
      'defense',
      'great-weapon-fighting',
      'two-weapon-fighting',
    ]);
  });

  it('leaves out a feat it has, unless it can be repeated, and one it does not meet the prerequisite of', () => {
    const weak = fighterAt(3, 2700, { baseAbilityScores: abilityScores(8, 8, 13, 8, 10, 12) });
    expect(optionOf(weak, 'fighter')?.featureChoices[0]?.eligibleFeatIds).toEqual([
      'magic-initiate',
      'skilled',
      'ability-score-improvement',
      'defense',
      'great-weapon-fighting',
      'two-weapon-fighting',
    ]);
    const early = fighterAt(1, 300);
    expect(optionOf(early, 'fighter')?.featureChoices).toStrictEqual([]);
    const second = fighterAt(7, 34000, {
      feats: [
        ...fighterCharacter().feats,
        {
          featId: 'ability-score-improvement',
          source: { kind: 'class', classId: 'fighter', level: 4 },
          choices: null,
          abilityIncreases: { str: 2 },
        },
      ],
    });
    expect(optionOf(second, 'fighter')?.featureChoices[0]?.eligibleFeatIds).toContain(
      'ability-score-improvement',
    );
  });

  it('offers the epic boons only from the level they ask for, with any other feat the character qualifies for', () => {
    const before = optionOf(fighterAt(17, 265000), 'fighter');
    expect(before?.featureChoices.map(({ featureId }) => featureId)).toEqual([]);
    const epic = optionOf(fighterAt(18, 305000), 'fighter');
    expect(epic?.newLevel).toBe(19);
    expect(epic?.featureChoices.map(({ featureId }) => featureId)).toEqual(['fighter-epic-boon']);
    expect(epic?.featureChoices[0]?.eligibleFeatIds).toEqual([
      'magic-initiate',
      'skilled',
      'ability-score-improvement',
      'grappler',
      'defense',
      'great-weapon-fighting',
      'two-weapon-fighting',
      'boon-of-combat-prowess',
      'boon-of-dimensional-travel',
      'boon-of-fate',
      'boon-of-irresistible-offense',
      'boon-of-the-night-spirit',
      'boon-of-truesight',
    ]);
  });

  it('asks for the picks of a class joined at level 1', () => {
    const rogue = optionOf(fighterAt(1, 300), 'rogue');
    expect(rogue?.featureChoices.map(({ featureId, count }) => [featureId, count])).toEqual([
      ['rogue-expertise', 2],
      ['rogue-thieves-cant', 1],
    ]);
    expect(rogue?.multiclass).toStrictEqual({
      skills: {
        count: 1,
        skillIds: [
          'acrobatics',
          'deception',
          'investigation',
          'perception',
          'persuasion',
          'sleight-of-hand',
        ],
      },
      tools: { count: 0, toolIds: [] },
    });
  });

  it('asks for the picks of a choice that grows, in full when it grows', () => {
    const sorcerer = (level: number) =>
      fighterCharacter({
        classes: [classLevels('sorcerer', level)],
        xp: [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000][level] as number,
        baseAbilityScores: abilityScores(8, 13, 13, 10, 12, 15),
        feats: [],
      });
    const metamagic = (level: number) =>
      levelUpOptions(sorcerer(level), profile)
        .classes.find(({ classId }) => classId === 'sorcerer')
        ?.featureChoices.map(({ featureId, count }) => [featureId, count]);
    expect(metamagic(1)).toEqual([['sorcerer-metamagic', 2]]);
    expect(metamagic(2)).toEqual([]);
    expect(metamagic(7)).toEqual([['sorcerer-ability-score-improvement', 1]]);
    expect(metamagic(9)).toEqual([['sorcerer-metamagic', 4]]);
    expect(metamagic(10)).toEqual([]);
  });

  it('asks for more invocations when the table grows and not when it does not', () => {
    const warlock = (level: number) =>
      fighterCharacter({
        classes: [classLevels('warlock', level)],
        xp: [0, 300, 900, 2700, 6500][level] as number,
        baseAbilityScores: abilityScores(8, 13, 13, 10, 12, 15),
        feats: [],
      });
    const counts = (level: number) =>
      levelUpOptions(warlock(level), profile)
        .classes.find(({ classId }) => classId === 'warlock')
        ?.featureChoices.filter(({ featureId }) => featureId === 'warlock-eldritch-invocations')
        .map(({ count }) => count);
    expect(counts(1)).toEqual([3]);
    expect(counts(2)).toEqual([]);
    expect(counts(3)).toEqual([]);
    expect(counts(4)).toEqual([5]);
  });

  it('asks the choices of the features of a class that is new only at its first level', () => {
    const wizard = optionOf(
      fighterAt(1, 300, { baseAbilityScores: abilityScores(8, 13, 13, 15, 8, 8) }),
      'wizard',
    );
    expect(wizard?.featureChoices).toStrictEqual([]);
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

  it('has the cantrips and the prepared spells of the class at the new level, the highest level of its slots and its spellbook', () => {
    expect(optionOf(wizardAt(1, 300), 'wizard')?.spells.classes).toStrictEqual([
      limits('wizard', 3, 5, 1, 8),
    ]);
    expect(optionOf(wizardAt(2, 900), 'wizard')?.spells.classes).toStrictEqual([
      limits('wizard', 3, 6, 2, 10),
    ]);
    expect(optionOf(wizardAt(4, 6500), 'wizard')?.spells.classes).toStrictEqual([
      limits('wizard', 4, 9, 3, 14),
    ]);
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

  it('adds the cantrip that an option of the class gives', () => {
    const cleric = (order: string) =>
      wizardCharacter({
        classes: [classLevels('cleric', 1)],
        xp: 300,
        classFeatureChoices: { 'cleric-divine-order': { order: [order] } },
      });
    expect(optionOf(cleric('thaumaturge'), 'cleric')?.spells.classes[0]?.cantrips).toBe(4);
    expect(optionOf(cleric('protector'), 'cleric')?.spells.classes[0]?.cantrips).toBe(3);
  });

  it('has the slots of Pact Magic, which are apart from the shared ones', () => {
    const warlock = wizardCharacter({
      classes: [classLevels('warlock', 2)],
      xp: 900,
      baseAbilityScores: abilityScores(8, 12, 13, 10, 14, 15),
    });
    expect(optionOf(warlock, 'warlock')?.spells.classes).toStrictEqual([
      limits('warlock', 2, 4, 2),
    ]);
  });

  it('has no cantrips at level 1 of a class that starts casting later', () => {
    const strong = fighterAt(1, 300, {
      baseAbilityScores: abilityScores(14, 8, 13, 8, 8, 13),
      backgroundAbilityIncreases: {},
    });
    expect(optionOf(strong, 'paladin')?.spells.classes).toStrictEqual([limits('paladin', 0, 2, 1)]);
  });

  it('lists the cantrips of another list that an option gives, apart from those of the class', () => {
    const paladin = fighterAt(1, 300, {
      classes: [classLevels('paladin', 1)],
      baseAbilityScores: abilityScores(14, 8, 13, 8, 8, 13),
      classFeatureChoices: { 'paladin-fighting-style': { style: ['blessed-warrior'] } },
      backgroundAbilityIncreases: {},
    });
    expect(optionOf(paladin, 'paladin')?.spells).toStrictEqual({
      classes: [limits('paladin', 0, 3, 1)],
      bonusCantrips: [{ sourceId: 'blessed-warrior', listClassId: 'cleric', count: 2 }],
    });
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

  it('is a skill of any, and a tool of a category, for a bard', () => {
    const grant = optionOf(bard, 'bard')?.multiclass;
    expect(grant?.skills.count).toBe(1);
    expect(grant?.skills.skillIds).toHaveLength(profile.skills.length - 5);
    expect(grant?.skills.skillIds).not.toContain('athletics');
    expect(grant?.tools.count).toBe(1);
    expect(grant?.tools.toolIds).toEqual([
      'bagpipes',
      'drum',
      'dulcimer',
      'flute',
      'horn',
      'lute',
      'lyre',
      'pan-flute',
      'shawm',
      'viol',
    ]);
  });

  it('is nothing for a class that gives nothing, and nothing for a class already held', () => {
    expect(optionOf(fighterAt(1, 300), 'barbarian')?.multiclass).toStrictEqual({
      skills: { count: 0, skillIds: [] },
      tools: { count: 0, toolIds: [] },
    });
    expect(optionOf(fighterAt(1, 300), 'fighter')?.multiclass).toBeNull();
  });

  it('is a skill from the class list, for a class that says so, which the character is not proficient in', () => {
    const ranger = fighterAt(1, 300, {
      baseAbilityScores: abilityScores(8, 13, 13, 8, 13, 8),
      backgroundAbilityIncreases: {},
    });
    expect(optionOf(ranger, 'ranger')?.multiclass?.skills).toStrictEqual({
      count: 1,
      skillIds: ['animal-handling', 'investigation', 'nature', 'perception'],
    });
  });
});
