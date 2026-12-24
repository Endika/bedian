import { describe, expect, it } from 'vitest';
import type { LevelUpChoice, LevelUpResult } from '../../../../src/domain/character/Advancement';
import type {
  Character,
  ClassSpells,
  FeatChoices,
} from '../../../../src/domain/character/Character';
import { deriveStats } from '../../../../src/domain/character/deriveStats';
import { applyLevelUp, rollHitPoints } from '../../../../src/domain/character/levelUp';
import type { ValidationIssue } from '../../../../src/domain/character/ValidationIssue';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { sequenceRng } from '../../../fakes/sequenceRng';
import { abilityScores, classLevels, srdProfile } from '../../character/characterFixtures';
import { fighterCharacter, wizardCharacter } from '../../character/creationFixtures';
import { only as one } from '../../character/issues';
import { fighterAt, masteredAt, plainChoice, wizardAt } from '../../character/levelUpFixtures';
import { spellsOf } from '../../character/spells';

const profile = await srdProfile();

const apply = (
  character: Character,
  choice: LevelUpChoice,
  against: RuleProfile = profile,
): LevelUpResult => applyLevelUp(character, choice, against);

const issuesOf = (result: LevelUpResult): readonly ValidationIssue[] => {
  if (result.ok) {
    throw new Error('Expected issues, got a character');
  }
  return result.issues;
};

const characterOf = (result: LevelUpResult): Character => {
  if (!result.ok) {
    throw new Error(`Expected a character, got ${JSON.stringify(result.issues)}`);
  }
  return result.character;
};

describe('taking a level in the class the character has', () => {
  it('adds the level and the fixed hit points, and the hit points the level adds', () => {
    const result = characterOf(apply(fighterAt(1, 300), plainChoice('fighter')));
    expect(result.classes).toStrictEqual([
      { classId: 'fighter', subclassId: null, level: 2, hitPointRolls: [6] },
    ]);
    expect(result.hitPoints).toStrictEqual({ current: 20, temporary: 0 });
    expect(deriveStats(result, profile).maxHitPoints).toBe(20);
    expect(result.xp).toBe(300);
  });

  it.each([
    [0, 0],
    [1, 9],
  ])('leaves a character with %i hit points at %i: nobody gets up by it', (current, left) => {
    const hurt = { ...fighterAt(1, 300), hitPoints: { current, temporary: 0 } };
    expect(characterOf(apply(hurt, plainChoice('fighter'))).hitPoints.current).toBe(left);
  });
});

describe('rolling the hit points', () => {
  it('throws the hit die of the class with the generator it is given', () => {
    const rng = sequenceRng([7]);
    expect(rollHitPoints(10, rng)).toStrictEqual({ kind: 'roll', value: 7 });
    expect(rng.asked).toEqual([[1, 10]]);
  });

  it('takes any value of the die and refuses the others', () => {
    const roll = (value: number) =>
      apply(fighterAt(1, 300), plainChoice('fighter', { hitPoints: { kind: 'roll', value } }));
    expect(roll(1).ok).toBe(true);
    expect(roll(10).ok).toBe(true);
    for (const value of [0, 11, -3, 4.5, Number.NaN]) {
      expect(issuesOf(roll(value))).toStrictEqual(one('hit-points-roll-out-of-range', 'fighter'));
    }
  });
});

describe('when a level cannot be taken', () => {
  it('lacks the XP: the level is refused with the next total', () => {
    expect(issuesOf(apply(fighterAt(1, 299), plainChoice('fighter')))).toStrictEqual(
      one('not-enough-xp', 'character-1'),
    );
    expect(apply(fighterAt(1, 300), plainChoice('fighter')).ok).toBe(true);
  });

  it('asks for a class the profile lacks', () => {
    expect(issuesOf(apply(fighterAt(1, 300), plainChoice('artificer')))).toStrictEqual(
      one('unknown-class', 'artificer'),
    );
  });

  it('asks for a class whose prerequisites it does not meet', () => {
    expect(issuesOf(apply(fighterAt(1, 300), plainChoice('wizard')))).toStrictEqual(
      one('multiclass-prerequisite', 'wizard'),
    );
  });
});

