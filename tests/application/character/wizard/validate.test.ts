import { describe, expect, test } from 'vitest';
import { emptyDraft, type WizardDraft } from '../../../../src/application/character/wizard/draft';
import {
  isError,
  MAX_NAME_LENGTH,
  MAX_PERSONALITY_LENGTH,
  validateDraft,
  type WizardIssue,
} from '../../../../src/application/character/wizard/validate';
import type { FeatureChoice, RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { CHARACTER_ID, play, profile, SEED } from './wizardHarness';

const issuesOf = (draft: WizardDraft, on: RuleProfile = profile, ...codes: string[]) =>
  validateDraft(draft, on).filter(({ code }) => codes.includes(code));

const fighter = [
  { type: 'select-class', classId: 'fighter' },
  { type: 'select-species', speciesId: 'human' },
  { type: 'select-background', backgroundId: 'soldier' },
] as const;

const OWN = ['name-missing', 'name-too-long', 'gender-missing', 'personality-too-long'];

describe('what is missing before anything else can be judged', () => {
  const codes = (draft: WizardDraft) =>
    validateDraft(draft, profile)
      .filter(({ code }) => ['no-class', 'unknown-species', 'unknown-background'].includes(code))
      .map(({ code, subject }) => [code, subject]);

  test('names each of the three that is not picked', () => {
    expect(codes(play([]).draft)).toEqual([
      ['no-class', 'class'],
      ['unknown-species', 'species'],
      ['unknown-background', 'background'],
    ]);
  });

  test('names only the ones that are not picked', () => {
    expect(codes(play(fighter.slice(0, 2)).draft)).toEqual([['unknown-background', 'background']]);
    expect(codes(play([fighter[0], fighter[2]]).draft)).toEqual([['unknown-species', 'species']]);
    expect(codes(play(fighter.slice(1)).draft)).toEqual([['no-class', 'class']]);
    expect(codes(play(fighter).draft)).toEqual([]);
  });
});

describe('what the wizard asks for itself', () => {
  const named = (changes: Partial<WizardDraft>): WizardDraft => ({
    ...emptyDraft(SEED, CHARACTER_ID),
    ...changes,
  });
  const own = (draft: WizardDraft) =>
    validateDraft(draft, profile).filter(({ code }) => OWN.includes(code));

  test('a name, a gender and a short personality leave nothing to ask', () => {
    expect(own(named({ name: 'Aldara', gender: 'feminine' }))).toEqual([]);
  });

  test('a name is missing when it is empty or only blanks', () => {
    const missing = [{ code: 'name-missing', subject: 'name', severity: 'error' }];
    expect(own(named({ name: '', gender: 'neutral' }))).toEqual(missing);
    expect(own(named({ name: '   ', gender: 'neutral' }))).toEqual(missing);
  });

  test('a name is too long from one character past the limit, without counting blanks', () => {
    const at = 'a'.repeat(MAX_NAME_LENGTH);
    expect(own(named({ name: at, gender: 'neutral' }))).toEqual([]);
    expect(own(named({ name: `  ${at}  `, gender: 'neutral' }))).toEqual([]);
    expect(own(named({ name: `${at}a`, gender: 'neutral' }))).toEqual([
      { code: 'name-too-long', subject: 'name', severity: 'error' },
    ]);
  });

  test('the gender is missing until it is picked', () => {
    expect(own(named({ name: 'Aldara', gender: null }))).toEqual([
      { code: 'gender-missing', subject: 'gender', severity: 'error' },
    ]);
  });

  test('a personality text is too long from one character past the limit, field by field', () => {
    const at = 'a'.repeat(MAX_PERSONALITY_LENGTH);
    const base = { name: 'Aldara', gender: 'neutral' } as const;
    const personality = { traits: '', ideals: '', bonds: '', flaws: '', relationships: '' };
    expect(own(named({ ...base, personality: { ...personality, traits: at } }))).toEqual([]);
    expect(own(named({ ...base, personality: { ...personality, flaws: `  ${at}  ` } }))).toEqual(
      [],
    );
    expect(
      own(
        named({
          ...base,
          personality: { ...personality, bonds: `${at}a`, relationships: `${at}a`, traits: at },
        }),
      ),
    ).toEqual([
      { code: 'personality-too-long', subject: 'bonds', severity: 'error' },
      { code: 'personality-too-long', subject: 'relationships', severity: 'error' },
    ]);
  });

  test('only an error is an error', () => {
    const issue = (severity: WizardIssue['severity']): WizardIssue => ({
      code: 'name-missing',
      subject: 'name',
      severity,
    });
    expect(isError(issue('error'))).toBe(true);
    expect(isError(issue('warning'))).toBe(false);
  });
});

describe('the picks of a feat of spells', () => {
  const initiate = play([
    ...fighter,
    { type: 'set-species-choice', choiceId: 'versatile', optionId: 'magic-initiate' },
  ]).draft;
  const missing = (draft: WizardDraft) =>
    issuesOf(draft, profile, 'feat-list-missing', 'feat-ability-missing');

  test('a feat with several lists wants one, and an ability', () => {
    const list = { ...initiate, speciesFeat: { ...initiate.speciesFeat, listClassId: null } };
    expect(missing(list)).toEqual([
      { code: 'feat-list-missing', subject: 'magic-initiate', severity: 'error' },
      { code: 'feat-ability-missing', subject: 'magic-initiate', severity: 'error' },
    ]);
  });

  test('a feat with a list picked wants only its ability, and with both wants nothing', () => {
    const listed = {
      ...initiate,
      speciesFeat: { ...initiate.speciesFeat, listClassId: 'wizard' },
    };
    expect(missing(listed)).toEqual([
      { code: 'feat-ability-missing', subject: 'magic-initiate', severity: 'error' },
    ]);
    expect(
      missing({ ...listed, speciesFeat: { ...listed.speciesFeat, abilityId: 'int' } }),
    ).toEqual([]);
  });

  test('a background that names the list leaves nothing to pick but the ability', () => {
    const sage = play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'sage' },
    ]).draft;
    const unlisted = { ...sage, backgroundFeat: { ...sage.backgroundFeat, listClassId: null } };
    expect(missing(unlisted)).toEqual([
      { code: 'feat-ability-missing', subject: 'magic-initiate', severity: 'error' },
    ]);
  });

  test('a feat that picks other things asks for neither', () => {
    const skilled = play([
      ...fighter,
      { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
    ]).draft;
    expect(missing(skilled)).toEqual([]);
    expect(missing(play(fighter).draft)).toEqual([]);
  });
});

