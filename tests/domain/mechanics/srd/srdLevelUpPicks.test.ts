import { describe, expect, it } from 'vitest';
import type { LevelUpChoice, LevelUpResult } from '../../../../src/domain/character/Advancement';
import type { Character, CharacterSpells } from '../../../../src/domain/character/Character';
import { deriveStats } from '../../../../src/domain/character/deriveStats';
import { applyLevelUp } from '../../../../src/domain/character/levelUp';
import type { ValidationIssue } from '../../../../src/domain/character/ValidationIssue';
import { abilityScores, classLevels, srdProfile } from '../../character/characterFixtures';
import { fighterCharacter } from '../../character/creationFixtures';
import { only as one } from '../../character/issues';
import { fighterAt, masteredAt, plainChoice } from '../../character/levelUpFixtures';
import { spellsOf } from '../../character/spells';

const profile = await srdProfile();

const apply = (character: Character, choice: LevelUpChoice): LevelUpResult =>
  applyLevelUp(character, choice, profile);

const issuesOf = (result: LevelUpResult): readonly ValidationIssue[] => {
  if (result.ok) {
    throw new Error('Expected issues, got a character');
  }
  return result.issues;
};

const warningsOf = (result: LevelUpResult): readonly ValidationIssue[] => {
  if (!result.ok) {
    throw new Error(`Expected a character, got ${JSON.stringify(result.issues)}`);
  }
  return result.warnings;
};

const characterOf = (result: LevelUpResult): Character => {
  if (!result.ok) {
    throw new Error(`Expected a character, got ${JSON.stringify(result.issues)}`);
  }
  return result.character;
};

const pick = (classId: string, level: number, count: number): string[] =>
  profile.spells
    .filter((spell) => spell.level === level && spell.classes.includes(classId))
    .slice(0, count)
    .map(({ id }) => id);

const listFor = (classId: string, cantrips: number, prepared: number): CharacterSpells =>
  spellsOf({
    [classId]: {
      cantripIds: pick(classId, 0, cantrips),
      preparedIds: pick(classId, 1, prepared),
    },
  });

/** A character with only the class levels that it needs, and the XP of its next level. */
function caster(classId: string, level: number, overrides: Partial<Character> = {}): Character {
  const table = profile.xpByLevel;
  return fighterCharacter({
    classes: [classLevels(classId, level)],
    xp: table[level] as number,
    baseAbilityScores: abilityScores(8, 14, 13, 12, 14, 15),
    backgroundAbilityIncreases: {},
    speciesChoices: { skillful: 'stealth', versatile: 'skilled' },
    originFeats: {
      background: null,
      species: {
        kind: 'proficiencies',
        skillIds: ['animal-handling', 'medicine', 'investigation'],
        toolIds: [],
      },
    },
    feats: [],
    ...overrides,
  });
}

