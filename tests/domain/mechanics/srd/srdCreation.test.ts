import { describe, expect, it } from 'vitest';
import type {
  AbilityScoreMethod,
  Character,
  ClassSpells,
} from '../../../../src/domain/character/Character';
import { validateCreation } from '../../../../src/domain/character/creation';
import { deriveStats } from '../../../../src/domain/character/deriveStats';
import type { ValidationIssue } from '../../../../src/domain/character/ValidationIssue';
import { MechanicsError } from '../../../../src/domain/mechanics/MechanicsError';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { abilityScores, classLevels, feat, srdProfile } from '../../character/characterFixtures';
import {
  clericCharacter,
  clericInitiate,
  fighterCharacter,
  rogueCharacter,
  startingCoins,
  withFullHitPoints,
  wizardCharacter,
  wizardInitiate,
} from '../../character/creationFixtures';
import { only } from '../../character/issues';
import { noSpells, spellsOf } from '../../character/spells';

const profile = await srdProfile();

const found = (character: Character, against: RuleProfile = profile): ValidationIssue[] =>
  validateCreation(character, against);

const withCharacter = (
  character: Character,
  overrides: Partial<Character>,
  against: RuleProfile = profile,
): Character => withFullHitPoints({ ...character, ...overrides }, against);

const packaged = (
  character: Character,
  classPackageId: string,
  backgroundPackageId: string,
): Character => ({
  ...character,
  creation: { ...character.creation, startingEquipment: { classPackageId, backgroundPackageId } },
  coins: startingCoins({
    ...character,
    creation: { ...character.creation, startingEquipment: { classPackageId, backgroundPackageId } },
  }),
});

/** The character with what it bought and the coins it has left. */
const buying = (
  character: Character,
  purchases: Character['creation']['purchases'],
  coins: Character['coins'],
): Character => ({
  ...character,
  creation: { ...character.creation, purchases },
  coins,
  equipment: [
    ...character.equipment,
    ...purchases.map(({ itemId, quantity }) => ({ itemId, quantity, equipped: false })),
  ],
});

describe('a valid new character', () => {
  it.each([
    ['fighter', fighterCharacter()],
    ['wizard', wizardCharacter()],
    ['cleric', clericCharacter()],
    ['rogue', rogueCharacter()],
  ])('has no issues: %s', (_name, draft) => {
    expect(found(draft)).toStrictEqual([]);
  });

  it('does not change what it is given', () => {
    const draft = fighterCharacter();
    const before = structuredClone(draft);
    found(draft);
    expect(draft).toStrictEqual(before);
  });
});

describe('what the profile lacks', () => {
  it.each([
    ['class', { classes: [classLevels('artificer', 1)] }, 'unknown-class', 'artificer'],
    ['species', { speciesId: 'tabaxi' }, 'unknown-species', 'tabaxi'],
    ['background', { backgroundId: 'hermit' }, 'unknown-background', 'hermit'],
    [
      'skill',
      { proficiencies: { ...fighterCharacter().proficiencies, skillIds: ['juggling'] } },
      'unknown-skill',
      'juggling',
    ],
    [
      'spell',
      { spells: spellsOf({ fighter: { cantripIds: ['ghost-spell'] } }) },
      'unknown-spell',
      'ghost-spell',
    ],
  ] as const)(
    'is reported by its own code and nothing else: %s',
    (_name, overrides, code, subject) => {
      const character = { ...fighterCharacter(), ...overrides } as Character;
      expect(found(character)).toStrictEqual(only(code, subject));
    },
  );

  it('has no class at all', () => {
    expect(found(fighterCharacter({ classes: [] }))).toStrictEqual(only('no-class', 'character-1'));
  });
});

describe('the alignment', () => {
  it('is none, or one the profile offers', () => {
    expect(found(fighterCharacter({ alignmentId: null }))).toStrictEqual([]);
    expect(found(fighterCharacter({ alignmentId: 'chaotic-good' }))).toStrictEqual([]);
    expect(found(fighterCharacter({ alignmentId: 'chaotic-pizza' }))).toStrictEqual(
      only('alignment-not-offered', 'chaotic-pizza'),
    );
  });
});

describe('the level', () => {
  it('is one: a higher level is not a new character', () => {
    expect(found(fighterCharacter({ classes: [classLevels('fighter', 2)] }))).toStrictEqual(
      only('not-level-one', 'character-1', 1),
    );
  });

  it('is one in total, not one in each class', () => {
    const character = fighterCharacter({
      classes: [classLevels('fighter', 1), classLevels('rogue', 1)],
    });
    expect(found(character)).toStrictEqual(only('not-level-one', 'character-1', 1));
  });

  it('has no subclass before the level of the class gives it', () => {
    const character = fighterCharacter({
      classes: [classLevels('fighter', 1, { subclassId: 'champion' })],
    });
    expect(found(withCharacter(character, {}))).toStrictEqual(
      only('subclass-before-its-level', 'champion'),
    );
  });

  it('may have a subclass in a profile whose class gives it at level 1', () => {
    const early: RuleProfile = {
      ...profile,
      classes: profile.classes.map((definition) =>
        definition.id === 'fighter' ? { ...definition, subclassLevel: 1 } : definition,
      ),
    };
    const character = fighterCharacter({
      classes: [classLevels('fighter', 1, { subclassId: 'champion' })],
    });
    expect(found(withCharacter(character, {}, early), early)).toStrictEqual([]);
  });
});