describe('the ability of the spells of a species', () => {
  const species = (speciesId: string) =>
    play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId },
      { type: 'select-background', backgroundId: 'soldier' },
    ]).draft;

  test('is asked of a species that gives spells until it is picked', () => {
    expect(issuesOf(species('tiefling'), profile, 'species-ability-missing')).toEqual([
      { code: 'species-ability-missing', subject: 'tiefling', severity: 'error' },
    ]);
    const picked = { ...species('tiefling'), speciesAbility: 'wis' as const };
    expect(issuesOf(picked, profile, 'species-ability-missing')).toEqual([]);
  });

  test('is not asked of a species that gives none, or of none', () => {
    expect(issuesOf(species('human'), profile, 'species-ability-missing')).toEqual([]);
    expect(issuesOf(play([]).draft, profile, 'species-ability-missing')).toEqual([]);
  });
});

describe('the count the rules expect', () => {
  test('is told for the picks of the class, and for nothing the rules already count', () => {
    const issues = validateDraft(play(fighter).draft, profile);
    const expectedOf = (code: string) => issues.find((found) => found.code === code);
    expect(expectedOf('skill-count-mismatch')).toEqual({
      code: 'skill-count-mismatch',
      subject: 'fighter',
      severity: 'error',
      expected: 2,
    });
    expect(expectedOf('language-count-mismatch')?.expected).toBe(2);
    expect(expectedOf('weapon-mastery-count-mismatch')?.expected).toBe(3);
    expect(expectedOf('feature-choice-count-mismatch')).toStrictEqual({
      code: 'feature-choice-count-mismatch',
      subject: 'feats',
      severity: 'error',
    });
    expect(expectedOf('standard-array-not-assigned')).toStrictEqual({
      code: 'standard-array-not-assigned',
      subject: 'base',
      severity: 'error',
    });
  });

  test('is told for the expertise of a rogue', () => {
    const rogue = play([
      { type: 'select-class', classId: 'rogue' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'criminal' },
    ]).draft;
    expect(issuesOf(rogue, profile, 'expertise-count-mismatch')[0]?.expected).toBe(2);
    expect(issuesOf(rogue, profile, 'language-count-mismatch')[0]?.expected).toBe(3);
  });

  describe('of a choice among several that the class asks', () => {
    const options = (id: string, count: number): FeatureChoice =>
      ({
        kind: 'options',
        id,
        count,
        countProgressionId: null,
        options: [
          { id: `${id}-a`, name: 'A', description: 'Texto.' },
          { id: `${id}-b`, name: 'B', description: 'Texto.' },
          { id: `${id}-c`, name: 'C', description: 'Texto.' },
        ],
      }) as unknown as FeatureChoice;
    const patched: RuleProfile = {
      ...profile,
      classes: profile.classes.map((klass) =>
        klass.id === 'warlock'
          ? {
              ...klass,
              features: klass.features.map((feature) =>
                feature.id === 'warlock-eldritch-invocations'
                  ? { ...feature, choices: [options('first', 2)] }
                  : feature.id === 'warlock-pact-magic'
                    ? { ...feature, levels: [1], level: 1, choices: [options('second', 3)] }
                    : feature,
              ),
            }
          : klass,
      ),
    };

    test('is the count of that choice and no other', () => {
      const warlock = play([
        { type: 'select-class', classId: 'warlock' },
        { type: 'select-species', speciesId: 'human' },
        { type: 'select-background', backgroundId: 'soldier' },
      ]).draft;
      const draft = {
        ...warlock,
        featureChoices: {
          'warlock-eldritch-invocations': { first: ['first-a', 'first-b'] },
          'warlock-pact-magic': { second: ['second-a'] },
        },
      };
      expect(issuesOf(draft, patched, 'feature-choice-count-mismatch')).toEqual([
        {
          code: 'feature-choice-count-mismatch',
          subject: 'warlock-pact-magic.second',
          severity: 'error',
          expected: 3,
        },
      ]);
    });
  });
});

