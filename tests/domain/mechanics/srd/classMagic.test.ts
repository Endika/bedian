import { describe, expect, test } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import {
  freeSpells,
  magicRecoveries,
  sorceryOf,
} from '../../../../src/domain/mechanics/srd/classMagic';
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

/** The rules with one more column before the others in the table of every class. */
const padded = {
  ...full,
  classes: full.classes.map((one) => ({
    ...one,
    progression: [
      { id: 'other', name: 'Otra', unit: 'count' as const, values: Array(20).fill(99) },
      ...one.progression,
    ],
  })),
};

describe('the spells a class casts without a slot', () => {
  test('are the Divine Smite of a paladin, once, from level 2', () => {
    expect(free('paladin', 1)).toStrictEqual([]);
    expect(free('paladin', 2)).toStrictEqual([['paladin', 'divine-smite', 1, false]]);
  });

  test("are the Hunter's Mark of a ranger, as many times as its table says", () => {
    expect(free('ranger', 1)).toStrictEqual([['ranger', 'hunters-mark', 2, false]]);
    expect(free('ranger', 4)).toStrictEqual([['ranger', 'hunters-mark', 2, false]]);
    expect(free('ranger', 5)).toStrictEqual([['ranger', 'hunters-mark', 3, false]]);
    expect(free('ranger', 5, {}, padded)).toStrictEqual([['ranger', 'hunters-mark', 3, false]]);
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
    const isSmite = ({ id }: { id: string }) => id === 'divine-smite';
    const without = full.spells.filter((spell) => !isSmite(spell));
    expect(free('paladin', 2, {}, { ...full, spells: without })).toStrictEqual([]);
    const alone = { ...full, spells: full.spells.filter(isSmite) };
    expect(free('paladin', 2, {}, alone)).toHaveLength(1);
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

describe('what a class recovers and spends of its magic', () => {
  const resolved = (classId: string, level: number, over: Partial<Character> = {}) =>
    resolveCharacter(makeCharacter({ classes: [classLevels(classId, level)], ...over }), full);
  const gives = (classId: string, level: number) =>
    magicRecoveries(resolved(classId, level)).map((one) => one.gives);

  test('comes with the level of its feature', () => {
    expect(gives('wizard', 1)).toStrictEqual([{ kind: 'slots', levels: 1 }]);
    expect(gives('warlock', 1)).toStrictEqual([]);
    expect(gives('warlock', 19)).toStrictEqual([{ kind: 'pact', whole: false }]);
    expect(gives('warlock', 20)).toStrictEqual([{ kind: 'pact', whole: true }]);
    expect(gives('sorcerer', 4)).toStrictEqual([]);
    expect(gives('sorcerer', 5)).toStrictEqual([{ kind: 'points', points: 2 }]);
    expect(gives('bard', 20)).toStrictEqual([]);
  });

  test('is, for a sorcerer, points that pay its metamagic and its slots', () => {
    const metamagic = ['heightened-spell', 'quickened-spell'];
    const picked = { classFeatureChoices: { 'sorcerer-metamagic': { metamagic } } };
    const sorcery = sorceryOf(resolved('sorcerer', 5, picked));
    expect(sorcery).toMatchObject({ points: 5, slotCosts: [2, 3, 5] });
    expect(sorcery?.options.map(({ id, cost }) => [id, cost])).toStrictEqual([
      ['heightened-spell', 2],
      ['quickened-spell', 2],
    ]);
    expect(sorceryOf(resolved('sorcerer', 9))?.slotCosts).toStrictEqual([2, 3, 5, 6, 7]);
    expect(sorceryOf(resolved('sorcerer', 1))).toBeNull();
    expect(sorceryOf(resolved('wizard', 5))).toBeNull();
    const sorcerer = makeCharacter({ classes: [classLevels('sorcerer', 5)] });
    expect(sorceryOf(resolveCharacter(sorcerer, padded))?.points).toBe(5);
  });

  test('is told apart from what another class has, whichever comes first', () => {
    const both = makeCharacter({
      classes: [classLevels('warlock', 2), classLevels('sorcerer', 2)],
      classFeatureChoices: {
        'sorcerer-metamagic': { metamagic: ['subtle-spell'] },
        ...invoking('armor-of-shadows').classFeatureChoices,
      },
    });
    const resolvedBoth = resolveCharacter(both, full);
    expect(resolvedBoth.featureOptions).toHaveLength(2);
    expect(sorceryOf(resolvedBoth)?.options.map(({ id }) => id)).toStrictEqual(['subtle-spell']);
  });
});