describe('the subclass', () => {
  const atThree = fighterAt(2, 900);

  it('is required at the level the class gives it, from those it has', () => {
    expect(issuesOf(apply(atThree, plainChoice('fighter')))).toStrictEqual(
      one('subclass-required', 'fighter'),
    );
    expect(issuesOf(apply(atThree, plainChoice('fighter', { subclassId: 'ghost' })))).toStrictEqual(
      one('unknown-subclass', 'ghost'),
    );
    const result = characterOf(apply(atThree, plainChoice('fighter', { subclassId: 'champion' })));
    expect(result.classes[0]?.subclassId).toBe('champion');
  });

  it('is not given before that level, nor twice', () => {
    expect(
      issuesOf(apply(fighterAt(1, 300), plainChoice('fighter', { subclassId: 'champion' }))),
    ).toStrictEqual(one('subclass-not-offered', 'champion'));
    const named = fighterAt(2, 900, {
      classes: [classLevels('fighter', 2, { subclassId: 'champion' })],
    });
    expect(
      issuesOf(apply(named, plainChoice('fighter', { subclassId: 'champion' }))),
    ).toStrictEqual(one('subclass-not-offered', 'champion'));
    expect(apply(named, plainChoice('fighter')).ok).toBe(true);
  });
});

describe('the feats', () => {
  const champion = (level: number, xp: number, overrides: Partial<Character> = {}) =>
    fighterAt(level, xp, {
      classes: [classLevels('fighter', level, { subclassId: 'champion' })],
      ...overrides,
    });
  const feature = 'fighter-ability-score-improvement';
  const taking = (
    featId: string,
    abilityIncreases = {},
    choices: FeatChoices | null = null,
  ): LevelUpChoice =>
    plainChoice('fighter', {
      picks: { [feature]: { feat: [featId] } },
      featDetails: { [featId]: { choices, abilityIncreases } },
      weaponMasteries: masteredAt('fighter', 4),
    });

  it('add +2 to a score, with the source of the level it came at', () => {
    const result = characterOf(
      apply(champion(3, 2700), taking('ability-score-improvement', { str: 2 })),
    );
    expect(result.feats.at(-1)).toStrictEqual({
      featId: 'ability-score-improvement',
      source: { kind: 'class', classId: 'fighter', level: 4 },
      choices: null,
      abilityIncreases: { str: 2 },
    });
    expect(result.feats).toHaveLength(2);
    expect(deriveStats(result, profile).abilities[0]).toStrictEqual({
      id: 'str',
      score: 19,
      modifier: 4,
    });
  });
});

const initiate: FeatChoices = {
  kind: 'spells',
  listClassId: 'wizard',
  abilityId: 'int',
  cantripIds: ['light', 'mage-hand'],
  spellIds: ['shield'],
};

const skills = (...skillIds: string[]): FeatChoices => ({
  kind: 'proficiencies',
  skillIds,
  toolIds: [],
});

describe('a feat picked that the profile lacks', () => {
  it('is reported as an unknown feat', () => {
    const base = fighterAt(3, 2700, {
      classes: [classLevels('fighter', 3, { subclassId: 'champion' })],
    });
    expect(
      issuesOf(
        apply(
          base,
          plainChoice('fighter', {
            picks: { 'fighter-ability-score-improvement': { feat: ['ghost'] } },
            weaponMasteries: masteredAt('fighter', 4),
          }),
        ),
      ),
    ).toStrictEqual(one('unknown-feat', 'ghost'));
  });
});

