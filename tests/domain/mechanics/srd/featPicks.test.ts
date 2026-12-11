import { describe, expect, it } from 'vitest';
import {
  type FeatMoment,
  type FeatRequest,
  featIncreaseIssues,
  featProblems,
} from '../../../../src/domain/mechanics/srd/featPicks';
import { resolveCharacter } from '../../../../src/domain/mechanics/srd/resolveCharacter';
import type { AbilityId, Feat } from '../../../../src/domain/rules/RuleProfile';
import { classLevels, makeCharacter, srdProfile } from '../../character/characterFixtures';
import { only } from '../../character/issues';

const profile = await srdProfile();
const featNamed = (id: string): Feat => profile.feats.find((entry) => entry.id === id) as Feat;

const request = (category: FeatRequest['category'], anyFeat = false): FeatRequest => ({
  kind: 'feat',
  id: 'pick',
  category,
  alternatives: [],
  anyFeat,
});

const scoresOf = (str: number, dex: number): ReadonlyMap<AbilityId, number> =>
  new Map<AbilityId, number>([
    ['str', str],
    ['dex', dex],
  ]);

const momentOf = (
  classes: ReturnType<typeof classLevels>[],
  overrides: Partial<Omit<FeatMoment, 'resolved'>> = {},
): FeatMoment => ({
  resolved: resolveCharacter(makeCharacter({ classes }), profile),
  levelAfter: 4,
  scores: scoresOf(13, 13),
  held: [],
  gaining: null,
  ...overrides,
});

describe('the problems of taking a feat', () => {
  const grappler = featNamed('grappler');
  const general = request('general');

  it('are none when the category, the level, the scores and the repetition allow it', () => {
    expect(featProblems(grappler, general, momentOf([classLevels('fighter', 4)]))).toStrictEqual(
      [],
    );
  });

  it('is the category: another one is not offered, unless any feat is', () => {
    const style = featNamed('archery');
    expect(featProblems(style, general, momentOf([classLevels('fighter', 4)]))).toStrictEqual([
      'feat-not-offered',
    ]);
    expect(
      featProblems(style, request('general', true), momentOf([classLevels('fighter', 4)])),
    ).toStrictEqual([]);
  });

  it('is the level the feat asks for, which the level after the pick may just reach', () => {
    const fighter = [classLevels('fighter', 3)];
    expect(featProblems(grappler, general, momentOf(fighter, { levelAfter: 3 }))).toStrictEqual([
      'feat-prerequisite',
    ]);
    expect(featProblems(grappler, general, momentOf(fighter, { levelAfter: 4 }))).toStrictEqual([]);
    expect(featProblems(grappler, general, momentOf(fighter, { levelAfter: 5 }))).toStrictEqual([]);
  });

  it('is a score of the ones it names that reaches the minimum, any of them', () => {
    const fighter = [classLevels('fighter', 4)];
    const at = (str: number, dex: number) =>
      featProblems(grappler, general, momentOf(fighter, { scores: scoresOf(str, dex) }));
    expect(at(12, 12)).toStrictEqual(['feat-prerequisite']);
    expect(at(13, 8)).toStrictEqual([]);
    expect(at(8, 13)).toStrictEqual([]);
    expect(at(14, 8)).toStrictEqual([]);
  });

  it('is a feature of a class the character has reached, or the one that asks for the feat', () => {
    const style = featNamed('archery');
    const anyStyle = request('general', true);
    const paladin = (level: number) => momentOf([classLevels('paladin', level)]);
    expect(featProblems(style, anyStyle, paladin(1))).toStrictEqual(['feat-prerequisite']);
    expect(featProblems(style, anyStyle, paladin(2))).toStrictEqual([]);
    expect(featProblems(style, anyStyle, momentOf([classLevels('wizard', 4)]))).toStrictEqual([
      'feat-prerequisite',
    ]);
    expect(
      featProblems(
        style,
        anyStyle,
        momentOf([classLevels('wizard', 4)], { gaining: 'fighter-fighting-style' }),
      ),
    ).toStrictEqual([]);
    expect(
      featProblems(
        style,
        anyStyle,
        momentOf([classLevels('wizard', 4)], { gaining: 'fighting-style-extra' }),
      ),
    ).toStrictEqual(['feat-prerequisite']);
  });

  it('looks for the feature in each class: one that has it is enough, and not all must', () => {
    const style = featNamed('archery');
    const both = momentOf([classLevels('fighter', 1), classLevels('wizard', 3)]);
    expect(featProblems(style, request('general', true), both)).toStrictEqual([]);
    const late = momentOf([classLevels('wizard', 3), classLevels('paladin', 1)]);
    expect(featProblems(style, request('general', true), late)).toStrictEqual([
      'feat-prerequisite',
    ]);
  });

  it('is not repeated unless the feat can be', () => {
    const fighter = [classLevels('fighter', 4)];
    expect(
      featProblems(grappler, general, momentOf(fighter, { held: ['grappler'] })),
    ).toStrictEqual(['feat-not-repeatable']);
    expect(
      featProblems(
        featNamed('ability-score-improvement'),
        general,
        momentOf(fighter, { held: ['ability-score-improvement'] }),
      ),
    ).toStrictEqual([]);
  });

  it('are all of them when the pick breaks several rules', () => {
    expect(
      featProblems(
        grappler,
        general,
        momentOf([classLevels('fighter', 3)], {
          levelAfter: 3,
          held: ['grappler'],
          scores: scoresOf(8, 8),
        }),
      ),
    ).toStrictEqual(['feat-prerequisite', 'feat-not-repeatable']);
  });
});

describe('the increases of a feat', () => {
  const scores = scoresOf(10, 10);

  it('are none for a feat that has none to give', () => {
    const alert = featNamed('alert');
    expect(featIncreaseIssues(alert, {}, scores)).toStrictEqual([]);
    expect(featIncreaseIssues(alert, { str: 1 }, scores)).toStrictEqual(
      only('feat-increase-invalid', 'alert'),
    );
  });

  it('are the shape the feat says, whatever the order they were given in', () => {
    const odd: Feat = {
      ...featNamed('ability-score-improvement'),
      abilityIncrease: { abilityIds: ['str', 'dex'], shapes: [[2, 1]] },
    };
    expect(featIncreaseIssues(odd, { str: 1, dex: 2 }, scores)).toStrictEqual([]);
    expect(featIncreaseIssues(odd, { str: 2, dex: 1 }, scores)).toStrictEqual([]);
    expect(featIncreaseIssues(odd, { str: 2, dex: 2 }, scores)).toStrictEqual(
      only('feat-increase-invalid', 'ability-score-improvement'),
    );
  });
});