describe('the packages that are not offered', () => {
  const withExtra = (): RuleProfile => ({
    ...profile,
    backgrounds: profile.backgrounds.map((background) =>
      background.id === 'soldier'
        ? {
            ...background,
            equipment: [...background.equipment, { id: 'only-soldier', items: [], money: null }],
          }
        : background,
    ),
  });
  const chosen = (
    classId: string,
    backgroundId: string,
    classPackageId: string,
    backgroundPackageId: string,
  ) => ({
    ...play([
      { type: 'select-class', classId },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId },
    ]).draft,
    classPackageId,
    backgroundPackageId,
  });
  const unknown = (draft: WizardDraft, on: RuleProfile = profile) =>
    issuesOf(draft, on, 'equipment-package-unknown').map(({ subject }) => subject);

  test('are none when both are offered', () => {
    expect(unknown(chosen('fighter', 'soldier', 'c', 'b'))).toEqual([]);
    expect(unknown(chosen('wizard', 'sage', 'a', 'a'))).toEqual([]);
  });

  test('a package of another class is not one of this class', () => {
    expect(unknown(chosen('wizard', 'sage', 'c', 'a'))).toEqual(['class']);
  });

  test('a package of another background is not one of this background', () => {
    expect(unknown(chosen('wizard', 'sage', 'a', 'only-soldier'), withExtra())).toEqual([
      'background',
    ]);
    expect(unknown(chosen('wizard', 'soldier', 'a', 'only-soldier'), withExtra())).toEqual([]);
  });

  test('both are named in the order of the rules', () => {
    expect(unknown(chosen('wizard', 'sage', 'x', 'y'))).toEqual(['class', 'background']);
  });
});

describe('a skill that only the species repeats', () => {
  const rogue = play([
    { type: 'select-class', classId: 'rogue' },
    { type: 'select-species', speciesId: 'human' },
    { type: 'select-background', backgroundId: 'criminal' },
    { type: 'set-species-choice', choiceId: 'skillful', optionId: 'stealth' },
    { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
  ]).draft;
  const redundant = (draft: WizardDraft) =>
    issuesOf(draft, profile, 'skill-redundant').map(({ subject, step }) => [subject, step]);

  test('is sent to the origin step, where it is picked', () => {
    expect(redundant(rogue)).toEqual([['stealth', 'origin']]);
  });

  test('stays where the rules say when the class repeats it too', () => {
    expect(redundant({ ...rogue, skillIds: ['stealth'] })).toEqual([
      ['stealth', undefined],
      ['stealth', undefined],
    ]);
  });

  test('stays where the rules say when a feat repeats it too', () => {
    const feat = { ...rogue, speciesFeat: { ...rogue.speciesFeat, skillIds: ['stealth'] } };
    expect(redundant(feat)).toEqual([
      ['stealth', undefined],
      ['stealth', undefined],
    ]);
  });

  test('is not confused by the choices of another species', () => {
    const stray = {
      ...rogue,
      speciesChoices: { ...rogue.speciesChoices, 'keen-senses': 'insight' },
    };
    expect(
      redundant({ ...stray, skillIds: ['insight'] }).every(([, step]) => step !== 'origin'),
    ).toBe(true);
  });
});