describe('the ability scores', () => {
  const fighterWith = (
    scores: ReturnType<typeof abilityScores>,
    method: AbilityScoreMethod,
  ): Character =>
    withCharacter(fighterCharacter(), {
      baseAbilityScores: scores,
      creation: { ...fighterCharacter().creation, abilityScoreMethod: method },
    });

  it('are the standard array, in any assignment', () => {
    expect(
      found(fighterWith(abilityScores(8, 10, 12, 13, 14, 15), { kind: 'standard-array' })),
    ).toStrictEqual([]);
  });

  it('are refused when they are not the standard array', () => {
    for (const scores of [
      abilityScores(15, 14, 13, 12, 10, 9),
      abilityScores(15, 15, 13, 12, 10, 8),
      abilityScores(15, 14, 13, 12, 10, 10),
    ]) {
      expect(found(fighterWith(scores, { kind: 'standard-array' }))).toStrictEqual(
        only('standard-array-not-assigned', 'base'),
      );
    }
  });

  it('are bought with the 27 points of the budget, the whole budget or less', () => {
    const point = { kind: 'point-buy' } as const;
    expect(found(fighterWith(abilityScores(15, 15, 15, 8, 8, 8), point))).toStrictEqual([]);
    expect(found(fighterWith(abilityScores(13, 13, 13, 12, 12, 12), point))).toStrictEqual([]);
    expect(found(fighterWith(abilityScores(8, 8, 8, 8, 8, 8), point))).toStrictEqual([]);
  });

  it('cannot cost more than the budget', () => {
    const point = { kind: 'point-buy' } as const;
    expect(found(fighterWith(abilityScores(15, 15, 15, 9, 8, 8), point))).toStrictEqual(
      only('point-buy-over-budget', '28', 27),
    );
    expect(found(fighterWith(abilityScores(15, 15, 15, 10, 10, 10), point))).toStrictEqual(
      only('point-buy-over-budget', '33', 27),
    );
  });

  it('cannot have a score the table of costs lacks, and then cost nothing is said', () => {
    const point = { kind: 'point-buy' } as const;
    expect(found(fighterWith(abilityScores(16, 8, 8, 8, 8, 7), point))).toStrictEqual([
      { code: 'point-buy-score-out-of-range', subject: 'str', severity: 'error' },
      { code: 'point-buy-score-out-of-range', subject: 'cha', severity: 'error' },
    ]);
    expect(found(fighterWith(abilityScores(16, 15, 15, 15, 15, 15), point))).toStrictEqual(
      only('point-buy-score-out-of-range', 'str'),
    );
  });

  it('are the sums of the dice that were thrown, which the draft keeps', () => {
    const dice = [
      [6, 5, 4, 1],
      [3, 3, 3, 3],
      [1, 1, 1, 2],
      [6, 6, 6, 6],
      [2, 5, 1, 4],
      [1, 6, 1, 3],
    ];
    const rolled = { kind: 'rolled', dice } as const;
    expect(found(fighterWith(abilityScores(18, 15, 11, 10, 9, 4), rolled))).toStrictEqual([]);
    expect(found(fighterWith(abilityScores(18, 15, 11, 10, 9, 5), rolled))).toStrictEqual(
      only('rolled-scores-mismatch', 'base'),
    );
  });

  it('cannot come from dice that were not thrown', () => {
    const sets = Array.from({ length: 6 }, () => [6, 6, 6, 6]);
    const scores = abilityScores(18, 18, 18, 18, 18, 18);
    expect(found(fighterWith(scores, { kind: 'rolled', dice: sets }))).toStrictEqual([]);
    expect(
      found(fighterWith(scores, { kind: 'rolled', dice: [...sets.slice(1), [6, 6, 6, 7]] })),
    ).toStrictEqual(only('rolled-dice-invalid', 'dice'));
    expect(found(fighterWith(scores, { kind: 'rolled', dice: sets.slice(1) }))).toStrictEqual(
      only('rolled-dice-invalid', 'dice'),
    );
  });
});

describe('the increases of the background', () => {
  const increases = (backgroundAbilityIncreases: Character['backgroundAbilityIncreases']) =>
    withCharacter(fighterCharacter(), { backgroundAbilityIncreases });

  it('are +2 and +1, or +1 three times, among the abilities the background offers', () => {
    expect(found(increases({ str: 2, dex: 1 }))).toStrictEqual([]);
    expect(found(increases({ con: 1, dex: 2 }))).toStrictEqual([]);
    expect(found(increases({ str: 1, dex: 1, con: 1 }))).toStrictEqual([]);
  });

  it('are refused in any other shape', () => {
    for (const shape of [
      {},
      { str: 2 },
      { str: 1 },
      { str: 1, dex: 1 },
      { str: 2, dex: 2 },
      { str: 3 },
      { str: 2, dex: 1, con: 1 },
      { str: 2, dex: 0 },
      { str: 2.5, dex: 0.5 },
      { str: 3, dex: -1 },
    ]) {
      expect(found(increases(shape))).toStrictEqual(only('background-increase-invalid', 'soldier'));
    }
  });

  it('are refused on an ability the background does not offer', () => {
    expect(found(increases({ str: 2, int: 1 }))).toStrictEqual(
      only('background-increase-not-offered', 'int'),
    );
    expect(found(increases({ int: 1, wis: 1, cha: 1 }))).toStrictEqual([
      { code: 'background-increase-not-offered', subject: 'int', severity: 'error' },
      { code: 'background-increase-not-offered', subject: 'wis', severity: 'error' },
      { code: 'background-increase-not-offered', subject: 'cha', severity: 'error' },
    ]);
  });
});

describe('the increases of the background past the maximum', () => {
  it('are refused for the ability that would pass 20', () => {
    const high = withCharacter(fighterCharacter(), {
      baseAbilityScores: abilityScores(19, 14, 13, 8, 10, 12),
      backgroundAbilityIncreases: { str: 2, dex: 1 },
    });
    expect(found(high).filter(({ code }) => code === 'ability-score-above-maximum')).toStrictEqual(
      only('ability-score-above-maximum', 'str'),
    );
  });
});

describe('the skills', () => {
  const picking = (skillIds: string[]) =>
    withCharacter(fighterCharacter(), {
      proficiencies: { ...fighterCharacter().proficiencies, skillIds },
    });

  it('are as many as the class gives, from its list', () => {
    expect(found(picking(['acrobatics', 'history']))).toStrictEqual([]);
  });

  it('are counted: too few or too many', () => {
    expect(found(picking(['insight']))).toStrictEqual(only('skill-count-mismatch', 'fighter'));
    expect(found(picking([]))).toStrictEqual(only('skill-count-mismatch', 'fighter'));
    expect(found(picking(['insight', 'survival', 'history']))).toStrictEqual(
      only('skill-count-mismatch', 'fighter'),
    );
  });

  it('are refused when the class does not offer them', () => {
    expect(found(picking(['insight', 'arcana']))).toStrictEqual(
      only('skill-not-offered', 'arcana'),
    );
  });

  it('are not taken twice: not from the background, not from the species, not by the same pick', () => {
    expect(found(picking(['athletics', 'history']))).toStrictEqual(
      only('skill-redundant', 'athletics'),
    );
    expect(found(picking(['intimidation', 'history']))).toStrictEqual(
      only('skill-redundant', 'intimidation'),
    );
    expect(found(picking(['history', 'history']))).toStrictEqual(
      only('skill-redundant', 'history'),
    );
    const stealthy = withCharacter(wizardCharacter(), {
      speciesChoices: { skillful: 'insight', versatile: 'alert' },
    });
    expect(found(stealthy)).toStrictEqual(only('skill-redundant', 'insight'));
  });
});

describe('a skill that a level 1 feature of the class gives', () => {
  const houseWith = (source: 'any' | 'class-skills'): RuleProfile => ({
    ...profile,
    classes: profile.classes.map((definition) =>
      definition.id === 'fighter'
        ? {
            ...definition,
            features: definition.features.map((feature, index) =>
              index === 0
                ? {
                    ...feature,
                    choices: [
                      ...feature.choices,
                      {
                        kind: 'skill' as const,
                        id: 'bonus',
                        count: 1,
                        pool: { source, skillIds: null },
                      },
                    ],
                  }
                : feature,
            ),
          }
        : definition,
    ),
  });
  const picking = (skillIds: string[], house: RuleProfile) =>
    withCharacter(
      fighterCharacter(),
      { proficiencies: { ...fighterCharacter().proficiencies, skillIds } },
      house,
    );

  it('from any skill adds to the count and offers every skill of the profile', () => {
    const house = houseWith('any');
    expect(found(picking(['insight', 'survival', 'arcana'], house), house)).toStrictEqual([]);
    expect(found(picking(['insight', 'survival'], house), house)).toStrictEqual(
      only('skill-count-mismatch', 'fighter'),
    );
  });

  it('from the class skills adds to the count and offers no more skills than the class does', () => {
    const house = houseWith('class-skills');
    expect(found(picking(['insight', 'survival', 'arcana'], house), house)).toStrictEqual(
      only('skill-not-offered', 'arcana'),
    );
    expect(found(picking(['insight', 'survival', 'history'], house), house)).toStrictEqual([]);
  });
});

