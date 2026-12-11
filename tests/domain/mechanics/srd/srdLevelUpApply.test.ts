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
import { MechanicsError } from '../../../../src/domain/mechanics/MechanicsError';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { seededRng } from '../../../../src/domain/shared/seededRng';
import { sequenceRng } from '../../../fakes/sequenceRng';
import { abilityScores, classLevels, srdProfile } from '../../character/characterFixtures';
import { fighterCharacter, wizardCharacter } from '../../character/creationFixtures';
import { only as one } from '../../character/issues';
import { fighterAt, masteredAt, plainChoice, wizardAt } from '../../character/levelUpFixtures';
import { noSpells, spellsOf } from '../../character/spells';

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

  it('adds what was rolled instead, with the Constitution modifier', () => {
    const result = characterOf(
      apply(fighterAt(1, 300), plainChoice('fighter', { hitPoints: { kind: 'roll', value: 10 } })),
    );
    expect(result.classes[0]?.hitPointRolls).toEqual([10]);
    expect(result.hitPoints.current).toBe(24);
    expect(deriveStats(result, profile).maxHitPoints).toBe(24);
  });

  it('adds one hit point at least, whatever the roll and the modifier', () => {
    const weak = fighterAt(1, 300, { baseAbilityScores: abilityScores(15, 14, 3, 8, 10, 12) });
    const before = deriveStats(weak, profile).maxHitPoints;
    const result = characterOf(
      apply(weak, plainChoice('fighter', { hitPoints: { kind: 'roll', value: 1 } })),
    );
    expect(deriveStats(result, profile).maxHitPoints).toBe(before + 1);
  });

  it('keeps the temporary hit points and adds to the current ones, not to the maximum', () => {
    const hurt = fighterAt(1, 300, { hitPoints: { current: 5, temporary: 3 } });
    expect(characterOf(apply(hurt, plainChoice('fighter'))).hitPoints).toStrictEqual({
      current: 13,
      temporary: 3,
    });
  });

  it('keeps the rolls of the levels before, taking the fixed hit points where there is none', () => {
    const second = characterOf(
      apply(fighterAt(1, 300), plainChoice('fighter', { hitPoints: { kind: 'roll', value: 9 } })),
    );
    const third = characterOf(
      apply(
        { ...second, xp: 900 },
        plainChoice('fighter', { hitPoints: { kind: 'roll', value: 3 }, subclassId: 'champion' }),
      ),
    );
    expect(third.classes[0]?.hitPointRolls).toEqual([9, 3]);
    const unrolled = characterOf(
      apply(
        fighterAt(2, 900),
        plainChoice('fighter', { hitPoints: { kind: 'roll', value: 8 }, subclassId: 'champion' }),
      ),
    );
    expect(unrolled.classes[0]).toStrictEqual({
      classId: 'fighter',
      subclassId: 'champion',
      level: 3,
      hitPointRolls: [6, 8],
    });
  });

  it('does not change the character it is given, and gives a new one', () => {
    const character = fighterAt(1, 300);
    const before = structuredClone(character);
    const result = characterOf(apply(character, plainChoice('fighter')));
    expect(character).toStrictEqual(before);
    expect(result).not.toBe(character);
    expect(result.classes).not.toBe(character.classes);
  });

  it('repeats exactly for the same choice, and with dice from a seed', () => {
    const choice = (seed: number) =>
      plainChoice('fighter', { hitPoints: rollHitPoints(10, seededRng(seed)) });
    expect(apply(fighterAt(1, 300), choice(11))).toStrictEqual(
      apply(fighterAt(1, 300), choice(11)),
    );
    expect(choice(11).hitPoints).toStrictEqual(choice(11).hitPoints);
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

  it('is at the maximum level', () => {
    expect(issuesOf(apply(fighterAt(20, 999_999), plainChoice('fighter')))).toStrictEqual(
      one('max-level', 'character-1'),
    );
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

  it('keeps the subclass the character has', () => {
    const named = fighterAt(2, 900, {
      classes: [classLevels('fighter', 2, { subclassId: 'champion' })],
    });
    expect(characterOf(apply(named, plainChoice('fighter'))).classes[0]?.subclassId).toBe(
      'champion',
    );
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

  it('add +1 to two scores', () => {
    const result = characterOf(
      apply(champion(3, 2700), taking('ability-score-improvement', { dex: 1, con: 1 })),
    );
    expect(deriveStats(result, profile).abilities.map(({ score }) => score)).toEqual([
      17, 15, 15, 8, 10, 12,
    ]);
    expect(result.hitPoints.current).toBe(20);
  });

  it('give the hit points back for the levels before when the Constitution modifier rises', () => {
    const result = characterOf(
      apply(champion(3, 2700), taking('ability-score-improvement', { con: 2 })),
    );
    expect(deriveStats(result, profile).maxHitPoints).toBe(40);
    expect(result.hitPoints.current).toBe(24);
  });

  it('refuse increases of another shape', () => {
    for (const increases of [
      {},
      { str: 1 },
      { str: 3 },
      { str: 1, dex: 1, con: 1 },
      { str: 2, dex: 2 },
      { str: 0, dex: 2 },
    ]) {
      expect(
        issuesOf(apply(champion(3, 2700), taking('ability-score-improvement', increases))),
      ).toStrictEqual(one('feat-increase-invalid', 'ability-score-improvement'));
    }
  });

  it('refuse an increase that would pass 20, which is wasted', () => {
    const at = (str: number) =>
      champion(3, 2700, { baseAbilityScores: abilityScores(str, 14, 13, 8, 10, 12) });
    expect(issuesOf(apply(at(17), taking('ability-score-improvement', { str: 2 })))).toStrictEqual(
      one('feat-increase-wasted', 'str'),
    );
    expect(apply(at(17), taking('ability-score-improvement', { str: 1, dex: 1 })).ok).toBe(true);
    expect(apply(at(16), taking('ability-score-improvement', { str: 2 })).ok).toBe(true);
    expect(
      issuesOf(apply(at(18), taking('ability-score-improvement', { str: 1, dex: 1 }))),
    ).toStrictEqual(one('feat-increase-wasted', 'str'));
    expect(apply(at(18), taking('ability-score-improvement', { dex: 1, con: 1 })).ok).toBe(true);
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

  it('let the character keep a proficiency it has, as a warning', () => {
    const result = apply(
      champion(3, 2700),
      taking('skilled', {}, skills('athletics', 'nature', 'religion')),
    );
    expect(result.ok).toBe(true);
    expect(result.ok ? result.warnings : []).toStrictEqual(one('skill-redundant', 'athletics'));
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

  it('give no increase when the data has none for the feat', () => {
    expect(issuesOf(apply(champion(3, 2700), taking('skilled', { str: 1 })))).toStrictEqual(
      one('feat-increase-invalid', 'skilled'),
    );
    expect(
      apply(champion(3, 2700), taking('skilled', {}, skills('arcana', 'nature', 'religion'))).ok,
    ).toBe(true);
  });

  it('are not raised past 20 by a feat that raises by one', () => {
    const full = champion(3, 2700, { baseAbilityScores: abilityScores(18, 14, 13, 8, 10, 12) });
    expect(issuesOf(apply(full, taking('grappler', { str: 1 })))).toStrictEqual(
      one('feat-increase-wasted', 'str'),
    );
  });

  it('are refused for a prerequisite the character does not meet', () => {
    const weak = champion(3, 2700, { baseAbilityScores: abilityScores(8, 8, 13, 8, 10, 12) });
    expect(issuesOf(apply(weak, taking('grappler', { dex: 1 })))).toStrictEqual(
      one('feat-prerequisite', 'grappler'),
    );
    expect(issuesOf(apply(champion(3, 2700), taking('boon-of-fate', { str: 1 })))).toStrictEqual(
      one('feat-prerequisite', 'boon-of-fate'),
    );
  });

  it('count the level the character reaches, whatever the class', () => {
    const multiclass = fighterCharacter({
      classes: [classLevels('fighter', 3, { subclassId: 'champion' }), classLevels('rogue', 1)],
      xp: 6500,
      feats: [],
    });
    const choice = plainChoice('fighter', {
      picks: { [feature]: { feat: ['grappler'] } },
      featDetails: { grappler: { choices: null, abilityIncreases: { str: 1 } } },
      weaponMasteries: masteredAt('fighter', 4),
    });
    const result = characterOf(apply(multiclass, choice));
    expect(result.classes.map(({ level }) => level)).toEqual([4, 1]);
    expect(result.feats.at(-1)?.source).toStrictEqual({
      kind: 'class',
      classId: 'fighter',
      level: 4,
    });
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

  it('take a fighting style as a feat when the character has the feature', () => {
    expect(apply(champion(3, 2700), taking('defense')).ok).toBe(true);
    const wizard = fighterCharacter({
      classes: [classLevels('wizard', 3, { subclassId: 'evoker' })],
      xp: 2700,
      feats: [],
    });
    const choice = plainChoice('wizard', {
      picks: { 'wizard-ability-score-improvement': { feat: ['defense'] } },
    });
    expect(issuesOf(apply(wizard, choice))).toStrictEqual([
      { code: 'feat-prerequisite', subject: 'defense', severity: 'error' },
    ]);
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
  const expected = (
    code: ValidationIssue['code'],
    subject: string,
    count: number,
  ): ValidationIssue[] => [{ code, subject, severity: 'error', expected: count }];

  it('are the lists the character has after the level, which replace the ones it had', () => {
    const result = characterOf(apply(wizard, casting({})));
    expect(result.spells).toStrictEqual(spellsOf({ wizard: secondLists }));
    expect(result.classes[0]?.level).toBe(2);
    expect(result.hitPoints.current).toBe(8 + 4 + 2);
  });

  it('are the two more of the spellbook and the one more prepared, and may swap prepared ones', () => {
    const swapped = {
      preparedIds: ['shield', 'sleep', 'detect-magic', 'charm-person', 'feather-fall'],
    };
    expect(characterOf(apply(wizard, casting(swapped))).spells.byClass.wizard?.preparedIds).toEqual(
      swapped.preparedIds,
    );
  });

  it('are counted, as at the start: cantrips, prepared and the spellbook of the level', () => {
    expect(
      issuesOf(apply(wizard, casting({ cantripIds: [...cantrips, 'acid-splash'] }))),
    ).toStrictEqual(expected('cantrip-count-mismatch', 'wizard', 3));
    expect(
      issuesOf(apply(wizard, casting({ preparedIds: secondPrepared.slice(1) }))),
    ).toStrictEqual(expected('prepared-count-mismatch', 'wizard', 5));
    expect(issuesOf(apply(wizard, casting({ spellbookIds: book })))).toStrictEqual(
      expected('spellbook-size-mismatch', 'wizard', 8),
    );
    expect(
      issuesOf(apply(wizard, plainChoice('wizard', { picks: scholar, spells: wizard.spells }))),
    ).toStrictEqual([
      ...expected('prepared-count-mismatch', 'wizard', 5),
      ...expected('spellbook-size-mismatch', 'wizard', 8),
    ]);
  });

  it('are from the list of the class, of a level its slots reach', () => {
    expect(
      issuesOf(
        apply(wizard, casting({ spellbookIds: [...book, 'comprehend-languages', 'cure-wounds'] })),
      ),
    ).toStrictEqual(one('spell-not-on-class-list', 'cure-wounds'));
    expect(
      issuesOf(
        apply(
          wizard,
          casting({ spellbookIds: [...book, 'comprehend-languages', 'scorching-ray'] }),
        ),
      ),
    ).toStrictEqual(one('spell-level-too-high', 'scorching-ray'));
  });

  it('count the slots of the level reached, not those of the level it had', () => {
    const second = characterOf(apply(wizard, casting({})));
    const reach = spellsOf({
      wizard: {
        cantripIds: cantrips,
        preparedIds: [...secondPrepared, 'scorching-ray'],
        spellbookIds: [...secondBook, 'thunderwave', 'scorching-ray'],
      },
    });
    const third = apply(
      { ...second, xp: 900 },
      plainChoice('wizard', { subclassId: 'evoker', spells: reach }),
    );
    expect(characterOf(third).spells).toStrictEqual(reach);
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

  it('are listed class by class when the character joins another casting class', () => {
    const multiclass = wizardCharacter({
      classes: [classLevels('wizard', 1)],
      xp: 300,
      baseAbilityScores: abilityScores(8, 12, 13, 15, 14, 10),
      backgroundAbilityIncreases: {},
    });
    const clericLists = {
      cantripIds: ['guidance', 'light', 'sacred-flame', 'mending'],
      preparedIds: ['bless', 'cure-wounds', 'guiding-bolt', 'healing-word'],
    };
    const joining = (spells: ReturnType<typeof spellsOf>) =>
      plainChoice('cleric', {
        picks: { 'cleric-divine-order': { order: ['thaumaturge'] } },
        spells,
      });
    const both = spellsOf({ wizard: multiclass.spells.byClass.wizard ?? {}, cleric: clericLists });
    expect(characterOf(apply(multiclass, joining(both))).spells).toStrictEqual(both);
    expect(
      issuesOf(
        apply(multiclass, joining(spellsOf({ wizard: multiclass.spells.byClass.wizard ?? {} }))),
      ),
    ).toStrictEqual([
      ...expected('cantrip-count-mismatch', 'cleric', 4),
      ...expected('prepared-count-mismatch', 'cleric', 4),
    ]);
    const borrowed = spellsOf({
      wizard: multiclass.spells.byClass.wizard ?? {},
      cleric: { ...clericLists, preparedIds: ['bless', 'cure-wounds', 'guiding-bolt', 'shield'] },
    });
    expect(issuesOf(apply(multiclass, joining(borrowed)))).toStrictEqual(
      one('spell-not-on-class-list', 'shield'),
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

  it('adds to the spellbook of a wizard of one level no spell of the level the cleric reaches', () => {
    const mixed = wizardCharacter({
      ...base,
      xp: 2700,
      classes: [classLevels('cleric', 2), classLevels('wizard', 1)],
      classFeatureChoices: order,
      spells: spellsOf({
        cleric: {
          ...clericLists,
          preparedIds: [...clericLists.preparedIds, 'protection-from-evil-and-good'],
        },
        wizard: {
          cantripIds: wizardLists.cantripIds,
          preparedIds: wizardLists.preparedIds.slice(0, 4),
          spellbookIds: wizardBook.slice(0, 6),
        },
      }),
    });
    const leveling = (extra: string) =>
      plainChoice('wizard', {
        picks: { 'wizard-scholar': { expertise: ['history'] } },
        spells: spellsOf({
          cleric: mixed.spells.byClass.cleric ?? {},
          wizard: {
            ...wizardLists,
            spellbookIds: [...wizardBook.slice(0, 6), 'comprehend-languages', extra],
          },
        }),
      });
    expect(issuesOf(apply(mixed, leveling('web')))).toStrictEqual(
      one('spell-level-too-high', 'web'),
    );
  });

  it('keeps every spell of the spellbook: it only grows', () => {
    const wizard = wizardAt(1, 300);
    const replaced = [
      ...(wizard.spells.byClass.wizard?.spellbookIds.slice(1) ?? []),
      'comprehend-languages',
      'feather-fall',
      'charm-person',
    ];
    expect(replaced).toHaveLength(8);
    const choice = plainChoice('wizard', {
      picks: { 'wizard-scholar': { expertise: ['history'] } },
      spells: spellsOf({
        wizard: { ...wizardLists, spellbookIds: replaced },
      }),
    });
    expect(issuesOf(apply(wizard, choice)).map(({ code }) => code)).toContain('spellbook-not-kept');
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

  it('is not two at once, nor at the level of another class', () => {
    expect(
      issuesOf(
        apply(
          fighter(['defense', 'great-weapon-fighting']),
          swapping([
            { from: 'defense', to: 'archery' },
            { from: 'great-weapon-fighting', to: 'two-weapon-fighting' },
          ]),
        ),
      ),
    ).toStrictEqual(one('replacement-limit-exceeded', 'great-weapon-fighting', 1));
    const wizardLevel = wizardAt(1, 300, {
      feats: [style('defense')],
    });
    const swapped = apply(
      wizardLevel,
      plainChoice('wizard', {
        picks: { 'wizard-scholar': { expertise: ['history'] } },
        spells: spellsOf({
          wizard: {
            cantripIds: ['fire-bolt', 'light', 'mage-hand'],
            preparedIds: ['magic-missile', 'shield', 'sleep', 'detect-magic', 'burning-hands'],
            spellbookIds: [
              'magic-missile',
              'shield',
              'sleep',
              'detect-magic',
              'burning-hands',
              'charm-person',
              'comprehend-languages',
              'feather-fall',
            ],
          },
        }),
        fightingStyleSwaps: [{ from: 'defense', to: 'archery' }],
      }),
    );
    expect(issuesOf(swapped)).toStrictEqual(one('feat-prerequisite', 'archery'));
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

  it('is to a feat the profile has', () => {
    expect(
      issuesOf(apply(fighter(['defense']), swapping([{ from: 'defense', to: 'ghost' }]))),
    ).toStrictEqual(one('unknown-feat', 'ghost'));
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

  it('does not hide a fault of the profile', () => {
    const broken: RuleProfile = {
      ...profile,
      skills: profile.skills.filter(({ id }) => id !== 'perception'),
    };
    expect(() => applyLevelUp(fighterAt(1, 300), plainChoice('fighter'), broken)).toThrow(
      MechanicsError,
    );
  });

  it('reports what the new character lacks when a pick leaves it unresolvable', () => {
    const choice = plainChoice('fighter', {
      picks: { 'fighter-ability-score-improvement': { feat: ['skilled'] } },
      featDetails: {
        skilled: { choices: skills('arcana', 'nature', 'religion'), abilityIncreases: {} },
      },
      weaponMasteries: masteredAt('fighter', 4),
    });
    const champion = fighterAt(3, 2700, {
      classes: [classLevels('fighter', 3, { subclassId: 'champion' })],
    });
    expect(apply(champion, choice).ok).toBe(true);
    const unresolvable = {
      ...choice,
      multiclass: { skillIds: [], toolIds: [] },
      spells: noSpells,
    };
    expect(apply(champion, unresolvable).ok).toBe(true);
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
