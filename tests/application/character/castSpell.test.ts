import { describe, expect, test } from 'vitest';
import {
  castChoices,
  castSpell,
  diceAt,
  freeSpellsLeft,
  isHarmful,
  readySpells,
} from '../../../src/application/character/castSpell';
import type { Character } from '../../../src/domain/character/Character';
import type { Spell } from '../../../src/domain/rules/RuleProfile';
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

describe('a spell that harms', () => {
  const harms = (id: string) => isHarmful(profile.spells.find((one) => one.id === id) as Spell);

  test.each(['fireball', 'scorching-ray', 'spirit-guardians', 'magic-missile', 'hex'])(
    'is %s, whose dice are for a target or for whoever fails',
    (id) => {
      expect(harms(id)).toBe(true);
    },
  );

  test.each(['cure-wounds', 'bless', 'shield', 'hold-person', 'polymorph'])(
    'is not %s, with no dice of damage',
    (id) => {
      expect(harms(id)).toBe(false);
    },
  );

  test.each(['teleport', 'dimension-door', 'mirror-image', 'dream', 'glyph-of-warding'])(
    'is not %s, which takes long or only says what may go wrong',
    (id) => {
      expect(harms(id)).toBe(false);
    },
  );

  test('is one with dice and a save only when they are of damage', () => {
    const spell = (description: string, castingTime = 'Acción') => ({ description, castingTime });
    expect(isHarmful(spell('Haz una tirada de salvación. Tira 1d6.'))).toBe(false);
    expect(isHarmful(spell('Haz una tirada de salvación o sufre daño.'))).toBe(false);
    expect(isHarmful(spell('Haz una tirada de salvación o sufre 1d6 de daño.'))).toBe(true);
    expect(isHarmful(spell('Haz una tirada de salvación o sufre 1d6 de daño.', '1 hora'))).toBe(
      false,
    );
  });
});

describe('the dice of a spell', () => {
  const at = (id: string, level: number) =>
    diceAt(profile.spells.find((one) => one.id === id) as Spell, level);

  test.each([
    [1, '1d8'],
    [4, '1d8'],
    [5, '2d8'],
    [10, '2d8'],
    [11, '3d8'],
    [17, '4d8'],
    [20, '4d8'],
  ])('of a cantrip at level %i are %s', (level, dice) => {
    expect(at('sacred-flame', level)).toStrictEqual([dice]);
  });

  test('do not grow for a cantrip whose text does not say it, nor for a spell of a slot', () => {
    expect(at('guidance', 20)).toStrictEqual(['1d4']);
    expect(at('eldritch-blast', 20)).toStrictEqual(['1d10']);
    expect(at('fireball', 20)).toStrictEqual(['8d6']);
    const slotted = { level: 1, description: 'Sufre 1d6.', higherLevel: 'Nivel 5 (2d6).' } as const;
    expect(diceAt(slotted, 20)).toStrictEqual(['1d6']);
  });

  test('are not those that a cantrip only adds to the blow of a weapon', () => {
    expect(at('true-strike', 5)).toStrictEqual([]);
  });
});

