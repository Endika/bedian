import { describe, expect, test } from 'vitest';
import { buildCharacter, increasesOf } from '../../../../src/application/character/wizard/build';
import type { WizardDraft } from '../../../../src/application/character/wizard/draft';
import type {
  Background,
  FeatureChoice,
  RuleProfile,
} from '../../../../src/domain/rules/RuleProfile';
import { fighterActions, play, profile, wizardActions } from './wizardHarness';

const start = (classId: string, backgroundId = 'soldier') =>
  [
    { type: 'select-class', classId },
    { type: 'select-species', speciesId: 'human' },
    { type: 'select-background', backgroundId },
  ] as const;

const built = (draft: WizardDraft, on: RuleProfile = profile) => {
  const character = buildCharacter(draft, on);
  if (character === null) throw new Error('no character');
  return character;
};

const soldier = profile.backgrounds.find(({ id }) => id === 'soldier') as Background;

describe('the ability increases of the background', () => {
  const draft = play(start('fighter')).draft;

  test('a +2 and a +1 are both kept', () => {
    expect(
      increasesOf({ ...draft, increasePlusTwo: 'str', increasePlusOne: 'con' }, soldier),
    ).toEqual({ str: 2, con: 1 });
  });

  test('one that is not picked yet is left out', () => {
    expect(increasesOf({ ...draft, increasePlusTwo: 'str' }, soldier)).toEqual({ str: 2 });
    expect(increasesOf({ ...draft, increasePlusOne: 'con' }, soldier)).toEqual({ con: 1 });
    expect(increasesOf(draft, soldier)).toEqual({});
  });

  test('a +1 on each of the three the background offers', () => {
    const spread = {
      ...draft,
      increaseMode: 'one-one-one' as const,
      increasePlusTwo: 'str' as const,
    };
    expect(increasesOf(spread, soldier)).toEqual(
      Object.fromEntries(soldier.abilityOptions.map((id) => [id, 1])),
    );
    expect(Object.keys(increasesOf(spread, soldier))).toHaveLength(3);
  });
});

describe('the character of a draft', () => {
  test('nothing is built until class, species and background are picked', () => {
    expect(buildCharacter(play([]).draft, profile)).toBeNull();
    expect(buildCharacter(play(start('fighter').slice(0, 2)).draft, profile)).toBeNull();
  });

  test('the name is trimmed and the gender is the one picked, neutral until then', () => {
    const draft = play(start('fighter')).draft;
    expect(built({ ...draft, name: '  Aldara  ', gender: 'feminine' })).toMatchObject({
      name: 'Aldara',
      grammaticalGender: 'feminine',
    });
    expect(built(draft)).toMatchObject({ name: '', grammaticalGender: 'neutral' });
  });

  test('a new character starts with no notes', () => {
    expect(built(play(start('fighter')).draft)?.notes).toBe('');
  });

  test('the packages are the ones chosen, or empty while none is', () => {
    const draft = play(start('fighter')).draft;
    expect(built(draft).creation.startingEquipment).toEqual({
      classPackageId: '',
      backgroundPackageId: '',
    });
    expect(
      built({ ...draft, classPackageId: 'a', backgroundPackageId: 'b' }).creation.startingEquipment,
    ).toEqual({ classPackageId: 'a', backgroundPackageId: 'b' });
  });

  test('the personality is trimmed field by field, and none when it is all blank', () => {
    const draft = play(start('fighter')).draft;
    const personality = {
      traits: ' brave ',
      ideals: ' fair ',
      bonds: ' home ',
      flaws: ' proud ',
      relationships: ' kin ',
    };
    expect(built({ ...draft, personality }).personality).toEqual({
      traits: 'brave',
      ideals: 'fair',
      bonds: 'home',
      flaws: 'proud',
      relationships: 'kin',
    });
    expect(built({ ...draft, personality: { ...personality, traits: '  ' } }).personality).toEqual({
      traits: '',
      ideals: 'fair',
      bonds: 'home',
      flaws: 'proud',
      relationships: 'kin',
    });
    const blank = { traits: '', ideals: ' ', bonds: '', flaws: '\n', relationships: '' };
    expect(built({ ...draft, personality: blank }).personality).toBeNull();
  });

  test('a list or an ability not picked takes the first one the feat allows, one picked is kept', () => {
    const sage = play([...start('fighter', 'sage')]).draft;
    const first = built(sage).originFeats.background;
    expect(first).toMatchObject({ kind: 'spells', listClassId: 'wizard' });
    const picked = built({
      ...sage,
      backgroundFeat: { ...sage.backgroundFeat, listClassId: 'cleric', abilityId: 'wis' },
    }).originFeats.background;
    expect(picked).toMatchObject({ kind: 'spells', listClassId: 'cleric', abilityId: 'wis' });
    expect(first).toMatchObject({ abilityId: 'int' });
  });
});