describe('the feats, other than an Ability Score Improvement', () => {
  const champion = (level: number, xp: number, overrides: Partial<Character> = {}) =>
    fighterAt(level, xp, {
      classes: [classLevels('fighter', level, { subclassId: 'champion' })],
      ...overrides,
    });
  const feature = 'fighter-ability-score-improvement';
  const taking = (
    featId: string,
    abilityIncreases = {},
    choices: FeatChoices | null = null,
  ): LevelUpChoice =>
    plainChoice('fighter', {
      picks: { [feature]: { feat: [featId] } },
      featDetails: { [featId]: { choices, abilityIncreases } },
      weaponMasteries: masteredAt('fighter', 4),
    });

  it('take a feat of the character level for which the prerequisite is met, with its choices', () => {
    const result = characterOf(apply(champion(3, 2700), taking('magic-initiate', {}, initiate)));
    expect(result.feats.at(-1)).toStrictEqual({
      featId: 'magic-initiate',
      source: { kind: 'class', classId: 'fighter', level: 4 },
      choices: initiate,
      abilityIncreases: {},
    });
  });

  it('ask for what the feat has its taker pick, as the data says', () => {
    expect(issuesOf(apply(champion(3, 2700), taking('skilled')))).toStrictEqual(
      one('feat-choices-missing', 'skilled'),
    );
    expect(
      issuesOf(apply(champion(3, 2700), taking('grappler', { str: 1 }, skills('arcana')))),
    ).toStrictEqual(one('feat-choices-unexpected', 'grappler'));
    expect(
      issuesOf(apply(champion(3, 2700), taking('skilled', {}, skills('arcana')))),
    ).toStrictEqual(one('feat-choice-count-mismatch', 'proficiencies', 3));
    expect(
      issuesOf(
        apply(champion(3, 2700), taking('magic-initiate', {}, { ...initiate, abilityId: 'str' })),
      ),
    ).toStrictEqual(one('feat-choice-not-offered', 'str'));
  });

  it('raise exactly one of the scores the feat names, by one, when the data says so', () => {
    const result = characterOf(apply(champion(3, 2700), taking('grappler', { dex: 1 })));
    expect(result.feats.at(-1)?.abilityIncreases).toStrictEqual({ dex: 1 });
    for (const increases of [{}, { dex: 1, str: 1 }, { dex: 2 }]) {
      expect(issuesOf(apply(champion(3, 2700), taking('grappler', increases)))).toStrictEqual(
        one('feat-increase-invalid', 'grappler'),
      );
    }
    expect(issuesOf(apply(champion(3, 2700), taking('grappler', { con: 1 })))).toStrictEqual(
      one('feat-increase-not-offered', 'con'),
    );
  });

  it('are not taken twice unless they are repeatable', () => {
    expect(issuesOf(apply(champion(3, 2700), taking('alert')))).toStrictEqual(
      one('feat-not-repeatable', 'alert'),
    );
    const held = champion(3, 2700, {
      feats: [
        ...fighterCharacter().feats,
        {
          featId: 'skilled',
          source: { kind: 'class', classId: 'fighter', level: 2 },
          choices: skills('history', 'insight', 'stealth'),
          abilityIncreases: {},
        },
      ],
    });
    expect(apply(held, taking('skilled', {}, skills('arcana', 'nature', 'religion'))).ok).toBe(
      true,
    );
    expect(issuesOf(apply(champion(3, 2700), taking('archery')))).toStrictEqual(
      one('feat-not-repeatable', 'archery'),
    );
  });

  it('are refused for a feat the profile lacks, and for no pick or too many', () => {
    expect(issuesOf(apply(champion(3, 2700), taking('ghost')))).toStrictEqual(
      one('unknown-feat', 'ghost'),
    );
    expect(issuesOf(apply(champion(3, 2700), plainChoice('fighter')))).toStrictEqual(
      one('feature-choice-count-mismatch', `${feature}.feat`),
    );
    expect(
      issuesOf(
        apply(
          champion(3, 2700),
          plainChoice('fighter', { picks: { [feature]: { feat: ['alert', 'skilled'] } } }),
        ),
      ),
    ).toStrictEqual(one('feature-choice-count-mismatch', `${feature}.feat`));
  });

  it('are refused when the details are for a feat that was not picked, or picks are for a choice not asked', () => {
    const choice = taking('skilled', {}, skills('arcana', 'nature', 'religion'));
    expect(
      issuesOf(
        apply(champion(3, 2700), {
          ...choice,
          featDetails: { ...choice.featDetails, alert: { choices: null, abilityIncreases: {} } },
        }),
      ),
    ).toStrictEqual(one('feature-choice-unexpected', 'alert'));
    expect(
      issuesOf(
        apply(champion(3, 2700), {
          ...choice,
          picks: {
            ...choice.picks,
            'fighter-action-surge': { x: ['y'] },
            [feature]: { feat: ['skilled'], other: ['z'] },
          },
        }),
      ),
    ).toStrictEqual([
      { code: 'feature-choice-unexpected', subject: `${feature}.other`, severity: 'error' },
      { code: 'feature-choice-unexpected', subject: 'fighter-action-surge.x', severity: 'error' },
    ]);
  });
});

