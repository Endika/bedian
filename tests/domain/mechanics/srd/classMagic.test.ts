import { describe, expect, test } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import { freeSpells } from '../../../../src/domain/mechanics/srd/classMagic';
import { resolveCharacter } from '../../../../src/domain/mechanics/srd/resolveCharacter';
import { full } from '../../../application/ai/contextFixtures';
import { classLevels, makeCharacter } from '../../character/characterFixtures';

const invoking = (...invocations: string[]): Partial<Character> => ({
  classFeatureChoices: { 'warlock-eldritch-invocations': { invocations } },
});
const free = (classId: string, level: number, over: Partial<Character> = {}, profile = full) =>
  freeSpells(
    resolveCharacter(makeCharacter({ classes: [classLevels(classId, level)], ...over }), profile),
  ).map(({ classId: of, spellId, uses, self }) => [of, spellId, uses, self]);

describe('the spells a class casts without a slot', () => {
  test('are the Divine Smite of a paladin, once, from level 2', () => {
    expect(free('paladin', 1)).toStrictEqual([]);
    expect(free('paladin', 2)).toStrictEqual([['paladin', 'divine-smite', 1, false]]);
  });

  test("are the Hunter's Mark of a ranger, as many times as its table says", () => {
    expect(free('ranger', 1)).toStrictEqual([['ranger', 'hunters-mark', 2, false]]);
    expect(free('ranger', 5)).toStrictEqual([['ranger', 'hunters-mark', 3, false]]);
    const bare = full.classes.map((one) => ({ ...one, progression: [] }));
    expect(free('ranger', 5, {}, { ...full, classes: bare })).toStrictEqual([]);
  });

  test('are the ones of the invocations of a warlock, some of them only on itself', () => {
    expect(free('warlock', 1)).toStrictEqual([]);
    const picked = invoking('armor-of-shadows', 'eldritch-mind', 'pact-of-the-chain');
    expect(free('warlock', 2, picked)).toStrictEqual([
      ['warlock', 'mage-armor', null, true],
      ['warlock', 'find-familiar', null, false],
    ]);
    expect(free('warlock', 5, invoking('gift-of-the-depths'))).toStrictEqual([
      ['warlock', 'water-breathing', 1, false],
    ]);
  });

  test('are of no other class, and never one that the profile does not have', () => {
    expect(free('wizard', 9)).toStrictEqual([]);
    expect(free('paladin', 2, {}, { ...full, spells: [] })).toStrictEqual([]);
  });

  test('are all spells of the rules', () => {
    const invocations = full.classes
      .filter(({ id }) => id === 'warlock')
      .flatMap(({ features }) => features)
      .flatMap(({ choices }) =>
        choices.flatMap((one) => (one.kind === 'options' ? one.options : [])),
      )
      .map(({ id }) => id);
    expect(free('warlock', 20, invoking(...invocations))).toHaveLength(12);
  });
});
