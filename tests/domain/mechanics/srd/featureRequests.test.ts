import { describe, expect, it } from 'vitest';
import {
  choiceRequests,
  optionMet,
  picksFor,
} from '../../../../src/domain/mechanics/srd/featureRequests';
import type { CharacterClass } from '../../../../src/domain/rules/RuleProfile';
import { srdProfile } from '../../character/characterFixtures';

const profile = await srdProfile();
const classOf = (id: string) => profile.classes.find((entry) => entry.id === id) as CharacterClass;
const requestsOf = (classId: string, level: number) =>
  choiceRequests(classOf(classId).features, classOf(classId), level).map(
    ({ featureId, choice, count, eligibleFeatIds }) => [
      featureId,
      choice.kind,
      choice.id,
      count,
      eligibleFeatIds,
    ],
  );

const option = (prerequisite?: { level?: number; optionId?: string }) => ({
  id: 'o',
  name: 'O',
  description: '',
  ...(prerequisite === undefined ? {} : { prerequisite }),
});

describe('optionMet', () => {
  it('is met with no prerequisite', () => {
    expect(optionMet(option(), 1, [])).toBe(true);
  });

  it('asks for the class level when it names one, inclusive', () => {
    expect(optionMet(option({ level: 5 }), 4, [])).toBe(false);
    expect(optionMet(option({ level: 5 }), 5, [])).toBe(true);
  });

  it('asks for the other option among the picks when it names one', () => {
    expect(optionMet(option({ optionId: 'x' }), 1, ['y'])).toBe(false);
    expect(optionMet(option({ optionId: 'x' }), 1, ['y', 'x'])).toBe(true);
  });

  it('asks for both when it names both', () => {
    const both = option({ level: 3, optionId: 'x' });
    expect(optionMet(both, 2, ['x'])).toBe(false);
    expect(optionMet(both, 3, [])).toBe(false);
    expect(optionMet(both, 3, ['x'])).toBe(true);
  });
});

describe('choiceRequests', () => {
  it('asks a feat of a fighter at level 1, with the eligible feats left to the caller', () => {
    expect(requestsOf('fighter', 1)).toStrictEqual([
      ['fighter-fighting-style', 'feat', 'style', 1, []],
    ]);
  });

  it('asks the options of a cleric at level 1, and the skills and languages of a rogue', () => {
    expect(requestsOf('cleric', 1)).toStrictEqual([
      ['cleric-divine-order', 'options', 'order', 1, []],
    ]);
    expect(requestsOf('rogue', 1)).toStrictEqual([
      ['rogue-expertise', 'skill', 'expertise', 2, []],
      ['rogue-thieves-cant', 'language', 'language', 1, []],
    ]);
  });

  it('asks nothing at a level where the features do not', () => {
    expect(requestsOf('fighter', 2)).toStrictEqual([]);
    expect(requestsOf('cleric', 2)).toStrictEqual([]);
  });
});

describe('picksFor', () => {
  const request = { featureId: 'f', choice: { id: 'c' } } as never;

  it('is what was picked for the feature and the choice, and nothing else', () => {
    const picks = { f: { c: ['a', 'b'], d: ['x'] }, g: { c: ['y'] } };
    expect(picksFor(picks, request)).toStrictEqual(['a', 'b']);
    expect(picksFor({ g: { c: ['y'] } }, request)).toStrictEqual([]);
    expect(picksFor({ f: { d: ['x'] } }, request)).toStrictEqual([]);
  });
});