describe('the options of a feature', () => {
  const warlock = caster('warlock', 1, {
    classFeatureChoices: { 'warlock-eldritch-invocations': { invocations: ['pact-of-the-blade'] } },
    spells: listFor('warlock', 2, 2),
  });
  const invocations = (ids: string[], spells = warlock.spells): LevelUpChoice =>
    plainChoice('warlock', {
      picks: { 'warlock-eldritch-invocations': { invocations: ids } },
      spells,
    });
  const withThree = listFor('warlock', 2, 3);

  it('are all picked again when the number grows, and they replace what the character had', () => {
    const result = characterOf(
      apply(
        warlock,
        invocations(['pact-of-the-chain', 'agonizing-blast', 'repelling-blast'], withThree),
      ),
    );
    expect(result.classFeatureChoices).toStrictEqual({
      'warlock-eldritch-invocations': {
        invocations: ['pact-of-the-chain', 'agonizing-blast', 'repelling-blast'],
      },
    });
    expect(result.classes[0]?.level).toBe(2);
    expect(result.spells).toStrictEqual(withThree);
  });

  it('replace the cantrips the class lets it replace at a level, one for a warlock', () => {
    const cantrips = pick('warlock', 0, 4);
    const taking = (ids: string[]) =>
      invocations(
        ['pact-of-the-chain', 'agonizing-blast', 'repelling-blast'],
        spellsOf({
          warlock: { cantripIds: ids, preparedIds: pick('warlock', 1, 3) },
        }),
      );
    expect(apply(warlock, taking([cantrips[1] as string, cantrips[2] as string])).ok).toBe(true);
    expect(
      issuesOf(apply(warlock, taking([cantrips[2] as string, cantrips[3] as string]))),
    ).toStrictEqual(one('replacement-limit-exceeded', cantrips[1] as string, 1));
  });

  it('are as many as the table of the class says at the level', () => {
    expect(issuesOf(apply(warlock, invocations(['pact-of-the-blade'], withThree)))).toStrictEqual(
      one('feature-choice-count-mismatch', 'warlock-eldritch-invocations.invocations'),
    );
    expect(
      issuesOf(
        apply(
          warlock,
          invocations(
            ['pact-of-the-chain', 'agonizing-blast', 'repelling-blast', 'eldritch-spear'],
            withThree,
          ),
        ),
      ),
    ).toStrictEqual(
      one('feature-choice-count-mismatch', 'warlock-eldritch-invocations.invocations'),
    );
  });

  it('are offered by the feature and not repeated', () => {
    expect(
      issuesOf(
        apply(warlock, invocations(['pact-of-the-chain', 'ghost', 'repelling-blast'], withThree)),
      ),
    ).toStrictEqual(one('feature-option-not-offered', 'ghost'));
    expect(
      issuesOf(
        apply(
          warlock,
          invocations(['pact-of-the-chain', 'pact-of-the-chain', 'repelling-blast'], withThree),
        ),
      ),
    ).toStrictEqual(one('feature-option-duplicate', 'pact-of-the-chain'));
  });

  it('need the class level and the option they name, among the picks', () => {
    expect(
      issuesOf(
        apply(
          warlock,
          invocations(['pact-of-the-chain', 'agonizing-blast', 'gift-of-the-depths'], withThree),
        ),
      ),
    ).toStrictEqual(one('feature-option-prerequisite', 'gift-of-the-depths'));
    expect(
      issuesOf(
        apply(
          warlock,
          invocations(
            ['pact-of-the-chain', 'agonizing-blast', 'investment-of-the-chain-master'],
            withThree,
          ),
        ),
      ),
    ).toStrictEqual(one('feature-option-prerequisite', 'investment-of-the-chain-master'));
  });

  it('are not asked again when the table does not grow', () => {
    const second = characterOf(
      apply(
        warlock,
        invocations(['pact-of-the-chain', 'agonizing-blast', 'repelling-blast'], withThree),
      ),
    );
    const four = listFor('warlock', 2, 4);
    const third = apply(
      { ...second, xp: 900 },
      plainChoice('warlock', { subclassId: 'fiend-patron', spells: four }),
    );
    expect(characterOf(third).classFeatureChoices).toStrictEqual(second.classFeatureChoices);
    expect(
      issuesOf(
        apply(
          { ...second, xp: 900 },
          plainChoice('warlock', {
            subclassId: 'fiend-patron',
            picks: { 'warlock-eldritch-invocations': { invocations: ['eldritch-spear'] } },
            spells: four,
          }),
        ),
      ),
    ).toStrictEqual(one('feature-choice-unexpected', 'warlock-eldritch-invocations.invocations'));
  });

  it('are picked in full for a sorcerer at level 2, two metamagic options', () => {
    const sorcerer = caster('sorcerer', 1, {
      spells: listFor('sorcerer', 4, 2),
    });
    const spells = listFor('sorcerer', 4, 4);
    const choice = plainChoice('sorcerer', {
      picks: { 'sorcerer-metamagic': { metamagic: ['quickened-spell', 'careful-spell'] } },
      spells,
    });
    const result = characterOf(apply(sorcerer, choice));
    expect(result.classFeatureChoices['sorcerer-metamagic']).toStrictEqual({
      metamagic: ['quickened-spell', 'careful-spell'],
    });
    expect(result.spells).toStrictEqual(spells);
  });

  it('are kept for the features the level does not touch, and added to by a class that is new', () => {
    const cleric = caster('cleric', 1, {
      classFeatureChoices: { 'cleric-divine-order': { order: ['protector'] } },
      spells: listFor('cleric', 3, 4),
    });
    const spells = listFor('cleric', 3, 5);
    const result = characterOf(apply(cleric, plainChoice('cleric', { spells })));
    expect(result.classFeatureChoices).toStrictEqual({
      'cleric-divine-order': { order: ['protector'] },
    });
  });
});