describe('the choices of the species', () => {
  it('are all made', () => {
    expect(found(withCharacter(fighterCharacter(), { speciesChoices: {} }))).toStrictEqual([
      { code: 'species-choice-missing', subject: 'skillful', severity: 'error' },
      { code: 'species-choice-missing', subject: 'versatile', severity: 'error' },
    ]);
    expect(
      found(withCharacter(fighterCharacter(), { speciesChoices: { versatile: 'alert' } })),
    ).toStrictEqual(only('species-choice-missing', 'skillful'));
  });

  it('are a choice the species has, with an option it offers', () => {
    expect(
      found({
        ...fighterCharacter({
          speciesChoices: { skillful: 'stealth', versatile: 'archery' },
        }),
      }),
    ).toStrictEqual(only('unknown-species-choice', 'versatile:archery'));
  });

  it('give a feat that the background does not give already', () => {
    expect(
      found(
        withCharacter(rogueCharacter(), {
          speciesChoices: { skillful: 'history', versatile: 'alert' },
        }),
      ),
    ).toStrictEqual(only('feat-not-repeatable', 'alert'));
    expect(
      found(
        withCharacter(rogueCharacter(), {
          speciesChoices: { skillful: 'history', versatile: 'skilled' },
          originFeats: {
            background: null,
            species: {
              kind: 'proficiencies',
              skillIds: ['arcana', 'nature', 'religion'],
              toolIds: [],
            },
          },
        }),
      ),
    ).toStrictEqual([]);
    expect(
      found(
        withCharacter(wizardCharacter(), {
          speciesChoices: { skillful: 'history', versatile: 'magic-initiate' },
          originFeats: { background: wizardInitiate, species: clericInitiate },
        }),
      ),
    ).toStrictEqual([{ code: 'skill-redundant', subject: 'history', severity: 'warning' }]);
  });
});

describe('the languages', () => {
  const speaking = (languageIds: string[], draft = fighterCharacter()) =>
    withCharacter(draft, { proficiencies: { ...draft.proficiencies, languageIds } });

  it('are two of the standard table besides Common', () => {
    expect(found(speaking(['elvish', 'dwarvish']))).toStrictEqual([]);
    expect(found(speaking(['halfling', 'common-sign-language']))).toStrictEqual([]);
  });

  it('are counted by the profile', () => {
    expect(found(speaking(['elvish']))).toStrictEqual(only('language-count-mismatch', 'languages'));
    expect(found(speaking([]))).toStrictEqual(only('language-count-mismatch', 'languages'));
    expect(found(speaking(['elvish', 'dwarvish', 'orc']))).toStrictEqual(
      only('language-count-mismatch', 'languages'),
    );
  });

  it('are not Common, which everyone knows, nor repeated', () => {
    expect(found(speaking(['common', 'elvish']))).toStrictEqual(
      only('language-redundant', 'common'),
    );
    expect(found(speaking(['elvish', 'elvish']))).toStrictEqual(
      only('language-redundant', 'elvish'),
    );
  });

  it('are from the standard table: a rare one is not for the picking', () => {
    expect(found(speaking(['elvish', 'abyssal']))).toStrictEqual(
      only('language-not-offered', 'abyssal'),
    );
    expect(found(speaking(['sylvan', 'abyssal']))).toStrictEqual([
      { code: 'language-not-offered', subject: 'sylvan', severity: 'error' },
      { code: 'language-not-offered', subject: 'abyssal', severity: 'error' },
    ]);
  });

  it('are one more when a feature of level 1 gives a language of choice, and that one may be rare', () => {
    expect(found(rogueCharacter())).toStrictEqual([]);
    expect(found(speaking(['elvish', 'dwarvish', 'orc'], rogueCharacter()))).toStrictEqual([]);
    expect(found(speaking(['elvish', 'dwarvish'], rogueCharacter()))).toStrictEqual(
      only('language-count-mismatch', 'languages'),
    );
    expect(found(speaking(['abyssal', 'sylvan', 'orc'], rogueCharacter()))).toStrictEqual([
      { code: 'language-not-offered', subject: 'abyssal', severity: 'error' },
      { code: 'language-not-offered', subject: 'sylvan', severity: 'error' },
    ]);
  });

  it('follow the number of the profile, not a fixed two', () => {
    const house: RuleProfile = {
      ...profile,
      languageTables: { standard: { ...profile.languageTables.standard, chosenCount: 3 } },
    };
    expect(found(speaking(['elvish', 'dwarvish']), house)).toStrictEqual(
      only('language-count-mismatch', 'languages'),
    );
    expect(found(speaking(['elvish', 'dwarvish', 'orc']), house)).toStrictEqual([]);
  });
});

const withExpertise = (expertiseSkillIds: string[]) =>
  withCharacter(rogueCharacter(), {
    proficiencies: { ...rogueCharacter().proficiencies, expertiseSkillIds },
  });

describe('the expertise', () => {
  it('is as many skills as the feature says, those the character is proficient in', () => {
    expect(found(withExpertise(['stealth', 'perception']))).toStrictEqual([]);
    expect(found(withExpertise(['sleight-of-hand', 'acrobatics']))).toStrictEqual([]);
  });

  it('is counted', () => {
    expect(found(withExpertise(['stealth']))).toStrictEqual(
      only('expertise-count-mismatch', 'rogue'),
    );
    expect(found(withExpertise([]))).toStrictEqual(only('expertise-count-mismatch', 'rogue'));
    expect(found(withExpertise(['stealth', 'perception', 'insight']))).toStrictEqual(
      only('expertise-count-mismatch', 'rogue'),
    );
  });

  it('is only in a skill the character is proficient in', () => {
    expect(found(withExpertise(['stealth', 'arcana']))).toStrictEqual(
      only('expertise-not-proficient', 'arcana'),
    );
  });

  it('is not repeated in the same skill', () => {
    expect(found(withExpertise(['stealth', 'stealth']))).toStrictEqual(
      only('expertise-duplicate', 'stealth'),
    );
  });

  it('is nothing for a class without it, but it is not given either', () => {
    const asked = withCharacter(fighterCharacter(), {
      proficiencies: { ...fighterCharacter().proficiencies, expertiseSkillIds: ['insight'] },
    });
    expect(found(asked)).toStrictEqual(only('expertise-count-mismatch', 'fighter'));
  });

  it('is limited to the skills a feature names when it names some', () => {
    const narrow: RuleProfile = {
      ...profile,
      classes: profile.classes.map((definition) =>
        definition.id === 'rogue'
          ? {
              ...definition,
              features: definition.features.map((feature) =>
                feature.id === 'rogue-expertise'
                  ? {
                      ...feature,
                      choices: feature.choices.map((choice) =>
                        choice.kind === 'skill'
                          ? {
                              ...choice,
                              pool: { ...choice.pool, skillIds: ['stealth', 'acrobatics'] },
                            }
                          : choice,
                      ),
                    }
                  : feature,
              ),
            }
          : definition,
      ),
    };
    expect(found(withExpertise(['stealth', 'acrobatics']), narrow)).toStrictEqual([]);
    expect(found(withExpertise(['stealth', 'perception']), narrow)).toStrictEqual(
      only('skill-not-offered', 'perception'),
    );
  });
});