describe('the spells after the level', () => {
  const wizard = wizardAt(1, 300);
  const cantrips = ['fire-bolt', 'light', 'mage-hand'];
  const book = [
    'magic-missile',
    'shield',
    'sleep',
    'detect-magic',
    'burning-hands',
    'charm-person',
  ];
  const secondBook = [...book, 'comprehend-languages', 'feather-fall'];
  const secondPrepared = ['magic-missile', 'shield', 'sleep', 'detect-magic', 'burning-hands'];
  const scholar = { 'wizard-scholar': { expertise: ['history'] } };
  const secondLists = {
    cantripIds: cantrips,
    preparedIds: secondPrepared,
    spellbookIds: secondBook,
  };
  const casting = (changes: Partial<ClassSpells>): LevelUpChoice =>
    plainChoice('wizard', {
      picks: scholar,
      spells: spellsOf({ wizard: { ...secondLists, ...changes } }),
    });

  it('are the lists the character has after the level, which replace the ones it had', () => {
    const result = characterOf(apply(wizard, casting({})));
    expect(result.spells).toStrictEqual(spellsOf({ wizard: secondLists }));
    expect(result.classes[0]?.level).toBe(2);
    expect(result.hitPoints.current).toBe(8 + 4 + 2);
  });

  it('are none for a class that does not cast, and a spell the profile lacks is not hidden', () => {
    expect(
      issuesOf(
        apply(
          fighterAt(1, 300),
          plainChoice('fighter', { spells: spellsOf({ fighter: { cantripIds: ['light'] } }) }),
        ),
      ),
    ).toStrictEqual(one('spells-not-allowed', 'fighter'));
    expect(issuesOf(apply(wizard, casting({ cantripIds: ['ghost-spell'] })))).toStrictEqual(
      one('unknown-spell', 'ghost-spell'),
    );
  });
});

describe('the spells of a multiclass character', () => {
  const clericLists = {
    cantripIds: ['guidance', 'light', 'sacred-flame', 'mending'],
    preparedIds: ['bless', 'cure-wounds', 'guiding-bolt', 'healing-word'],
  };
  const wizardBook = [
    'magic-missile',
    'shield',
    'sleep',
    'detect-magic',
    'burning-hands',
    'charm-person',
    'comprehend-languages',
    'feather-fall',
  ];
  const wizardLists = {
    cantripIds: ['fire-bolt', 'light', 'mage-hand'],
    preparedIds: ['magic-missile', 'shield', 'sleep', 'detect-magic', 'burning-hands'],
    spellbookIds: wizardBook,
  };
  const order = { 'cleric-divine-order': { order: ['thaumaturge'] } };
  const base = {
    xp: 900,
    baseAbilityScores: abilityScores(8, 12, 13, 15, 14, 10),
    backgroundAbilityIncreases: {},
  };

  it('prepares each class as if it were the only one: a new cleric reaches no 2nd level spell', () => {
    const wizardTwo = wizardCharacter({
      ...base,
      classes: [classLevels('wizard', 2)],
      spells: spellsOf({ wizard: wizardLists }),
    });
    const joining = (preparedIds: string[]) =>
      plainChoice('cleric', {
        picks: order,
        spells: spellsOf({
          wizard: wizardLists,
          cleric: { ...clericLists, preparedIds },
        }),
      });
    expect(
      characterOf(
        apply(wizardTwo, joining(['bless', 'cure-wounds', 'guiding-bolt', 'healing-word'])),
      ).classes,
    ).toHaveLength(2);
    expect(
      issuesOf(apply(wizardTwo, joining(['bless', 'cure-wounds', 'guiding-bolt', 'aid']))),
    ).toStrictEqual(one('spell-level-too-high', 'aid'));
  });
});