describe('the features of the subclass chosen', () => {
  const twoCircles = {
    ...profile,
    classes: profile.classes.map((definition) =>
      definition.id === 'druid'
        ? {
            ...definition,
            subclasses: [
              ...definition.subclasses,
              {
                ...definition.subclasses[0],
                id: 'circle-of-the-moon',
                features: (definition.subclasses[0]?.features ?? []).map((feature) => ({
                  ...feature,
                  id: feature.id.replace('land-', 'moon-'),
                })),
              },
            ],
          }
        : definition,
    ),
  } as never;
  const druid = caster('druid', 2, {
    classFeatureChoices: { 'druid-primal-order': { order: ['warden'] } },
    spells: listFor('druid', 2, 4),
  });
  const joining = (subclassId: string, spells: CharacterSpells): LevelUpChoice =>
    plainChoice('druid', {
      subclassId,
      picks: {
        [`${subclassId === 'circle-of-the-moon' ? 'moon' : 'land'}-circle-of-the-land-spells`]: {
          terrain: ['arid'],
        },
      },
      spells,
    });

  it('are asked of that subclass alone', () => {
    const spells = listFor('druid', 2, 6);
    const result = applyLevelUp(druid, joining('circle-of-the-moon', spells), twoCircles);
    expect(result.ok).toBe(true);
    expect(applyLevelUp(druid, joining('circle-of-the-land', spells), twoCircles).ok).toBe(true);
  });
});

describe('the choices of other classes', () => {
  it('are kept as they were when another class records its own', () => {
    const both = (sorcererPrepared: number) =>
      spellsOf({
        sorcerer: {
          cantripIds: pick('sorcerer', 0, 4),
          preparedIds: pick('sorcerer', 1, sorcererPrepared),
        },
        cleric: { cantripIds: pick('cleric', 0, 3), preparedIds: pick('cleric', 1, 4) },
      });
    const character = caster('sorcerer', 1, {
      classes: [classLevels('sorcerer', 1), classLevels('cleric', 1)],
      xp: 900,
      classFeatureChoices: { 'cleric-divine-order': { order: ['protector'] } },
      spells: both(2),
    });
    const result = characterOf(
      apply(
        character,
        plainChoice('sorcerer', {
          picks: { 'sorcerer-metamagic': { metamagic: ['quickened-spell', 'careful-spell'] } },
          spells: both(4),
        }),
      ),
    );
    expect(result.classFeatureChoices).toStrictEqual({
      'cleric-divine-order': { order: ['protector'] },
      'sorcerer-metamagic': { metamagic: ['quickened-spell', 'careful-spell'] },
    });
  });
});