describe('the skills the features add', () => {
  const asking = (source: 'any' | 'class-skills'): RuleProfile =>
    ({
      ...profile,
      classes: profile.classes.map((definition) =>
        definition.id === 'fighter'
          ? {
              ...definition,
              features: definition.features.map((feature) =>
                feature.id === 'fighter-second-wind'
                  ? {
                      ...feature,
                      choices: [
                        { kind: 'skill', id: 'extra', count: 1, pool: { source, skillIds: null } },
                      ],
                    }
                  : feature,
              ),
            }
          : definition,
      ),
    }) as never;
  const picking = (skillIds: string[], against: RuleProfile) =>
    found(
      withCharacter(
        fighterCharacter(),
        { proficiencies: { ...fighterCharacter().proficiencies, skillIds } },
        against,
      ),
      against,
    );

  it('are one more, from any skill when the pool is any', () => {
    const any = asking('any');
    expect(picking(['insight', 'survival', 'arcana'], any)).toStrictEqual([]);
    expect(picking(['insight', 'survival'], any)).toStrictEqual(
      only('skill-count-mismatch', 'fighter'),
    );
  });

  it('are one more, from the list of the class when the pool is the class', () => {
    const own = asking('class-skills');
    expect(picking(['insight', 'survival', 'history'], own)).toStrictEqual([]);
    expect(picking(['insight', 'survival', 'arcana'], own)).toStrictEqual(
      only('skill-not-offered', 'arcana'),
    );
  });

  it('are expertise in a skill that any of the choices names', () => {
    const narrowed = (skillIds: string[]): RuleProfile =>
      ({
        ...profile,
        classes: profile.classes.map((definition) =>
          definition.id === 'rogue'
            ? {
                ...definition,
                features: definition.features.map((feature) =>
                  feature.id === 'rogue-expertise'
                    ? {
                        ...feature,
                        choices: skillIds.map((id) => ({
                          kind: 'skill',
                          id,
                          count: 1,
                          pool: { source: 'proficient', skillIds: [id] },
                        })),
                      }
                    : feature,
                ),
              }
            : definition,
        ),
      }) as never;
    const two = narrowed(['stealth', 'perception']);
    expect(found(withExpertise(['stealth', 'perception']), two)).toStrictEqual([]);
    expect(found(withExpertise(['perception', 'stealth']), two)).toStrictEqual([]);
    expect(found(withExpertise(['stealth', 'insight']), two)).toStrictEqual(
      only('skill-not-offered', 'insight'),
    );
  });
});

describe('the tools', () => {
  const held = (itemId: string, quantity = 1) => ({ itemId, quantity, equipped: false });
  const monkEquipment = (tool: string) => [
    held('spear', 2),
    held('dagger', 5),
    held(tool),
    held('explorers-pack'),
    held('shortbow'),
    held('arrows', 20),
    held('dice'),
    held('healers-kit'),
    held('quiver'),
    held('clothes-travelers'),
  ];
  const monk = (toolIds: string[], tool: string | undefined = toolIds[0]) => {
    const draft = fighterCharacter();
    return withCharacter(draft, {
      classes: [classLevels('monk', 1)],
      baseAbilityScores: abilityScores(8, 15, 13, 10, 14, 12),
      backgroundAbilityIncreases: { dex: 2, con: 1 },
      proficiencies: {
        ...draft.proficiencies,
        skillIds: ['insight', 'acrobatics'],
        toolIds,
      },
      equipment: monkEquipment(tool ?? 'lute'),
      feats: [feat('archery', { source: { kind: 'class', classId: 'fighter', level: 1 } })].slice(
        0,
        0,
      ),
    });
  };

  it('is one that the class offers, held as the chosen tool of the package', () => {
    const issues = found(monk(['lute']));
    expect(issues.filter(({ code }) => code.startsWith('tool-'))).toStrictEqual([]);
    expect(issues.filter(({ code }) => code.startsWith('equipment-'))).toStrictEqual([]);
  });

  it('is counted', () => {
    expect(found(monk([], 'lute')).filter(({ code }) => code.startsWith('tool-'))).toStrictEqual(
      only('tool-count-mismatch', 'monk', 1),
    );
    expect(
      found(monk(['lute', 'flute'])).filter(({ code }) => code.startsWith('tool-')),
    ).toStrictEqual(only('tool-count-mismatch', 'monk', 1));
  });

  it('is one of the categories the class names, and no other', () => {
    expect(
      found(monk(['greatsword'])).filter(({ code }) => code.startsWith('tool-')),
    ).toStrictEqual(only('tool-not-offered', 'greatsword'));
    expect(found(monk(['rope'])).filter(({ code }) => code.startsWith('tool-'))).toStrictEqual(
      only('tool-not-offered', 'rope'),
    );
  });

  it('is redundant when the background gives the same tool', () => {
    const sharing: RuleProfile = {
      ...profile,
      classes: profile.classes.map((definition) =>
        definition.id === 'monk'
          ? {
              ...definition,
              toolProficiencies: {
                ...definition.toolProficiencies,
                choices: [{ count: 1, from: [{ categoryId: 'gaming-sets' }] }],
              },
            }
          : definition,
      ),
    };
    const issues = (toolId: string) =>
      found(monk([toolId], 'lute'), sharing).filter(({ code }) => code.startsWith('tool-'));
    expect(issues('dice')).toStrictEqual(only('tool-redundant', 'dice'));
    expect(issues('playing-cards')).toStrictEqual([]);
  });

  it('is not repeated', () => {
    expect(
      found(monk(['lute', 'lute'])).filter(({ code }) => code.startsWith('tool-')),
    ).toStrictEqual([
      { code: 'tool-count-mismatch', subject: 'monk', severity: 'error', expected: 1 },
      { code: 'tool-redundant', subject: 'lute', severity: 'warning' },
    ]);
  });

  it('may be named by the item itself instead of a category', () => {
    const named: RuleProfile = {
      ...profile,
      classes: profile.classes.map((definition) =>
        definition.id === 'monk'
          ? {
              ...definition,
              toolProficiencies: {
                ...definition.toolProficiencies,
                choices: [{ count: 1, from: [{ itemId: 'lute' }] }],
              },
            }
          : definition,
      ),
    };
    const tools = (draft: Character) =>
      found(draft, named).filter(({ code }) => code.startsWith('tool-'));
    expect(tools(monk(['lute']))).toStrictEqual([]);
    expect(tools(monk(['flute']))).toStrictEqual(only('tool-not-offered', 'flute'));
  });

  it('is, for a background that gives a tool of a category, one of that category held with the equipment', () => {
    const soldier = (backgroundToolId: string | null) =>
      withCharacter(fighterCharacter(), {
        proficiencies: { ...fighterCharacter().proficiencies, backgroundToolId },
      });
    expect(found(soldier('dice'))).toStrictEqual([]);
    expect(found(soldier(null))).toStrictEqual(only('background-tool-mismatch', 'gaming-sets'));
    expect(found(soldier('lute'))).toStrictEqual([
      ...only('tool-not-offered', 'lute'),
      ...only('equipment-missing', 'lute'),
    ]);
    expect(found(soldier('playing-cards'))).toStrictEqual(
      only('equipment-missing', 'playing-cards'),
    );
  });

  it('is counted by its own source: a bard and a soldier have three instruments and a gaming set', () => {
    const bard = withCharacter(fighterCharacter(), {
      classes: [classLevels('bard', 1)],
      proficiencies: {
        ...fighterCharacter().proficiencies,
        toolIds: ['lute', 'flute', 'drum'],
        backgroundToolId: 'dice',
      },
    });
    const tools = (character: Character) =>
      found(character).filter(({ code }) => code.startsWith('tool-'));
    expect(tools(bard)).toStrictEqual([]);
    expect(
      tools({
        ...bard,
        proficiencies: { ...bard.proficiencies, toolIds: ['lute', 'flute', 'drum', 'viol'] },
      }),
    ).toStrictEqual(only('tool-count-mismatch', 'bard', 3));
  });

  it('is held: a chosen tool the character does not carry is missing', () => {
    const draft = monk(['lute']);
    const without = {
      ...draft,
      equipment: draft.equipment.filter(({ itemId }) => itemId !== 'lute'),
    };
    expect(found(without).filter(({ code }) => code.startsWith('equipment-'))).toStrictEqual(
      only('equipment-missing', 'lute'),
    );
  });
});