describe('casting a spell', () => {
  test('waits for the combat when it harms and foes stand in sight, and any other does not', () => {
    const caster = wizard({
      spells: {
        byClass: {
          wizard: { cantripIds: [], preparedIds: ['magic-missile', 'shield'], spellbookIds: [] },
        },
        bonusCantripIds: {},
      },
    });
    const early = (spellId: string) => castSpell(caster, profile, { spellId, beforeCombat: true });
    expect(early('magic-missile')).toStrictEqual({ ok: false, code: 'combat_first' });
    expect(early('shield')).toMatchObject({ ok: true });
  });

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

  test('says what is kept with concentration, at the level it was cast', () => {
    const blur = wizard({
      spells: {
        byClass: { wizard: { cantripIds: [], preparedIds: ['blur', 'shield'], spellbookIds: [] } },
        bonusCantripIds: {},
      },
    });
    expect(cast(blur, 'blur')).toMatchObject({ concentrates: { spellId: 'blur', level: 2 } });
    expect(cast(blur, 'shield')).not.toHaveProperty('concentrates');
    const ranger = makeCharacter({ classes: [classLevels('ranger', 1)] });
    const mark = { concentrates: { spellId: 'hunters-mark', level: 1 } };
    expect(cast(ranger, 'hunters-mark')).toMatchObject({ line: { of: 'free-spell' }, ...mark });
  });

  test('takes no slot while the class gives it free, and then one', () => {
    const paladin = (spentSlots = {}) =>
      makeCharacter({ classes: [classLevels('paladin', 2)], spentSlots });
    const free = { of: 'free-spell', what: 'Castigo divino', amount: 1 };
    expect(cast(paladin({ '1': 2 }), 'divine-smite')).toMatchObject({
      ok: true,
      character: { spentSlots: { '1': 2, 'free-divine-smite': 1 } },
      line: free,
    });
    expect(cast(paladin({ 'free-divine-smite': 1 }), 'divine-smite')).toMatchObject({
      character: { spentSlots: { '1': 1, 'free-divine-smite': 1 } },
      line: { of: 'spell', amount: 1 },
    });
  });

  test('takes a slot for a free spell that is asked for at a higher level', () => {
    const paladin = makeCharacter({ classes: [classLevels('paladin', 5)] });
    expect(cast(paladin, 'divine-smite', 2)).toMatchObject({
      character: { spentSlots: { '2': 1 } },
      line: { of: 'spell', amount: 2 },
    });
  });

  test('spends nothing of one that an invocation casts at will', () => {
    const warlock = makeCharacter({
      classes: [classLevels('warlock', 1)],
      classFeatureChoices: {
        'warlock-eldritch-invocations': { invocations: ['armor-of-shadows'] },
      },
    });
    const done = cast(warlock, 'mage-armor');
    expect(done).toStrictEqual({
      ok: true,
      character: warlock,
      line: { of: 'free-spell', what: 'Armadura de mago', amount: 1 },
    });
  });

  test('takes, among the ones that are free, the one that is cast', () => {
    const { spentSlots: _, ...unspent } = makeCharacter({
      classes: [classLevels('paladin', 5), classLevels('ranger', 1)],
    });
    expect(cast(unspent, 'hunters-mark')).toMatchObject({
      ok: true,
      character: { spentSlots: { 'free-hunters-mark': 1 } },
    });
    const smitten = { ...unspent, spentSlots: { 'free-divine-smite': 1 } };
    expect(cast(smitten, 'hunters-mark')).toMatchObject({
      character: { spentSlots: { 'free-divine-smite': 1, 'free-hunters-mark': 1 } },
    });
    expect(cast(unspent, 'divine-smite')).toMatchObject({
      ok: true,
      character: { spentSlots: { 'free-divine-smite': 1 } },
    });
  });

  test('keeps up a cantrip that needs concentration, and spends nothing', () => {
    const guide = wizard({
      spells: {
        byClass: { wizard: { cantripIds: ['guidance'], preparedIds: [], spellbookIds: [] } },
        bonusCantripIds: {},
      },
    });
    expect(cast(guide, 'guidance', 3)).toStrictEqual({
      ok: true,
      character: guide,
      line: { of: 'free-spell', what: 'Guía', amount: 1 },
      concentrates: { spellId: 'guidance', level: 0 },
    });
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

describe('the ways to cast a spell now', () => {
  const ways = (character: Character, id = 'magic-missile') =>
    castChoices(character, profile).get(id);

  test('are the levels that have a slot left, from its own up, each told once', () => {
    expect(ways(wizard())).toStrictEqual([
      { level: 1, slot: true },
      { level: 2, slot: true },
    ]);
    expect(ways(wizard({ spentSlots: { '1': 4 } }))).toStrictEqual([{ level: 2, slot: true }]);
    expect(ways(wizard({ spentSlots: { '1': 4, '2': 2 } }))).toStrictEqual([]);
    const both = wizard({ classes: [classLevels('wizard', 1), classLevels('warlock', 3)] });
    expect(ways(both)).toStrictEqual([
      { level: 1, slot: true },
      { level: 2, slot: true },
    ]);
  });

  test('go from the lowest up when only the slots of a pact are left for it', () => {
    const both = wizard({
      classes: [classLevels('wizard', 3), classLevels('warlock', 1)],
      spentSlots: { '1': 4 },
    });
    expect(ways(both)).toStrictEqual([
      { level: 1, slot: true },
      { level: 2, slot: true },
    ]);
  });

  test('leave out the levels below its own', () => {
    const web = wizard({
      spells: {
        byClass: { wizard: { cantripIds: [], preparedIds: ['web'], spellbookIds: [] } },
        bonusCantripIds: {},
      },
    });
    expect(ways(web, 'web')).toStrictEqual([{ level: 2, slot: true }]);
  });

  test('are none for a cantrip, but the one of a cantrip that is kept up', () => {
    const guide = wizard({
      spells: {
        byClass: { wizard: { cantripIds: ['guidance'], preparedIds: [], spellbookIds: [] } },
        bonusCantripIds: {},
      },
    });
    expect(ways(guide, 'guidance')).toStrictEqual([{ level: 0, slot: false }]);
    expect(ways(wizard(), 'fire-bolt')).toStrictEqual([]);
  });

  test('begin with no slot while it can be cast without one', () => {
    const ranger = makeCharacter({ classes: [classLevels('ranger', 1)] });
    const most = freeSpellsLeft(ranger, profile)[0]?.left as number;
    expect(ways(ranger, 'hunters-mark')).toStrictEqual([{ level: 1, slot: false }]);
    const spent = { ...ranger, spentSlots: { 'free-hunters-mark': most } };
    expect(ways(spent, 'hunters-mark')).toStrictEqual([{ level: 1, slot: true }]);
    const paladin = makeCharacter({ classes: [classLevels('paladin', 5)] });
    expect(ways(paladin, 'divine-smite')).toStrictEqual([
      { level: 1, slot: false },
      { level: 2, slot: true },
    ]);
  });

  test('are none in armor that stops it, nor for a spell that is not ready', () => {
    expect(ways(wizard({ equipment: [worn('plate-armor')] }))).toBeUndefined();
    expect(ways(wizard(), 'shield')).toBeUndefined();
  });
});
