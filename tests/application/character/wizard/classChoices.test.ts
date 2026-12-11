import { describe, expect, test } from 'vitest';
import {
  backgroundToolOptions,
  expertiseSelection,
  featureChoices,
  languageSelection,
  pickedOption,
  skillSelection,
} from '../../../../src/application/character/wizard/classChoices';
import { emptyDraft } from '../../../../src/application/character/wizard/draft';
import type {
  CharacterClass,
  FeatureChoice,
  RuleProfile,
} from '../../../../src/domain/rules/RuleProfile';
import { CHARACTER_ID, profile, SEED } from './wizardHarness';

const klass = (id: string): CharacterClass =>
  profile.classes.find((candidate) => candidate.id === id) as CharacterClass;

const skillChoice = (
  id: string,
  source: 'any' | 'class-skills' | 'proficient',
  skillIds: string[] | null = null,
): FeatureChoice => ({ kind: 'skill', id, count: 1, pool: { source, skillIds } });

/** The fighter asking, at level 1, for the given extra choices. */
const fighterAsking = (...choices: FeatureChoice[]): CharacterClass => {
  const fighter = klass('fighter');
  return {
    ...fighter,
    features: fighter.features.map((feature, index) =>
      index === 0 ? { ...feature, levels: [1], level: 1, choices: [...choices] } : feature,
    ),
  };
};

const allSkills = profile.skills.map(({ id }) => id);

describe('the options of a class feature', () => {
  test('only the ones met at level 1 are offered', () => {
    const [view] = featureChoices(klass('warlock'), emptyDraft(SEED, CHARACTER_ID), profile);
    const offered = view?.kind === 'options' ? view.options.map(({ id }) => id) : [];
    expect(offered).toEqual([
      'armor-of-shadows',
      'eldritch-mind',
      'pact-of-the-chain',
      'pact-of-the-blade',
      'pact-of-the-tome',
    ]);
  });
});

describe('the skills of a class', () => {
  const count = klass('fighter').skillChoices.count;
  const own = klass('fighter').skillChoices.options;

  test('a class that asks nothing more offers its own list', () => {
    expect(skillSelection(klass('fighter'), profile)).toEqual({ max: count, offered: own });
  });

  test('a pick from any skill adds one to the count and every other skill to the offer', () => {
    const selection = skillSelection(fighterAsking(skillChoice('a', 'any')), profile);
    expect(selection.max).toBe(count + 1);
    expect(selection.offered).toEqual([...own, ...allSkills.filter((id) => !own.includes(id))]);
  });

  test('a pick from the class list adds to the count and nothing to the offer', () => {
    const selection = skillSelection(fighterAsking(skillChoice('a', 'class-skills')), profile);
    expect(selection).toEqual({ max: count + 1, offered: own });
  });

  test('a pick among the skills already held is not a new skill', () => {
    const selection = skillSelection(fighterAsking(skillChoice('a', 'proficient')), profile);
    expect(selection).toEqual({ max: count, offered: own });
  });
});

describe('the expertise of a class', () => {
  test('is none where the class gives none', () => {
    expect(expertiseSelection(klass('fighter'), ['stealth'])).toEqual({ max: 0, offered: [] });
  });

  test('is offered among the skills held, as many as the features ask', () => {
    expect(expertiseSelection(klass('rogue'), ['stealth', 'arcana'])).toEqual({
      max: 2,
      offered: ['stealth', 'arcana'],
    });
  });

  test('one choice open to all skills opens the offer even when another is narrow', () => {
    const asking = fighterAsking(
      skillChoice('narrow', 'proficient', ['stealth']),
      skillChoice('wide', 'proficient'),
    );
    expect(expertiseSelection(asking, ['stealth', 'arcana'])).toEqual({
      max: 2,
      offered: ['stealth', 'arcana'],
    });
    expect(
      expertiseSelection(fighterAsking(skillChoice('n', 'proficient', ['stealth'])), [
        'stealth',
        'arcana',
      ]).offered,
    ).toEqual(['stealth']);
  });
});

describe('the languages', () => {
  const rows = [
    'draconic',
    'elvish',
    'dwarvish',
    'giant',
    'gnomish',
    'goblin',
    'common-sign-language',
    'halfling',
    'orc',
  ];

  test('without extras the offer is the standard table, without the language everyone knows', () => {
    expect(languageSelection(null, profile)).toEqual({
      max: 2,
      outsideTable: 0,
      table: rows,
      offered: rows,
    });
    expect(languageSelection(klass('fighter'), profile)).toEqual({
      max: 2,
      outsideTable: 0,
      table: rows,
      offered: rows,
    });
  });

  test('the language everyone knows stays out of the table even when the table lists it', () => {
    const standard = profile.languageTables.standard;
    const listed = {
      ...profile,
      languageTables: {
        ...profile.languageTables,
        standard: {
          ...standard,
          rows: [{ ...standard.rows[0], languageId: 'common' }, ...standard.rows],
        },
      },
    } as RuleProfile;
    expect(languageSelection(null, listed).table).toEqual(rows);
  });

  test('a class that adds a language offers every language but the one everyone knows', () => {
    const everyOther = profile.languages.map(({ id }) => id).filter((id) => id !== 'common');
    const selection = languageSelection(klass('rogue'), profile);
    expect(selection.max).toBe(3);
    expect(selection.outsideTable).toBe(1);
    expect(selection.table).toEqual(rows);
    expect(selection.offered).toEqual(everyOther);
    expect(everyOther.length).toBeGreaterThan(rows.length);
  });
});

describe('the tool of a background', () => {
  test('a category gives the tools of the category', () => {
    expect(backgroundToolOptions({ categoryId: 'gaming-sets' }, profile)).toEqual([
      'dice',
      'dragonchess',
      'playing-cards',
      'three-dragon-ante',
    ]);
  });

  test('a given tool gives no options', () => {
    expect(backgroundToolOptions({ itemId: 'thieves-tools' }, profile)).toBeNull();
  });
});

describe('the pick of a class feature', () => {
  const picked = (featureChoices: WizardDraftChoices) => ({
    ...emptyDraft(SEED, CHARACTER_ID),
    featureChoices,
  });
  type WizardDraftChoices = ReturnType<typeof emptyDraft>['featureChoices'];

  test('is the first one of the choice', () => {
    const draft = picked({ style: { choice: ['archery', 'defense'] } });
    expect(pickedOption(draft, 'style', 'choice')).toBe('archery');
  });

  test('is null while nothing is picked for the feature or for the choice', () => {
    expect(pickedOption(picked({}), 'style', 'choice')).toBeNull();
    expect(pickedOption(picked({ style: {} }), 'style', 'choice')).toBeNull();
    expect(pickedOption(picked({ style: { other: ['x'] } }), 'style', 'choice')).toBeNull();
  });

  test('does not read what an object inherits', () => {
    expect(pickedOption(picked({}), 'toString', 'choice')).toBeNull();
    expect(pickedOption(picked({ style: {} }), 'style', 'constructor')).toBeNull();
  });
});