describe('the choices of the class features', () => {
  const choosing = (classFeatureChoices: Character['classFeatureChoices']) =>
    withCharacter(clericCharacter(), { classFeatureChoices });

  it('are made: an option of a feature that asks for one', () => {
    expect(found(choosing({ 'cleric-divine-order': { order: ['thaumaturge'] } }))).toStrictEqual([
      { code: 'cantrip-count-mismatch', subject: 'cleric', severity: 'error', expected: 4 },
    ]);
    expect(found(choosing({}))).toStrictEqual(
      only('feature-choice-missing', 'cleric-divine-order.order'),
    );
    expect(found(choosing({ 'cleric-divine-order': { order: [] } }))).toStrictEqual(
      only('feature-choice-missing', 'cleric-divine-order.order'),
    );
  });

  it('are one pick when the feature asks for one', () => {
    expect(
      found(choosing({ 'cleric-divine-order': { order: ['protector', 'thaumaturge'] } })),
    ).toStrictEqual([
      {
        code: 'feature-choice-count-mismatch',
        subject: 'cleric-divine-order.order',
        severity: 'error',
      },
      { code: 'cantrip-count-mismatch', subject: 'cleric', severity: 'error', expected: 4 },
    ]);
    expect(
      found(choosing({ 'cleric-divine-order': { order: ['protector', 'protector'] } })),
    ).toStrictEqual([
      {
        code: 'feature-choice-count-mismatch',
        subject: 'cleric-divine-order.order',
        severity: 'error',
      },
      { code: 'feature-option-duplicate', subject: 'protector', severity: 'error' },
    ]);
  });

  it('are not recorded for a choice that is not of options or of a feat', () => {
    const rogue = withCharacter(rogueCharacter(), {
      classFeatureChoices: { 'rogue-expertise': { expertise: [] } },
    });
    expect(found(rogue)).toStrictEqual(
      only('feature-choice-unexpected', 'rogue-expertise.expertise'),
    );
  });

  it('are not made for features of a level the character has not reached', () => {
    expect(
      found(
        choosing({
          'cleric-divine-order': { order: ['protector'] },
          'cleric-blessed-strikes': { strikes: ['divine-strike'] },
        }),
      ),
    ).toStrictEqual(only('feature-choice-unexpected', 'cleric-blessed-strikes.strikes'));
  });

  it('have the level and the option that an option asks for', () => {
    const warlock = (invocations: string[]) =>
      withCharacter(fighterCharacter(), {
        classes: [classLevels('warlock', 1)],
        baseAbilityScores: abilityScores(8, 14, 13, 12, 10, 15),
        classFeatureChoices: { 'warlock-eldritch-invocations': { invocations } },
        feats: [],
        proficiencies: { ...fighterCharacter().proficiencies, skillIds: ['arcana', 'deception'] },
        equipment: [],
        spells: noSpells,
      });
    const issues = (invocations: string[]) =>
      found(packaged(warlock(invocations), 'b', 'b')).filter(({ code }) =>
        code.startsWith('feature-'),
      );
    expect(issues(['pact-of-the-blade'])).toStrictEqual([]);
    expect(issues(['agonizing-blast'])).toStrictEqual(
      only('feature-option-prerequisite', 'agonizing-blast'),
    );
    expect(issues(['eldritch-smite'])).toStrictEqual(
      only('feature-option-prerequisite', 'eldritch-smite'),
    );
  });
});

describe('the feats', () => {
  const taking = (feats: Character['feats']) => withCharacter(fighterCharacter(), { feats });
  const style = (featId: string, level = 1, classId = 'fighter') =>
    feat(featId, { source: { kind: 'class', classId, level } });

  it('are the fighting style the level 1 feature asks for', () => {
    expect(found(taking([style('defense')]))).toStrictEqual([]);
    expect(found(taking([style('two-weapon-fighting')]))).toStrictEqual([]);
  });

  it('are asked for: a fighter without style, or with two', () => {
    expect(found(taking([]))).toStrictEqual(only('feature-choice-count-mismatch', 'feats'));
    expect(found(taking([style('archery'), style('defense')]))).toStrictEqual(
      only('feature-choice-count-mismatch', 'feats'),
    );
  });

  it('are not repeated: another feat of the character in the same one is a repetition', () => {
    expect(found(taking([style('archery'), style('archery')]))).toStrictEqual([
      ...only('feature-choice-count-mismatch', 'feats'),
      ...only('feat-not-repeatable', 'archery'),
      ...only('feat-not-repeatable', 'archery'),
    ]);
  });

  it('may be the alternative of the feature, picked among its choices instead of a feat', () => {
    const druidic: RuleProfile = {
      ...profile,
      classes: profile.classes.map((definition) =>
        definition.id === 'fighter'
          ? {
              ...definition,
              features: definition.features.map((feature) =>
                feature.id === 'fighter-fighting-style'
                  ? {
                      ...feature,
                      choices: feature.choices.map((choice) => ({
                        ...choice,
                        alternatives: [{ id: 'other-style', name: 'D', description: 'D' }],
                      })),
                    }
                  : feature,
              ),
            }
          : definition,
      ),
    } as never;
    const alternative = withCharacter(
      fighterCharacter(),
      {
        feats: [],
        classFeatureChoices: { 'fighter-fighting-style': { style: ['other-style'] } },
      },
      druidic,
    );
    expect(found(alternative, druidic)).toStrictEqual([]);
  });

  it('are taken in the choice that accepts them when the class asks for two', () => {
    const twoChoices: RuleProfile = {
      ...profile,
      classes: profile.classes.map((definition) =>
        definition.id === 'fighter'
          ? {
              ...definition,
              features: definition.features.map((feature) =>
                feature.id === 'fighter-fighting-style'
                  ? {
                      ...feature,
                      choices: [
                        ...feature.choices,
                        { ...feature.choices[0], id: 'other', category: 'origin' },
                      ],
                    }
                  : feature,
              ),
            }
          : definition,
      ),
    } as never;
    const taking = (featId: string) =>
      found(withCharacter(fighterCharacter(), { feats: [style(featId)] }, twoChoices), twoChoices);
    expect(taking('archery')).toStrictEqual(only('feature-choice-count-mismatch', 'feats'));
    expect(taking('skilled')).toStrictEqual([
      ...only('feature-choice-count-mismatch', 'feats'),
      ...only('feat-choices-missing', 'skilled'),
    ]);
    expect(taking('ability-score-improvement')).toStrictEqual([
      ...only('feature-choice-count-mismatch', 'feats'),
      ...only('feat-not-offered', 'ability-score-improvement'),
      ...only('feat-increase-invalid', 'ability-score-improvement'),
    ]);
  });

  it('are of the category the feature names', () => {
    expect(found(taking([style('alert')]))).toStrictEqual(only('feat-not-offered', 'alert'));
    expect(found(taking([style('ability-score-improvement')]))).toStrictEqual([
      { code: 'feat-not-offered', subject: 'ability-score-improvement', severity: 'error' },
      { code: 'feat-increase-invalid', subject: 'ability-score-improvement', severity: 'error' },
    ]);
  });

  it('are not given by a class that has none at level 1', () => {
    const wizard = withCharacter(wizardCharacter(), { feats: [style('archery', 1, 'wizard')] });
    expect(found(wizard)).toStrictEqual([
      { code: 'feature-choice-count-mismatch', subject: 'feats', severity: 'error' },
      { code: 'feat-not-offered', subject: 'archery', severity: 'error' },
    ]);
  });

  it('come from level 1 of the class the character started with', () => {
    expect(found(taking([style('archery', 4)]))).toStrictEqual(
      only('feat-source-mismatch', 'archery'),
    );
    expect(found(taking([style('archery', 1, 'rogue')]))).toStrictEqual(
      only('feat-source-mismatch', 'archery'),
    );
  });

  it('carry no increases at level 1', () => {
    const raised = feat('archery', {
      source: { kind: 'class', classId: 'fighter', level: 1 },
      abilityIncreases: { str: 1 },
    });
    expect(found(taking([raised]))).toStrictEqual(only('feat-increase-invalid', 'archery'));
  });
});