describe('the spells a feat had picked, at the level', () => {
  const initiate = (spellIds: string[]): FeatChoices => ({
    kind: 'spells',
    listClassId: 'wizard',
    abilityId: 'int',
    cantripIds: ['fire-bolt', 'mage-hand'],
    spellIds,
  });
  const sage = fighterAt(1, 300, {
    backgroundId: 'sage',
    originFeats: { background: initiate(['shield']), species: null },
  });

  it('are swapped for one of the origin feat, the others staying as they were', () => {
    const swapped = characterOf(
      apply(
        sage,
        plainChoice('fighter', { originFeats: { background: initiate(['sleep']), species: null } }),
      ),
    );
    expect(swapped.originFeats).toStrictEqual({ background: initiate(['sleep']), species: null });
    expect(characterOf(apply(sage, plainChoice('fighter'))).originFeats).toStrictEqual(
      sage.originFeats,
    );
  });

  it('are refused past the one the feat lets be replaced', () => {
    const both = initiate(['sleep']);
    expect(
      issuesOf(
        apply(
          sage,
          plainChoice('fighter', {
            originFeats: {
              background: {
                ...both,
                cantripIds: ['light', 'prestidigitation'],
              } as FeatChoices,
              species: null,
            },
          }),
        ),
      ),
    ).toStrictEqual([
      ...one('replacement-limit-exceeded', 'mage-hand', 1),
      ...one('replacement-limit-exceeded', 'shield', 1),
    ]);
  });

  it('are given by feat in the order the character took them, one for each', () => {
    const taken = fighterAt(1, 300, {
      feats: [
        {
          featId: 'magic-initiate',
          source: { kind: 'class', classId: 'fighter', level: 1 },
          choices: initiate(['shield']),
          abilityIncreases: {},
        },
      ],
    });
    expect(
      characterOf(apply(taken, plainChoice('fighter', { featChoices: [initiate(['sleep'])] })))
        .feats[0]?.choices,
    ).toStrictEqual(initiate(['sleep']));
    expect(issuesOf(apply(taken, plainChoice('fighter', { featChoices: [] })))).toStrictEqual(
      one('feature-choice-count-mismatch', 'feat-choices', 1),
    );
  });
});