describe('the class choices of the character', () => {
  const fighter = play(fighterActions).draft;

  test('a feat picked is a feat of the class and no choice of a feature', () => {
    const character = built(fighter);
    expect(character.feats.filter(({ source }) => source.kind === 'class')).toEqual([
      {
        featId: 'archery',
        source: { kind: 'class', classId: 'fighter', level: 1 },
        choices: null,
        abilityIncreases: {},
      },
    ]);
    expect(character.classFeatureChoices).toEqual({});
  });

  test('an option picked is a choice of the feature and no feat', () => {
    const cleric = play([
      ...start('cleric', 'acolyte'),
      {
        type: 'pick-feature-option',
        featureId: 'cleric-divine-order',
        choiceId: 'order',
        optionId: 'protector',
      },
    ]).draft;
    const character = built(cleric);
    expect(character.classFeatureChoices).toEqual({
      'cleric-divine-order': { order: ['protector'] },
    });
    expect(character.feats.filter(({ source }) => source.kind === 'class')).toEqual([]);
  });

  test('nothing picked leaves both empty', () => {
    const character = built(play(start('warlock')).draft);
    expect(character.classFeatureChoices).toEqual({});
    expect(character.feats.filter(({ source }) => source.kind === 'class')).toEqual([]);
    const none = built(play(start('fighter')).draft);
    expect(none.feats.filter(({ source }) => source.kind === 'class')).toEqual([]);
  });

  test('the picks of a choice that is neither an option nor a feat are not choices of a feature', () => {
    const rogue = play(start('rogue', 'criminal')).draft;
    const character = built({
      ...rogue,
      featureChoices: { 'rogue-expertise': { expertise: ['stealth'] } },
    });
    expect(character.classFeatureChoices).toEqual({});
  });
});

describe('the choices of a class with two features that ask', () => {
  const SECOND: FeatureChoice = {
    kind: 'options',
    id: 'second',
    count: 1,
    countProgressionId: null,
    options: [{ id: 'extra', name: 'Extra', description: 'Texto.' }],
  } as unknown as FeatureChoice;

  const patched: RuleProfile = {
    ...profile,
    classes: profile.classes.map((klass) =>
      klass.id === 'warlock'
        ? {
            ...klass,
            features: klass.features.map((feature) =>
              feature.id === 'warlock-pact-magic'
                ? { ...feature, levels: [1], level: 1, choices: [SECOND] }
                : feature,
            ),
          }
        : klass,
    ),
  };

  test('each feature keeps only its own choices', () => {
    const draft = {
      ...play(start('warlock')).draft,
      featureChoices: {
        'warlock-eldritch-invocations': { invocations: ['pact-of-the-chain'] },
        'warlock-pact-magic': { second: ['extra'] },
      },
    };
    expect(built(draft, patched).classFeatureChoices).toEqual({
      'warlock-eldritch-invocations': { invocations: ['pact-of-the-chain'] },
      'warlock-pact-magic': { second: ['extra'] },
    });
  });
});

describe('the character of a wizard', () => {
  test('knows its spells by class', () => {
    const character = built(play(wizardActions).draft);
    expect(Object.keys(character.spells.byClass)).toEqual(['wizard']);
  });
});