describe('the equipment', () => {
  const held = (itemId: string, quantity = 1) => ({ itemId, quantity, equipped: false });
  const equipped = (equipment: Character['equipment'], draft = fighterCharacter()) =>
    withCharacter(draft, { equipment });
  const without = (itemId: string) =>
    fighterCharacter().equipment.filter((entry) => entry.itemId !== itemId);

  it('is what the two alternatives give, and the gold is not an item', () => {
    expect(found(fighterCharacter())).toStrictEqual([]);
    const second = equipped(
      [
        held('studded-leather-armor'),
        held('scimitar'),
        held('shortsword'),
        held('longbow'),
        held('arrows', 20),
        held('quiver', 2),
        held('dungeoneer-pack'),
        held('spear'),
        held('shortbow'),
        held('arrows', 20),
        held('dice'),
        held('healers-kit'),
        held('clothes-travelers'),
      ],
      packaged(fighterCharacter(), 'b', 'a'),
    );
    expect(found(second)).toStrictEqual([]);
  });

  it('has the alternatives that the class and the background offer', () => {
    expect(found(packaged(fighterCharacter(), 'z', 'a'))).toStrictEqual(
      only('equipment-package-unknown', 'z'),
    );
    expect(found(packaged(fighterCharacter(), 'a', 'c'))).toStrictEqual(
      only('equipment-package-unknown', 'c'),
    );
    expect(found(packaged(fighterCharacter(), 'x', 'y'))).toStrictEqual([
      { code: 'equipment-package-unknown', subject: 'x', severity: 'error' },
      { code: 'equipment-package-unknown', subject: 'y', severity: 'error' },
    ]);
  });

  it('lacks an item, or has too few of them', () => {
    expect(found(equipped(without('chain-mail')))).toStrictEqual(
      only('equipment-missing', 'chain-mail'),
    );
    const sevenJavelins = without('javelin');
    expect(found(equipped([...sevenJavelins, held('javelin', 7)]))).toStrictEqual(
      only('equipment-missing', 'javelin'),
    );
    expect(found(equipped([...sevenJavelins, held('javelin', 9)]))).toStrictEqual([]);
  });

  it('counts the items listed in several lines together', () => {
    expect(
      found(equipped([...without('javelin'), held('javelin', 5), held('javelin', 3)])),
    ).toStrictEqual([]);
  });

  it('lacks an item of a category the background asks for, which any item of it fills', () => {
    expect(found(equipped(without('dice')))).toStrictEqual([
      ...only('equipment-missing', 'gaming-sets'),
      ...only('equipment-missing', 'dice'),
    ]);
    const cards = withCharacter(fighterCharacter(), {
      equipment: [...without('dice'), held('playing-cards')],
      proficiencies: {
        ...fighterCharacter().proficiencies,
        backgroundToolId: 'playing-cards',
      },
    });
    expect(found(cards)).toStrictEqual([]);
  });

  it('adds up the stacks of both packages that name the same item', () => {
    const sage = withCharacter(wizardCharacter(), {
      equipment: [
        ...wizardCharacter().equipment.filter((entry) => entry.itemId !== 'quarterstaff'),
        held('quarterstaff'),
      ],
    });
    expect(found(sage)).toStrictEqual(only('equipment-missing', 'quarterstaff'));
  });

  const gold = (amount: number) => amount * 100;
  const over = (budget: number): ValidationIssue[] => [
    { code: 'equipment-over-budget', subject: 'equipment', severity: 'error', expected: budget },
  ];

  const bought = (itemId: string, quantity = 1) => ({ itemId, quantity });

  it('may hold more bought with the coins of the alternatives it took, at the prices of the list', () => {
    expect(found(buying(fighterCharacter(), [bought('rope')], { gp: 17 }))).toStrictEqual([]);
    expect(found(buying(fighterCharacter(), [bought('splint-armor')], {}))).toStrictEqual(
      over(gold(4 + 14)),
    );
  });

  it('keeps the coins that were not spent: they and the purchases add up to the budget', () => {
    const rope = [bought('rope')];
    expect(found(buying(fighterCharacter(), rope, { gp: 16 }))).toStrictEqual(
      only('coins-mismatch', 'coins', gold(17)),
    );
    expect(found(buying(fighterCharacter(), rope, { gp: 18 }))).toStrictEqual(
      only('coins-mismatch', 'coins', gold(17)),
    );
    expect(found(fighterCharacter({ coins: {} }))).toStrictEqual(
      only('coins-mismatch', 'coins', gold(18)),
    );
  });

  it('adds the coins of both alternatives, and prices a bundle once for each started', () => {
    const richer = (classPackageId: string, backgroundPackageId: string) =>
      buying(
        packaged(fighterCharacter(), classPackageId, backgroundPackageId),
        [bought('rope'), bought('arrows', 21), bought('splint-armor')],
        {},
      );
    expect(
      found(richer('c', 'b')).filter(({ code }) => code === 'equipment-over-budget'),
    ).toStrictEqual([]);
    expect(
      found(richer('a', 'b')).filter(({ code }) => code === 'equipment-over-budget'),
    ).toStrictEqual(over(gold(4 + 50)));
  });

  it('has no coins from an alternative that gives none', () => {
    const coinless: RuleProfile = {
      ...profile,
      classes: profile.classes.map((definition) =>
        definition.id === 'fighter'
          ? {
              ...definition,
              startingEquipment: definition.startingEquipment.map((entry) =>
                entry.id === 'a' ? { ...entry, money: null } : entry,
              ),
            }
          : definition,
      ),
    };
    const draft = buying(fighterCharacter(), [bought('splint-armor')], {});
    expect(found(draft, coinless)).toStrictEqual(over(gold(14)));
  });

  it('is not bought when the list has no price for it', () => {
    const unpriced: RuleProfile = {
      ...profile,
      items: profile.items.map((item) => (item.id === 'rope' ? { ...item, cost: null } : item)),
    };
    const draft = buying(fighterCharacter(), [bought('rope')], { gp: 18 });
    expect(found(draft, unpriced)).toStrictEqual(only('purchase-not-sold', 'rope'));
  });

  it('holds nothing that was neither in the package nor bought', () => {
    const draft = equipped([...fighterCharacter().equipment, held('rope')]);
    expect(found(draft)).toStrictEqual(only('equipment-not-in-package', 'rope'));
  });

  const equipmentCodes = (character: Character) =>
    found(character).filter(({ code }) => code.startsWith('equipment-'));

  describe('of a bard who was a soldier', () => {
    const bardEquipment = [
      held('leather-armor'),
      held('dagger', 2),
      held('lute'),
      held('entertainers-pack'),
      held('spear'),
      held('shortbow'),
      held('arrows', 20),
      held('dice'),
      held('healers-kit'),
      held('quiver'),
      held('clothes-travelers'),
    ];
    const bard = (equipment: Character['equipment']) =>
      withCharacter(fighterCharacter(), {
        classes: [classLevels('bard', 1)],
        weaponMasteryIds: {},
        coins: { gp: 33 },
        proficiencies: {
          ...fighterCharacter().proficiencies,
          toolIds: ['lute', 'flute', 'drum'],
          backgroundToolId: 'dice',
        },
        equipment,
      });

    it('holds one instrument of the three it knows, and the gaming set of the other source', () => {
      expect(equipmentCodes(bard(bardEquipment))).toStrictEqual([]);
    });

    it('lacks the gaming set and the instrument as two things, not as one', () => {
      expect(
        equipmentCodes(bard(bardEquipment.filter(({ itemId }) => itemId !== 'dice'))),
      ).toStrictEqual([
        ...only('equipment-missing', 'gaming-sets'),
        ...only('equipment-missing', 'dice'),
      ]);
      expect(
        equipmentCodes(bard(bardEquipment.filter(({ itemId }) => itemId !== 'lute'))),
      ).toStrictEqual(only('equipment-missing', 'musical-instruments'));
    });
  });

  it('does not ask to hold a tool named for a background that gives a fixed one', () => {
    const acolyte = withCharacter(wizardCharacter(), {
      backgroundId: 'acolyte',
      proficiencies: { ...wizardCharacter().proficiencies, backgroundToolId: 'thieves-tools' },
    });
    expect(found(acolyte).filter(({ subject }) => subject === 'thieves-tools')).toStrictEqual(
      only('background-tool-mismatch', 'thieves-tools'),
    );
  });

  it('prices the bundles of what is bought: a part of a bundle is a whole one', () => {
    const arrows = (quantity: number, coins: number) =>
      buying(fighterCharacter(), [bought('arrows', quantity)], { gp: coins });
    expect(found(arrows(20, 17))).toStrictEqual([]);
    expect(found(arrows(21, 16))).toStrictEqual([]);
    expect(found(arrows(41, 15))).toStrictEqual([]);
    expect(found(arrows(41, 16))).toStrictEqual(only('coins-mismatch', 'coins', gold(15)));
  });

  it('spends the budget to the last coin, and no more', () => {
    const ropes = (coins: Character['coins']) =>
      buying(fighterCharacter(), [bought('rope', 18)], coins);
    expect(found(ropes({}))).toStrictEqual([]);
    expect(found(ropes({ gp: 1 }))).toStrictEqual(only('coins-mismatch', 'coins', 0));
    expect(found(buying(fighterCharacter(), [bought('rope', 19)], {}))).toStrictEqual(
      over(gold(18)),
    );
  });

  it('may have bought other things when one alternative is gold alone', () => {
    const empty = (backgroundPackageId: string) => ({
      ...packaged(fighterCharacter(), 'c', backgroundPackageId),
      equipment: [],
    });
    const goldOnly = buying(empty('a'), [bought('rope'), bought('chain-mail')], { gp: 93 });
    expect(found(goldOnly).map(({ subject }) => subject)).toStrictEqual([
      'spear',
      'shortbow',
      'arrows',
      'gaming-sets',
      'healers-kit',
      'quiver',
      'clothes-travelers',
      'dice',
    ]);
    const both = buying(empty('b'), [bought('rope'), bought('chain-mail')], { gp: 129 });
    expect(found(both)).toStrictEqual([]);
  });
});

