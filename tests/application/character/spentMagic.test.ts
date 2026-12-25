import { describe, expect, test } from 'vitest';
import {
  recoveriesLeft,
  recoverMagic,
  type SorceryAsk,
  sorceryLeft,
  useSorcery,
} from '../../../src/application/character/spentMagic';
import type { Character } from '../../../src/domain/character/Character';
import { classLevels, makeCharacter } from '../../domain/character/characterFixtures';
import { sharedProfile } from '../../fakes/fakeProfiles';

const profile = await sharedProfile();
const caster = (
  classId: string,
  level: number,
  spentSlots: Record<string, number> = {},
): Character => makeCharacter({ classes: [classLevels(classId, level)], spentSlots });

describe('recovering magic', () => {
  const back = (character: Character) => {
    const use = recoverMagic(character, profile);
    return use.ok ? [use.character.spentSlots, use.line.amount] : use.code;
  };

  test('gives a wizard its highest slots first, as many levels as half its own rounded up', () => {
    expect(back(caster('wizard', 5, { '1': 4, '2': 1 }))).toStrictEqual([
      { '1': 3, 'wizard-arcane-recovery': 1 },
      3,
    ]);
    expect(back(caster('wizard', 5, { '3': 2, '1': 1 }))).toStrictEqual([
      { '1': 1, '3': 1, 'wizard-arcane-recovery': 1 },
      3,
    ]);
  });

  test('gives back a slot of level 5 and none above', () => {
    expect(back(caster('wizard', 12, { '6': 1, '5': 1 }))).toStrictEqual([
      { '6': 1, 'wizard-arcane-recovery': 1 },
      5,
    ]);
    expect(back(caster('wizard', 12, { '6': 1 }))).toBe('nothing_to_recover');
  });

  test('gives a warlock half its pact slots rounded up, and all of them at level 20', () => {
    expect(back(caster('warlock', 11, { pact: 3 }))).toStrictEqual([
      { pact: 1, 'warlock-magical-cunning': 1 },
      2,
    ]);
    expect(back(caster('warlock', 20, { pact: 4 }))).toStrictEqual([
      { 'warlock-magical-cunning': 1 },
      4,
    ]);
    expect(back(caster('warlock', 1, { pact: 1 }))).toBe('no_recovery');
  });

  test('counts only the pact slots of a warlock that has others', () => {
    const both = makeCharacter({
      classes: [classLevels('wizard', 5), classLevels('warlock', 2)],
      spentSlots: { pact: 2, 'wizard-arcane-recovery': 1 },
    });
    expect(back(both)).toStrictEqual([
      { pact: 1, 'wizard-arcane-recovery': 1, 'warlock-magical-cunning': 1 },
      1,
    ]);
  });

  test('gives a sorcerer half its level in points, rounded down, and no more than it spent', () => {
    expect(back(caster('sorcerer', 5, { 'sorcery-points': 4 }))).toStrictEqual([
      { 'sorcery-points': 2, 'sorcerer-sorcerous-restoration': 1 },
      2,
    ]);
    expect(back(caster('sorcerer', 5, { 'sorcery-points': 1 }))).toStrictEqual([
      { 'sorcerer-sorcerous-restoration': 1 },
      1,
    ]);
  });

  test('is done once between long rests, and only with something spent', () => {
    expect(back(caster('wizard', 5, { '1': 1, 'wizard-arcane-recovery': 1 }))).toBe('no_recovery');
    expect(back(caster('wizard', 5))).toBe('nothing_to_recover');
    expect(back(caster('fighter', 5))).toBe('no_recovery');
  });

  test('uses the feature that has something to give when a character has two', () => {
    const both = makeCharacter({
      classes: [classLevels('wizard', 1), classLevels('warlock', 2)],
      spentSlots: { pact: 1 },
    });
    expect(recoverMagic(both, profile)).toMatchObject({
      character: { spentSlots: { 'warlock-magical-cunning': 1 } },
      line: { of: 'slots', what: 'Astucia mágica', amount: 1 },
    });
    expect(recoveriesLeft(both, profile).map(({ id }) => id)).toStrictEqual([
      'wizard-arcane-recovery',
      'warlock-magical-cunning',
    ]);
  });
});