describe('the alternative to a fighting style', () => {
  const paladin = caster('paladin', 1, {
    baseAbilityScores: abilityScores(14, 8, 13, 8, 10, 15),
    spells: listFor('paladin', 0, 2),
  });
  const spells = (bonus: Record<string, string[]> = {}) =>
    spellsOf({ paladin: { preparedIds: pick('paladin', 1, 3) } }, bonus);
  const styled = (picks: string[], bonus: Record<string, string[]> = {}) =>
    plainChoice('paladin', {
      picks: { 'paladin-fighting-style': { style: picks } },
      spells: spells(bonus),
    });
  const warrior = { 'blessed-warrior': ['guidance', 'light'] };

  it('is recorded among the choices of the class, and not as a feat, with its two cleric cantrips', () => {
    const result = characterOf(apply(paladin, styled(['blessed-warrior'], warrior)));
    expect(result.classFeatureChoices).toStrictEqual({
      'paladin-fighting-style': { style: ['blessed-warrior'] },
    });
    expect(result.spells.bonusCantripIds).toStrictEqual(warrior);
    expect(result.spells.byClass.paladin?.cantripIds).toStrictEqual([]);
    expect(result.feats).toStrictEqual([]);
  });

  it('asks for exactly two cantrips of the cleric list, which are not those of the paladin', () => {
    const issues = (ids: string[]) =>
      issuesOf(apply(paladin, styled(['blessed-warrior'], { 'blessed-warrior': ids })));
    const mismatch = {
      code: 'bonus-cantrip-count-mismatch',
      subject: 'blessed-warrior',
      severity: 'error',
      expected: 2,
    };
    expect(issues(['guidance'])).toStrictEqual([mismatch]);
    expect(issues(['guidance', 'light', 'resistance'])).toStrictEqual([mismatch]);
    expect(issues(['guidance', 'fire-bolt'])).toStrictEqual(
      one('spell-not-on-class-list', 'fire-bolt'),
    );
    expect(issues(['guidance', 'guidance'])).toStrictEqual(one('spell-duplicate', 'guidance'));
    expect(issues(['guidance', 'bless'])).toStrictEqual(one('cantrip-not-a-cantrip', 'bless'));
    expect(issuesOf(apply(paladin, styled(['blessed-warrior'])))).toStrictEqual([mismatch]);
  });

  it('gives no cantrips when the pick is a feat, and refuses those that nothing gave', () => {
    expect(issuesOf(apply(paladin, styled(['defense'], warrior)))).toStrictEqual(
      one('spells-not-allowed', 'blessed-warrior'),
    );
  });

  it('is a feat when the pick is a feat, with the level it came at', () => {
    const result = characterOf(apply(paladin, styled(['defense'])));
    expect(result.feats).toStrictEqual([
      {
        featId: 'defense',
        source: { kind: 'class', classId: 'paladin', level: 2 },
        choices: null,
        abilityIncreases: {},
      },
    ]);
    expect(result.classFeatureChoices).toStrictEqual({});
  });

  it('is one pick, of the category the style asks for', () => {
    expect(issuesOf(apply(paladin, styled([])))).toStrictEqual(
      one('feature-choice-count-mismatch', 'paladin-fighting-style.style'),
    );
    expect(issuesOf(apply(paladin, styled(['blessed-warrior', 'defense'])))).toStrictEqual(
      one('feature-choice-count-mismatch', 'paladin-fighting-style.style'),
    );
    expect(issuesOf(apply(paladin, styled(['skilled'])))).toStrictEqual(
      one('feat-not-offered', 'skilled'),
    );
  });
});