describe('the spells', () => {
  const book = [
    'magic-missile',
    'shield',
    'sleep',
    'detect-magic',
    'burning-hands',
    'charm-person',
  ];
  const lists = {
    cantripIds: ['fire-bolt', 'light', 'mage-hand'],
    preparedIds: ['magic-missile', 'shield', 'sleep', 'detect-magic'],
    spellbookIds: book,
  };
  const wizard = (changes: Partial<ClassSpells>) =>
    withCharacter(wizardCharacter(), { spells: spellsOf({ wizard: { ...lists, ...changes } }) });
  const mismatch = (
    code: ValidationIssue['code'],
    subject: string,
    expected: number,
  ): ValidationIssue[] => [{ code, subject, severity: 'error', expected }];

  it('are the cantrips, the prepared spells and the spellbook of the class', () => {
    expect(found(wizard({}))).toStrictEqual([]);
  });

  it('are counted by the table of the class: cantrips, prepared and the six of the spellbook', () => {
    expect(found(wizard({ cantripIds: ['light', 'mage-hand'] }))).toStrictEqual(
      mismatch('cantrip-count-mismatch', 'wizard', 3),
    );
    expect(found(wizard({ cantripIds: [...lists.cantripIds, 'true-strike'] }))).toStrictEqual(
      mismatch('cantrip-count-mismatch', 'wizard', 3),
    );
    expect(found(wizard({ preparedIds: lists.preparedIds.slice(1) }))).toStrictEqual(
      mismatch('prepared-count-mismatch', 'wizard', 4),
    );
    expect(found(wizard({ preparedIds: [...lists.preparedIds, 'burning-hands'] }))).toStrictEqual(
      mismatch('prepared-count-mismatch', 'wizard', 4),
    );
    expect(found(wizard({ spellbookIds: book.slice(1) }))).toStrictEqual([
      ...mismatch('spellbook-size-mismatch', 'wizard', 6),
      { code: 'prepared-spell-not-in-spellbook', subject: 'magic-missile', severity: 'error' },
    ]);
    expect(found(wizard({ spellbookIds: [...book, 'comprehend-languages'] }))).toStrictEqual(
      mismatch('spellbook-size-mismatch', 'wizard', 6),
    );
  });

  it('lack all of it when the character has no entry for the class', () => {
    const none = withCharacter(wizardCharacter(), { spells: noSpells });
    expect(found(none)).toStrictEqual([
      ...mismatch('cantrip-count-mismatch', 'wizard', 3),
      ...mismatch('prepared-count-mismatch', 'wizard', 4),
      ...mismatch('spellbook-size-mismatch', 'wizard', 6),
    ]);
  });

  it('are prepared from the spellbook', () => {
    expect(
      found(wizard({ preparedIds: ['magic-missile', 'shield', 'sleep', 'charm-person'] })),
    ).toStrictEqual([]);
    expect(
      found(wizard({ spellbookIds: [...book.slice(0, 5), 'comprehend-languages'] })),
    ).toStrictEqual(
      [{ code: 'prepared-spell-not-in-spellbook', subject: 'detect-magic', severity: 'error' }]
        .slice(0, 0)
        .concat([]),
    );
  });

  it('are from the list of the class, not another one', () => {
    expect(found(wizard({ spellbookIds: [...book.slice(0, 5), 'cure-wounds'] }))).toStrictEqual(
      only('spell-not-on-class-list', 'cure-wounds'),
    );
    expect(found(wizard({ cantripIds: ['light', 'mage-hand', 'sacred-flame'] }))).toStrictEqual(
      only('spell-not-on-class-list', 'sacred-flame'),
    );
  });

  it('are of the kind of the list: a cantrip is a cantrip and the rest are not', () => {
    expect(found(wizard({ cantripIds: ['light', 'mage-hand', 'shield'] }))).toStrictEqual(
      only('cantrip-not-a-cantrip', 'shield'),
    );
    expect(found(wizard({ spellbookIds: [...book.slice(0, 5), 'light'] }))).toStrictEqual(
      only('prepared-spell-is-cantrip', 'light'),
    );
  });

  it('are of a level the slots reach', () => {
    expect(found(wizard({ spellbookIds: [...book.slice(0, 5), 'fireball'] }))).toStrictEqual(
      only('spell-level-too-high', 'fireball'),
    );
  });

  it('are not listed twice', () => {
    expect(found(wizard({ preparedIds: [...lists.preparedIds, 'shield'] }))).toStrictEqual([
      { code: 'spell-duplicate', subject: 'shield', severity: 'error' },
      ...mismatch('prepared-count-mismatch', 'wizard', 4),
    ]);
  });

  it('are none for a class that does not cast, nor a spellbook for a class without one', () => {
    expect(
      found(
        withCharacter(fighterCharacter(), {
          spells: spellsOf({ fighter: { cantripIds: ['light'] } }),
        }),
      ),
    ).toStrictEqual(only('spells-not-allowed', 'fighter'));
    expect(
      found(
        withCharacter(fighterCharacter(), {
          spells: spellsOf({}, { 'blessed-warrior': ['light'] }),
        }),
      ),
    ).toStrictEqual(only('spells-not-allowed', 'blessed-warrior'));
    const cleric = withCharacter(clericCharacter(), {
      spells: spellsOf({
        cleric: {
          cantripIds: ['guidance', 'light', 'sacred-flame'],
          preparedIds: ['bless', 'cure-wounds', 'guiding-bolt', 'healing-word'],
          spellbookIds: ['bless'],
        },
      }),
    });
    expect(found(cleric)).toStrictEqual(only('spellbook-not-allowed', 'bless'));
  });

  it('count one more cantrip in the sheet and in the validation for the option that gives it', () => {
    const thaumaturge = (cantripIds: string[]) =>
      withCharacter(clericCharacter(), {
        classFeatureChoices: { 'cleric-divine-order': { order: ['thaumaturge'] } },
        spells: spellsOf({
          cleric: {
            cantripIds,
            preparedIds: ['bless', 'cure-wounds', 'guiding-bolt', 'healing-word'],
          },
        }),
      });
    const four = thaumaturge(['guidance', 'light', 'sacred-flame', 'mending']);
    expect(found(four)).toStrictEqual([]);
    expect(deriveStats(four, profile).spellcasting[0]?.cantripsKnown).toBe(4);
    expect(found(thaumaturge(['guidance', 'light', 'sacred-flame']))).toStrictEqual(
      mismatch('cantrip-count-mismatch', 'cleric', 4),
    );
  });

  it('can be cast with the slots of Pact Magic', () => {
    const warlock = withCharacter(packaged(fighterCharacter(), 'b', 'b'), {
      classes: [classLevels('warlock', 1)],
      weaponMasteryIds: {},
      coins: { gp: 150 },
      baseAbilityScores: abilityScores(8, 14, 13, 12, 10, 15),
      classFeatureChoices: {
        'warlock-eldritch-invocations': { invocations: ['pact-of-the-blade'] },
      },
      feats: [],
      proficiencies: { ...fighterCharacter().proficiencies, skillIds: ['arcana', 'deception'] },
      equipment: [],
      spells: spellsOf({
        warlock: {
          cantripIds: ['eldritch-blast', 'mage-hand'],
          preparedIds: ['hex', 'charm-person'],
        },
      }),
    });
    expect(found(warlock)).toStrictEqual([]);
  });
});