describe('replacing a fighting style', () => {
  const style = (featId: string) => ({
    featId,
    source: { kind: 'class', classId: 'fighter', level: 1 } as const,
    choices: null,
    abilityIncreases: {},
  });
  const fighter = (featIds: string[]) =>
    fighterAt(3, 2700, {
      classes: [classLevels('fighter', 3, { subclassId: 'champion' })],
      feats: featIds.map(style),
    });
  const improvement = {
    picks: { 'fighter-ability-score-improvement': { feat: ['ability-score-improvement'] } },
    featDetails: { 'ability-score-improvement': { choices: null, abilityIncreases: { str: 2 } } },
    weaponMasteries: masteredAt('fighter', 4),
  };
  const swapping = (swaps: { from: string; to: string }[]) =>
    plainChoice('fighter', { ...improvement, fightingStyleSwaps: swaps });

  it('takes one style for another at a fighter level', () => {
    const result = characterOf(
      apply(fighter(['defense']), swapping([{ from: 'defense', to: 'archery' }])),
    );
    expect(result.feats.map(({ featId }) => featId)).toStrictEqual([
      'archery',
      'ability-score-improvement',
    ]);
  });

  it('replaces the style asked and no other', () => {
    const result = characterOf(
      apply(
        fighter(['defense', 'archery']),
        swapping([{ from: 'archery', to: 'great-weapon-fighting' }]),
      ),
    );
    expect(result.feats.map(({ featId }) => featId)).toStrictEqual([
      'defense',
      'great-weapon-fighting',
      'ability-score-improvement',
    ]);
  });

  it('is not of a feat that is not a fighting style', () => {
    const base = fighter(['defense', 'ability-score-improvement']);
    expect(
      issuesOf(apply(base, swapping([{ from: 'ability-score-improvement', to: 'archery' }]))),
    ).toStrictEqual(one('fighting-style-swap-invalid', 'ability-score-improvement'));
  });

  it('is to a feat whose prerequisite is met at the level reached', () => {
    const leveled = (minLevel: number): RuleProfile => ({
      ...profile,
      feats: profile.feats.map((entry) =>
        entry.id === 'archery'
          ? {
              ...entry,
              prerequisite: { minLevel, abilityScore: null, featureId: 'fighting-style' },
            }
          : entry,
      ),
    });
    const base = fighter(['defense']);
    const swap = swapping([{ from: 'defense', to: 'archery' }]);
    expect(apply(base, swap, leveled(4)).ok).toBe(true);
    expect(issuesOf(apply(base, swap, leveled(5)))).toStrictEqual(
      one('feat-prerequisite', 'archery'),
    );
  });

  it('is to another style the character lacks, from a style it has', () => {
    const base = fighter(['defense', 'archery']);
    expect(issuesOf(apply(base, swapping([{ from: 'defense', to: 'alert' }])))).toStrictEqual(
      one('feat-not-offered', 'alert'),
    );
    expect(issuesOf(apply(base, swapping([{ from: 'defense', to: 'archery' }])))).toStrictEqual(
      one('feat-not-repeatable', 'archery'),
    );
    expect(
      issuesOf(apply(base, swapping([{ from: 'alert', to: 'great-weapon-fighting' }]))),
    ).toStrictEqual(one('fighting-style-swap-invalid', 'alert'));
  });
});

describe('a character or a profile that breaks', () => {
  it('is refused for a pick the profile cannot work out, with the code of what it lacks', () => {
    const bad = plainChoice('fighter', { subclassId: null });
    const withOption = fighterAt(2, 900);
    expect(apply(withOption, { ...bad, subclassId: 'champion' }).ok).toBe(true);
    const lacking: RuleProfile = {
      ...profile,
      feats: profile.feats.filter(({ id }) => id !== 'archery'),
    };
    expect(() => applyLevelUp(fighterAt(1, 300), plainChoice('fighter'), lacking)).toThrow(
      'unknown-feat: "archery"',
    );
  });
});

describe('an epic boon', () => {
  const veteran = (str: number) =>
    fighterAt(18, 305000, {
      classes: [classLevels('fighter', 18, { subclassId: 'champion' })],
      baseAbilityScores: abilityScores(str, 14, 13, 8, 10, 12),
      backgroundAbilityIncreases: {},
      feats: [],
    });
  const boon = (increases: Record<string, number>): LevelUpChoice =>
    plainChoice('fighter', {
      picks: { 'fighter-epic-boon': { boon: ['boon-of-fate'] } },
      featDetails: { 'boon-of-fate': { choices: null, abilityIncreases: increases } },
    });

  it('raises one score by one, as its data says', () => {
    const result = characterOf(apply(veteran(15), boon({ str: 1 })));
    expect(deriveStats(result, profile).abilities[0]?.score).toBe(16);
    expect(issuesOf(apply(veteran(15), boon({})))).toStrictEqual(
      one('feat-increase-invalid', 'boon-of-fate'),
    );
    expect(issuesOf(apply(veteran(15), boon({ str: 2 })))).toStrictEqual(
      one('feat-increase-invalid', 'boon-of-fate'),
    );
  });

  it('may take a score to 30, but not past it', () => {
    expect(
      characterOf(apply(veteran(29), boon({ str: 1 }))).feats.at(-1)?.abilityIncreases,
    ).toStrictEqual({
      str: 1,
    });
    expect(issuesOf(apply(veteran(30), boon({ str: 1 })))).toStrictEqual(
      one('feat-increase-wasted', 'str'),
    );
  });
});