describe('sorcery points', () => {
  const sorcerer = (level: number, spentSlots: Record<string, number> = {}): Character => ({
    ...caster('sorcerer', level, spentSlots),
    classFeatureChoices: {
      'sorcerer-metamagic': { metamagic: ['subtle-spell', 'quickened-spell'] },
    },
  });
  const use = (character: Character, ask: SorceryAsk) => {
    const done = useSorcery(character, profile, ask);
    if (!done.ok) return done.code;
    expect(done.line.of).toBe('sorcery');
    return [done.character.spentSlots, done.line.what, done.line.amount];
  };

  test('are left as many as were not spent, for a sorcerer from level 2', () => {
    expect(sorceryLeft(sorcerer(5, { 'sorcery-points': 2 }), profile)).toMatchObject({
      points: 5,
      left: 3,
    });
    expect(sorceryLeft(sorcerer(5, { 'sorcery-points': 9 }), profile)?.left).toBe(0);
    expect(sorceryLeft(caster('sorcerer', 1), profile)).toBeNull();
    expect(use(caster('wizard', 5), { makeSlot: 1 })).toBe('no_sorcery');
  });

  test('pay the metamagic that the sorcerer picked, two points the dear ones', () => {
    expect(use(sorcerer(2), { option: 'quickened-spell' })).toStrictEqual([
      { 'sorcery-points': 2 },
      expect.any(String),
      -2,
    ]);
    expect(use(sorcerer(2, { 'sorcery-points': 1 }), { option: 'subtle-spell' })).toStrictEqual([
      { 'sorcery-points': 2 },
      expect.any(String),
      -1,
    ]);
    expect(use(sorcerer(2, { 'sorcery-points': 1 }), { option: 'quickened-spell' })).toBe(
      'not_enough_points',
    );
    expect(use(sorcerer(2), { option: 'twinned-spell' })).toBe('unknown_option');
  });

  test('make again a slot it has spent, of a level it can make', () => {
    expect(use(sorcerer(5, { '3': 2 }), { makeSlot: 3 })).toStrictEqual([
      { '3': 1, 'sorcery-points': 5 },
      'espacio de nivel 3',
      -5,
    ]);
    expect(use(sorcerer(5, { '1': 2 }), { makeSlot: 1 })).toStrictEqual([
      { '1': 1, 'sorcery-points': 2 },
      'espacio de nivel 1',
      -2,
    ]);
    expect(use(sorcerer(5, { '3': 1, 'sorcery-points': 1 }), { makeSlot: 3 })).toBe(
      'not_enough_points',
    );
    expect(use(sorcerer(5), { makeSlot: 1 })).toBe('slot_not_spent');
    expect(use(sorcerer(6, { '3': 1 }), { makeSlot: 4 })).toBe('unknown_option');
  });

  test('come from a slot, as many as its level and no more than there is room for', () => {
    expect(use(sorcerer(5, { 'sorcery-points': 4 }), { burnSlot: 3 })).toStrictEqual([
      { '3': 1, 'sorcery-points': 1 },
      'espacio de nivel 3',
      3,
    ]);
    expect(use(sorcerer(5, { '3': 1, 'sorcery-points': 2 }), { burnSlot: 3 })).toStrictEqual([
      { '3': 2 },
      'espacio de nivel 3',
      2,
    ]);
    expect(use(sorcerer(5), { burnSlot: 1 })).toBe('points_full');
    expect(use(sorcerer(5, { '3': 2, 'sorcery-points': 4 }), { burnSlot: 3 })).toBe(
      'no_slots_left',
    );
    expect(use(sorcerer(5, { 'sorcery-points': 4 }), { burnSlot: 4 })).toBe('no_slots_left');
  });
});