describe('the cantrips an option gives, by the level of the class that gives them', () => {
  it('count only from the class level the effect asks for', () => {
    const late: RuleProfile = {
      ...profile,
      effects: profile.effects.map((entry) =>
        entry.id === 'thaumaturge'
          ? {
              ...entry,
              effects: entry.effects.map((effect) =>
                effect.kind === 'extra-cantrips' ? { ...effect, minClassLevel: 2 } : effect,
              ),
            }
          : entry,
      ),
    };
    const thaumaturge = withCharacter(clericCharacter(), {
      classFeatureChoices: { 'cleric-divine-order': { order: ['thaumaturge'] } },
    });
    const cantrips = (against: RuleProfile) =>
      deriveStats(thaumaturge, against).spellcasting[0]?.cantripsKnown;
    expect(cantrips(profile)).toBe(4);
    expect(cantrips(late)).toBe(3);
  });
});

describe('the hit points and the experience', () => {
  it('are the maximum at the start, with no temporary ones', () => {
    expect(found(fighterCharacter({ hitPoints: { current: 11, temporary: 0 } }))).toStrictEqual(
      only('hit-points-not-full', 'character-1', 12),
    );
    expect(found(fighterCharacter({ hitPoints: { current: 13, temporary: 0 } }))).toStrictEqual(
      only('hit-points-not-full', 'character-1', 12),
    );
    expect(found(fighterCharacter({ hitPoints: { current: 12, temporary: 1 } }))).toStrictEqual(
      only('hit-points-not-full', 'character-1', 12),
    );
  });

  it('have no roll at level 1, which takes the maximum', () => {
    const character = fighterCharacter({
      classes: [classLevels('fighter', 1, { hitPointRolls: [6] })],
    });
    expect(found(character)).toStrictEqual(only('hit-point-rolls-at-level-one', 'fighter'));
  });

  it('are those of level 1: from the first level up to the XP of the second', () => {
    const at = (xp: number) => fighterCharacter({ xp });
    expect(found(at(0))).toStrictEqual([]);
    expect(found(at(299))).toStrictEqual([]);
    expect(found(at(300))).toStrictEqual(only('xp-out-of-level', '300'));
    expect(found(at(-1))).toStrictEqual(only('xp-out-of-level', '-1'));
  });
});

describe('a profile that breaks', () => {
  it('is not hidden: a profile without the skill Perception is a fault of the profile, not of the draft', () => {
    const broken: RuleProfile = {
      ...profile,
      skills: profile.skills.filter(({ id }) => id !== 'perception'),
    };
    expect(() => found(fighterCharacter(), broken)).toThrow(MechanicsError);
  });
});