describe('the skills and languages a level gives', () => {
  const bard = (level: number, overrides: Partial<Character> = {}) => {
    const count = [2, 2, 2, 3, 3][level - 1] as number;
    return caster('bard', level, {
      proficiencies: {
        skillIds: ['insight', 'deception', 'persuasion'],
        expertiseSkillIds: [],
        toolIds: ['lute', 'lyre', 'flute'],
        backgroundToolId: null,
        languageIds: ['elvish', 'dwarvish'],
        weaponIds: [],
      },
      spells: listFor('bard', count, [4, 5, 6, 7][level - 1] as number),
      ...overrides,
    });
  };
  const bardSpells = (level: number) =>
    listFor('bard', [2, 2, 2, 3, 3][level - 1] as number, [4, 5, 6, 7][level - 1] as number);
  const expertise = (ids: string[]) =>
    plainChoice('bard', { picks: { 'bard-expertise': { expertise: ids } }, spells: bardSpells(2) });

  it('are expertise in skills the character is proficient in, added to those it had', () => {
    const result = characterOf(apply(bard(1), expertise(['insight', 'deception'])));
    expect(result.proficiencies.expertiseSkillIds).toEqual(['insight', 'deception']);
    expect(result.proficiencies.skillIds).toEqual(['insight', 'deception', 'persuasion']);
    const skills = deriveStats(result, profile).skills;
    expect(skills.find(({ skillId }) => skillId === 'insight')?.proficiency).toBe('expertise');
  });

  it('are expertise only in proficient skills, as many as asked, and not twice', () => {
    expect(issuesOf(apply(bard(1), expertise(['insight', 'arcana'])))).toStrictEqual(
      one('expertise-not-proficient', 'arcana'),
    );
    expect(issuesOf(apply(bard(1), expertise(['insight'])))).toStrictEqual(
      one('feature-choice-count-mismatch', 'bard-expertise.expertise'),
    );
    expect(issuesOf(apply(bard(1), expertise(['insight', 'insight'])))).toStrictEqual(
      one('expertise-duplicate', 'insight'),
    );
    const already = bard(1, {
      proficiencies: { ...bard(1).proficiencies, expertiseSkillIds: ['insight'] },
    });
    expect(issuesOf(apply(already, expertise(['insight', 'deception'])))).toStrictEqual(
      one('expertise-duplicate', 'insight'),
    );
  });

  it('are skills of any kind for the college of lore, which the character was not proficient in', () => {
    const second = bard(2, { classes: [classLevels('bard', 2)] });
    const lore = (ids: string[]) =>
      plainChoice('bard', {
        subclassId: 'college-of-lore',
        picks: { 'lore-bonus-proficiencies': { skills: ids } },
        spells: bardSpells(3),
      });
    const result = characterOf(apply(second, lore(['arcana', 'history', 'nature'])));
    expect(result.proficiencies.skillIds).toEqual([
      'insight',
      'deception',
      'persuasion',
      'arcana',
      'history',
      'nature',
    ]);
    expect(result.classes[0]?.subclassId).toBe('college-of-lore');
    expect(warningsOf(apply(second, lore(['arcana', 'history', 'insight'])))).toStrictEqual(
      one('skill-redundant', 'insight'),
    );
    expect(issuesOf(apply(second, lore(['arcana', 'history', 'ghost'])))).toStrictEqual(
      one('skill-not-offered', 'ghost'),
    );
    expect(warningsOf(apply(second, lore(['arcana', 'arcana', 'history'])))).toStrictEqual(
      one('skill-redundant', 'arcana'),
    );
    expect(issuesOf(apply(second, lore(['arcana', 'history'])))).toStrictEqual(
      one('feature-choice-count-mismatch', 'lore-bonus-proficiencies.skills'),
    );
  });

  it('are skills of the class list when the feature says so, from the proficiencies, a narrower list or none', () => {
    const narrow = {
      ...profile,
      classes: profile.classes.map((definition) =>
        definition.id === 'bard'
          ? {
              ...definition,
              features: definition.features.map((feature) =>
                feature.id === 'bard-expertise'
                  ? {
                      ...feature,
                      choices: [
                        {
                          kind: 'skill' as const,
                          id: 'expertise',
                          count: 2,
                          pool: {
                            source: 'proficient' as const,
                            skillIds: ['insight', 'persuasion'],
                          },
                        },
                        {
                          kind: 'skill' as const,
                          id: 'trained',
                          count: 1,
                          pool: {
                            source: 'class-skills' as const,
                            skillIds: ['history', 'arcana', 'insight'],
                          },
                        },
                      ],
                    }
                  : feature,
              ),
            }
          : definition,
      ),
    };
    const choice = (expertiseIds: string[], trained: string[]) =>
      plainChoice('bard', {
        picks: { 'bard-expertise': { expertise: expertiseIds, trained } },
        spells: bardSpells(2),
      });
    const ok = applyLevelUp(bard(1), choice(['insight', 'persuasion'], ['history']), narrow);
    expect(characterOf(ok).proficiencies.skillIds).toEqual([
      'insight',
      'deception',
      'persuasion',
      'history',
    ]);
    expect(
      issuesOf(applyLevelUp(bard(1), choice(['insight', 'deception'], ['history']), narrow)),
    ).toStrictEqual(one('skill-not-offered', 'deception'));
    expect(
      issuesOf(applyLevelUp(bard(1), choice(['insight', 'persuasion'], ['nature']), narrow)),
    ).toStrictEqual(one('skill-not-offered', 'nature'));
    expect(
      warningsOf(applyLevelUp(bard(1), choice(['insight', 'persuasion'], ['insight']), narrow)),
    ).toStrictEqual(one('skill-redundant', 'insight'));
  });
});

