import { describe, expect, test } from 'vitest';
import { castSpell, readySpells } from '../../../src/application/character/castSpell';
import type { Character } from '../../../src/domain/character/Character';
import { classLevels, makeCharacter, worn } from '../../domain/character/characterFixtures';
import { sharedProfile } from '../../fakes/fakeProfiles';

const profile = await sharedProfile();
const wizard = (overrides: Partial<Character> = {}): Character =>
  makeCharacter({
    classes: [classLevels('wizard', 3)],
    spells: {
      byClass: {
        wizard: {
          cantripIds: ['fire-bolt'],
          preparedIds: ['magic-missile'],
          spellbookIds: ['shield'],
        },
      },
      bonusCantripIds: {},
    },
    ...overrides,
  });
const cast = (character: Character, spellId = 'magic-missile', level?: number) =>
  castSpell(character, profile, { spellId, level });

test('a character has ready its cantrips and what it prepared, not the rest of its book', () => {
  expect(readySpells(wizard(), profile).map(({ id }) => id)).toStrictEqual([
    'fire-bolt',
    'magic-missile',
  ]);
});

describe('casting a spell', () => {
  test('spends the lowest slot that serves and tells it', () => {
    expect(cast(wizard({ spentSlots: { '1': 1 } }))).toMatchObject({
      ok: true,
      character: { spentSlots: { '1': 2 } },
      line: { of: 'spell', what: 'Proyectil mágico', amount: 1 },
    });
  });

  test('takes a higher one when it is asked for or the lower are gone', () => {
    const higher = { character: { spentSlots: { '2': 1 } }, line: { amount: 2 } };
    expect(cast(wizard(), 'magic-missile', 2)).toMatchObject(higher);
    expect(cast(wizard({ spentSlots: { '1': 4 } }))).toMatchObject({ line: { amount: 2 } });
  });

  test('never takes one below the level of the spell', () => {
    const blur = wizard({
      spells: {
        byClass: { wizard: { cantripIds: [], preparedIds: ['blur'], spellbookIds: [] } },
        bonusCantripIds: {},
      },
    });
    expect(cast(blur, 'blur', 1)).toMatchObject({ line: { amount: 2 } });
  });

  test('is refused without the spell, without a slot, in armor that stops it, and needs none for a cantrip', () => {
    const code = (...of: Parameters<typeof cast>) => {
      const done = cast(...of);
      return done.ok ? null : done.code;
    };
    expect(code(wizard(), 'shield')).toBe('spell_not_ready');
    expect(code(wizard(), 'fire-bolt')).toBe('no_slot_needed');
    expect(code(wizard({ spentSlots: { '1': 4, '2': 2 } }))).toBe('no_slots_left');
    expect(code(wizard(), 'magic-missile', 3)).toBe('no_slots_left');
    expect(code(wizard({ equipment: [worn('plate-armor')] }))).toBe('armor_blocks');
  });
});
