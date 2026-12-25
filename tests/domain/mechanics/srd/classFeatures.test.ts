import { describe, expect, test } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import {
  classFeatures,
  divineSpark,
  rageDamage,
  sneakAttack,
} from '../../../../src/domain/mechanics/srd/classFeatures';
import { full } from '../../../application/ai/contextFixtures';
import { classLevels, makeCharacter, worn } from '../../character/characterFixtures';

const of = (classId: string, level: number, over: Partial<Character> = {}) =>
  makeCharacter({ classes: [classLevels(classId, level)], ...over });
const features = (character: Character, charisma = 3) =>
  classFeatures(character, full, charisma).map(({ id, economy, counter }) =>
    counter === null ? [id, economy] : [id, economy, counter.id, counter.max, counter.onShortRest],
  );
const has = (classId: string, level: number, charisma?: number) =>
  features(of(classId, level), charisma);

describe('the features of a class', () => {
  test('of a fighter are Second Wind, by its table, and Action Surge from level 2', () => {
    const wind = (max: number) => ['second-wind', 'bonus', 'second-wind', max, 1];
    const surge = (max: number) => ['action-surge', 'none', 'action-surge', max, 2];
    expect(has('fighter', 1)).toStrictEqual([wind(2)]);
    expect(has('fighter', 2)).toStrictEqual([wind(2), surge(1)]);
    expect(has('fighter', 4)[0]).toStrictEqual(wind(3));
    expect(has('fighter', 16)[1]).toStrictEqual(surge(1));
    expect(has('fighter', 17)[1]).toStrictEqual(surge(2));
    const healing = (level: number) =>
      classFeatures(of('fighter', level), full, 0).map((feature) => feature.healing);
    expect(healing(4)).toStrictEqual(['1d10+4', undefined]);
  });

  test('of a barbarian are its rages, which heavy armour does not let it use, and Reckless Attack from level 2', () => {
    expect(has('barbarian', 1)).toStrictEqual([['rage', 'bonus', 'rage', 2, 1]]);
    const reckless = ['reckless-attack', 'none'];
    expect(has('barbarian', 3)).toStrictEqual([['rage', 'bonus', 'rage', 3, 1], reckless]);
    const armoured = of('barbarian', 2, { equipment: [worn('plate-armor')] });
    expect(features(armoured)).toStrictEqual([reckless]);
    const wearing = (armor: string) => features(of('barbarian', 1, { equipment: [worn(armor)] }));
    expect(wearing('hide-armor')).toHaveLength(1);
    expect(wearing('plate-armor')).toStrictEqual([]);
  });

  test('of a monk spend the same points, from level 2, and any rest gives them all back', () => {
    expect(has('monk', 1)).toStrictEqual([['bonus-strike', 'bonus']]);
    expect(has('monk', 5)).toStrictEqual([
      ['bonus-strike', 'bonus'],
      ['flurry-of-blows', 'bonus', 'focus', 5, 5],
      ['flurry-strike', 'none'],
      ['bonus-dash', 'bonus'],
      ['bonus-disengage', 'bonus'],
      ['patient-defense', 'bonus', 'focus', 5, 5],
      ['step-of-the-wind', 'bonus', 'focus', 5, 5],
    ]);
  });

  test('of a monk strike with its body, twice in a flurry and thrice from level 10', () => {
    const strikes = (level: number, over: Partial<Character> = {}) =>
      classFeatures(of('monk', level, over), full, 0).flatMap(({ id, strike }) =>
        strike ? [[id, strike.weaponId, strike.times]] : [],
      );
    const body = 'unarmed-strike';
    expect(strikes(9)).toStrictEqual([
      ['bonus-strike', body, 1],
      ['flurry-of-blows', body, 2],
      ['flurry-strike', body, 2],
    ]);
    expect(strikes(10).map(([, , times]) => times)).toStrictEqual([1, 3, 3]);
    const armoured = { equipment: [worn('leather-armor')] };
    expect(strikes(1, armoured)).toStrictEqual([]);
    expect(strikes(2, armoured).map(([id]) => id)).toStrictEqual([
      'flurry-of-blows',
      'flurry-strike',
    ]);
  });

  test('of a rogue are the free moves of Cunning Action, from level 2', () => {
    expect(has('rogue', 1)).toStrictEqual([]);
    expect(has('rogue', 2)).toStrictEqual([
      ['bonus-dash', 'bonus'],
      ['bonus-disengage', 'bonus'],
    ]);
  });

  test('of a bard go by its Charisma, one at least, and come back in a short rest from level 5', () => {
    const inspires = (max: number, short: number) => [
      ['bardic-inspiration', 'bonus', 'bardic-inspiration', max, short],
    ];
    expect(has('bard', 4)).toStrictEqual(inspires(3, 0));
    expect(has('bard', 5)).toStrictEqual(inspires(3, 3));
    expect(has('bard', 1, -1)).toStrictEqual(inspires(1, 0));
  });

  test('of the others are what their tables count', () => {
    const channel = (max: number) => [['channel-divinity', 'action', 'channel-divinity', max, 1]];
    expect(has('cleric', 1)).toStrictEqual([]);
    expect(has('cleric', 2)).toStrictEqual(channel(2));
    const hands = (max: number) => [
      ['lay-on-hands', 'bonus', 'lay-on-hands', max, 0],
      ['cure-poison', 'bonus', 'lay-on-hands', max, 0],
    ];
    expect(has('paladin', 2)).toStrictEqual(hands(10));
    expect(has('paladin', 3)).toStrictEqual([...hands(15), ...channel(2)]);
    expect(has('druid', 1)).toStrictEqual([]);
    expect(has('druid', 2)).toStrictEqual([['wild-shape', 'bonus', 'wild-shape', 2, 1]]);
    expect(has('sorcerer', 1)).toStrictEqual([['innate-sorcery', 'bonus', 'innate-sorcery', 2, 0]]);
    expect(has('wizard', 9)).toStrictEqual([]);
  });

  test('are none that a table does not count', () => {
    const bare = { ...full, classes: full.classes.map((one) => ({ ...one, progression: [] })) };
    const ids = (classId: string) => classFeatures(of(classId, 5), bare, 0).map(({ id }) => id);
    expect(ids('fighter')).toStrictEqual(['action-surge']);
    expect(ids('druid')).toStrictEqual([]);
  });

  test('that two classes give are there once, with the most uses', () => {
    const both = (...classes: [string, number][]) =>
      features(
        makeCharacter({ classes: classes.map(([id, level]) => classLevels(id, level)) }),
      ).filter(([, , counter]) => counter !== 'lay-on-hands');
    const channel = (max: number) => ['channel-divinity', 'action', 'channel-divinity', max, 1];
    expect(both(['paladin', 3], ['cleric', 6])).toStrictEqual([channel(3)]);
    expect(both(['cleric', 6], ['paladin', 3])).toStrictEqual([channel(3)]);
    expect(both(['cleric', 2], ['paladin', 3])).toStrictEqual([channel(2)]);
    expect(both(['rogue', 2], ['monk', 2]).map(([id]) => id)).toStrictEqual([
      'bonus-dash',
      'bonus-disengage',
      'bonus-strike',
      'flurry-of-blows',
      'flurry-strike',
      'patient-defense',
      'step-of-the-wind',
    ]);
  });
});

test('the Divine Spark of a cleric adds its Wisdom and gains dice with its level', () => {
  const rolls = (classId: string, level: number, wisdom = 2) =>
    divineSpark(of(classId, level), full, wisdom);
  expect([1, 2, 6, 7, 12, 13, 17, 18].map((level) => rolls('cleric', level))).toStrictEqual([
    undefined,
    '1d8+2',
    '1d8+2',
    '2d8+2',
    '2d8+2',
    '3d8+2',
    '3d8+2',
    '4d8+2',
  ]);
  expect(rolls('paladin', 9)).toBeUndefined();
});

test('the damage of a rage goes by the level of the barbarian, and nobody else has any', () => {
  const adds = (classId: string, level: number) => rageDamage(of(classId, level), full);
  expect([adds('barbarian', 1), adds('barbarian', 9), adds('fighter', 9)]).toStrictEqual([2, 3, 0]);
});

test('the Sneak Attack goes by the level of the rogue, and nobody else has any', () => {
  const dice = (classId: string, level: number) => sneakAttack(of(classId, level), full);
  expect([dice('rogue', 1), dice('rogue', 5), dice('fighter', 5)]).toStrictEqual([
    '1d6',
    '3d6',
    undefined,
  ]);
});