describe('joining a class', () => {
  const rogue = (overrides: Partial<LevelUpChoice> = {}): LevelUpChoice =>
    plainChoice('rogue', {
      hitPoints: { kind: 'roll', value: 7 },
      picks: {
        'rogue-expertise': { expertise: ['insight', 'survival'] },
        'rogue-thieves-cant': { language: ['orc'] },
      },
      multiclass: { skillIds: ['perception'], toolIds: [] },
      weaponMasteries: masteredAt('rogue', 1),
      ...overrides,
    });
  const fighter = fighterAt(1, 300);

  it('adds the class at level 1 with its first hit points, its picks and the skills it gives', () => {
    const result = characterOf(apply(fighter, rogue()));
    expect(result.classes).toStrictEqual([
      { classId: 'fighter', subclassId: null, level: 1, hitPointRolls: [] },
      { classId: 'rogue', subclassId: null, level: 1, hitPointRolls: [7] },
    ]);
    expect(result.proficiencies).toStrictEqual({
      skillIds: ['insight', 'survival', 'perception'],
      expertiseSkillIds: ['insight', 'survival'],
      toolIds: [],
      backgroundToolId: 'dice',
      languageIds: ['elvish', 'dwarvish', 'orc'],
      weaponIds: [],
    });
    expect(result.hitPoints.current).toBe(12 + 7 + 2);
    expect(deriveStats(result, profile).totalLevel).toBe(2);
  });

  it('takes the fixed hit points of the class when none are rolled', () => {
    const result = characterOf(apply(fighter, rogue({ hitPoints: { kind: 'fixed' } })));
    expect(result.classes[1]?.hitPointRolls).toEqual([5]);
  });

  it('keeps the classes in the order they were taken, and adds the level to the class the character has', () => {
    const joined = characterOf(apply(fighter, rogue()));
    const next = characterOf(
      apply(
        { ...joined, xp: 900 },
        plainChoice('rogue', { picks: {}, hitPoints: { kind: 'roll', value: 2 } }),
      ),
    );
    expect(next.classes.map(({ classId, level }) => [classId, level])).toEqual([
      ['fighter', 1],
      ['rogue', 2],
    ]);
    expect(next.classes[1]?.hitPointRolls).toEqual([7, 2]);
  });

  it('refuses a skill the class does not offer, a repeated one, or the wrong number', () => {
    const issues = (skillIds: string[]) =>
      issuesOf(apply(fighter, rogue({ multiclass: { skillIds, toolIds: [] } })));
    expect(issues(['arcana'])).toStrictEqual(one('multiclass-choice-invalid', 'arcana'));
    expect(issues(['insight'])).toStrictEqual(one('multiclass-choice-invalid', 'insight'));
    expect(issues([])).toStrictEqual(one('multiclass-choice-invalid', 'skills'));
    expect(issues(['perception', 'acrobatics'])).toStrictEqual(
      one('multiclass-choice-invalid', 'skills'),
    );
    expect(issues(['perception', 'perception'])).toEqual([
      { code: 'multiclass-choice-invalid', subject: 'skills', severity: 'error' },
      { code: 'multiclass-choice-invalid', subject: 'perception', severity: 'error' },
    ]);
  });

  it('gives no skill or tool for a class that gives none, or for the class the character has', () => {
    const barbarian = plainChoice('barbarian', { weaponMasteries: masteredAt('barbarian', 1) });
    expect(apply(fighter, barbarian).ok).toBe(true);
    expect(
      issuesOf(
        apply(fighter, { ...barbarian, multiclass: { skillIds: ['stealth'], toolIds: ['dice'] } }),
      ),
    ).toEqual([
      { code: 'multiclass-choice-invalid', subject: 'skills', severity: 'error' },
      { code: 'multiclass-choice-invalid', subject: 'stealth', severity: 'error' },
      { code: 'multiclass-choice-invalid', subject: 'tools', severity: 'error' },
      { code: 'multiclass-choice-invalid', subject: 'dice', severity: 'error' },
    ]);
    expect(
      issuesOf(
        apply(
          fighter,
          plainChoice('fighter', { multiclass: { skillIds: ['stealth'], toolIds: [] } }),
        ),
      ),
    ).toStrictEqual(one('multiclass-choice-invalid', 'stealth'));
    expect(
      issuesOf(
        apply(fighter, plainChoice('fighter', { multiclass: { skillIds: [], toolIds: ['dice'] } })),
      ),
    ).toStrictEqual(one('multiclass-choice-invalid', 'dice'));
  });

  it('gives a tool, from the category the class names, to a bard', () => {
    const base = fighterAt(1, 300, {
      baseAbilityScores: abilityScores(15, 14, 13, 8, 10, 14),
      backgroundAbilityIncreases: {},
    });
    const bard = (toolIds: string[], skillIds = ['arcana']) =>
      plainChoice('bard', {
        multiclass: { skillIds, toolIds },
        spells: listFor('bard', 2, 4),
      });
    const result = characterOf(apply(base, bard(['lute'])));
    expect(result.proficiencies.toolIds).toEqual(['lute']);
    expect(result.proficiencies.skillIds).toEqual(['insight', 'survival', 'arcana']);
    expect(issuesOf(apply(base, bard(['dice'])))).toStrictEqual(
      one('multiclass-choice-invalid', 'dice'),
    );
    expect(issuesOf(apply(base, bard([])))).toStrictEqual(
      one('multiclass-choice-invalid', 'tools'),
    );
  });

  it('asks for the languages of the features of the class as the options said', () => {
    const withLanguages = (languageIds: string[]) =>
      apply(
        fighter,
        rogue({
          picks: {
            'rogue-expertise': { expertise: ['insight', 'survival'] },
            'rogue-thieves-cant': { language: languageIds },
          },
        }),
      );
    const issues = (languageIds: string[]) => issuesOf(withLanguages(languageIds));
    expect(issues([])).toStrictEqual(
      one('feature-choice-count-mismatch', 'rogue-thieves-cant.language'),
    );
    expect(issues(['ghost'])).toStrictEqual(one('language-not-offered', 'ghost'));
    expect(warningsOf(withLanguages(['elvish']))).toStrictEqual(
      one('language-redundant', 'elvish'),
    );
    expect(warningsOf(withLanguages(['common']))).toStrictEqual(
      one('language-redundant', 'common'),
    );
    expect(characterOf(withLanguages(['abyssal'])).proficiencies.languageIds).toEqual([
      'elvish',
      'dwarvish',
      'abyssal',
    ]);
  });

  it('asks for the expertise of the new class in the skills it has, among them those it just gave', () => {
    const issues = (expertise: string[]) =>
      issuesOf(
        apply(
          fighter,
          rogue({
            picks: {
              'rogue-expertise': { expertise },
              'rogue-thieves-cant': { language: ['orc'] },
            },
          }),
        ),
      );
    expect(issues(['arcana', 'survival'])).toStrictEqual(one('expertise-not-proficient', 'arcana'));
  });
});
