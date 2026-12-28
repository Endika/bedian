import { describe, expect, test } from 'vitest';
import { directSpell, directSpells } from '../../../src/application/character/directSpell';
import type { Character } from '../../../src/domain/character/Character';
import {
  abilityScores,
  classLevels,
  makeCharacter,
  worn,
} from '../../domain/character/characterFixtures';
import { sharedProfile } from '../../fakes/fakeProfiles';

const profile = await sharedProfile();

/** Intelligence 16 and Wisdom 14, whatever the class. */
const caster = (
  classId: string,
  level: number,
  { cantrips = [], prepared = [] }: { cantrips?: string[]; prepared?: string[] },
  overrides: Partial<Character> = {},
): Character =>
  makeCharacter({
    classes: [classLevels(classId, level)],
    baseAbilityScores: abilityScores(10, 10, 10, 16, 14, 10),
    spells: {
      byClass: { [classId]: { cantripIds: cantrips, preparedIds: prepared, spellbookIds: [] } },
      bonusCantripIds: {},
    },
    ...overrides,
  });

const wizard = (level: number, overrides: Partial<Character> = {}) =>
  caster('wizard', level, { cantrips: ['fire-bolt'], prepared: ['fireball', 'shield'] }, overrides);

const direct = (character: Character, spellId: string, level?: number) =>
  directSpell(character, profile, { spellId, level });

const codeOf = (...of: Parameters<typeof direct>) => {
  const read = direct(...of);
  return read.ok ? null : read.code;
};

describe('a spell as a character casts it', () => {
  test('takes the lowest slot that serves, with the numbers of its caster', () => {
    const fireball = profile.spells.find(({ id }) => id === 'fireball');
    expect(direct(wizard(5, { spentSlots: { '3': 1 } }), 'fireball')).toStrictEqual({
      ok: true,
      spell: {
        id: 'fireball',
        name: 'Bola de fuego',
        economy: 'action',
        effect: fireball?.effect,
        dice: '8d6',
        targets: 1,
        attackBonus: 6,
        saveDc: 14,
        modifier: 3,
        line: { of: 'spell', what: 'Bola de fuego', amount: 3 },
        slot: { key: '3', was: 1 },
      },
    });
  });

  test('is stronger with a higher slot', () => {
    expect(direct(wizard(7), 'fireball', 4)).toMatchObject({
      spell: { dice: '9d6', line: { amount: 4 }, slot: { key: '4', was: 0 } },
    });
  });

  test('takes nothing for a cantrip, that grows with its caster', () => {
    const read = direct(wizard(5), 'fire-bolt', 3);
    expect(read).toMatchObject({ ok: true, spell: { dice: '2d10' } });
    expect(read).not.toHaveProperty('spell.line');
    expect(read).not.toHaveProperty('spell.slot');
    const both = wizard(1, { classes: [classLevels('wizard', 1), classLevels('fighter', 4)] });
    expect(direct(both, 'fire-bolt')).toMatchObject({ spell: { dice: '2d10' } });
  });

  test('says what it is kept up with, and nothing for one that is over at once', () => {
    const druid = caster('druid', 5, { prepared: ['moonbeam'] });
    expect(direct(druid, 'moonbeam', 3)).toMatchObject({
      spell: { dice: '3d10', concentrates: { spellId: 'moonbeam', level: 3 } },
    });
  });

  test('is done again with no slot while it is kept up, as strong as it was cast', () => {
    const cleric = caster('cleric', 5, { prepared: ['spiritual-weapon', 'cure-wounds'] });
    const again = (spellId: string, keptAt?: number) =>
      directSpell(cleric, profile, { spellId, keptAt });
    expect(again('spiritual-weapon')).toMatchObject({
      spell: { economy: 'bonus', dice: '1d8+2', slot: { key: '2' } },
    });
    const druid = caster(
      'druid',
      5,
      { prepared: ['moonbeam'] },
      { spentSlots: { '2': 3, '3': 2 } },
    );
    const moved = directSpell(druid, profile, { spellId: 'moonbeam', level: 2, keptAt: 3 });
    expect(moved).toMatchObject({
      spell: {
        repeats: true,
        economy: 'action',
        dice: '3d10',
        concentrates: { spellId: 'moonbeam', level: 3 },
      },
    });
    expect(moved).not.toHaveProperty('spell.slot');
    expect(moved).not.toHaveProperty('spell.line');
    expect(again('spiritual-weapon', 3)).toMatchObject({
      spell: { economy: 'bonus', dice: '2d8+2' },
    });
    // Only what may be done again is.
    expect(again('cure-wounds', 1)).toMatchObject({ spell: { slot: { key: '1' } } });
    expect(again('cure-wounds', 1)).not.toHaveProperty('spell.repeats');
    expect(again('cure-wounds')).not.toHaveProperty('spell.repeats');
  });

  test('takes a bonus action for one that comes right after a blow', () => {
    const paladin = caster('paladin', 5, { prepared: ['shining-smite'] });
    expect(direct(paladin, 'shining-smite')).toMatchObject({
      spell: {
        economy: 'bonus',
        dice: '2d6',
        concentrates: { spellId: 'shining-smite', level: 2 },
      },
    });
  });

  test('is of a sorcerer only when it casts it as one', () => {
    const sorcerer = caster('sorcerer', 1, { cantrips: ['fire-bolt'] });
    expect(direct(sorcerer, 'fire-bolt')).toMatchObject({ spell: { ofSorcerer: true } });
    expect(direct(wizard(1), 'fire-bolt')).not.toHaveProperty('spell.ofSorcerer');
  });

  test('takes the action of the blade, not the one that lit it', () => {
    const druid = caster('druid', 5, { prepared: ['flame-blade'] });
    expect(direct(druid, 'flame-blade')).toMatchObject({ spell: { economy: 'bonus' } });
    expect(directSpell(druid, profile, { spellId: 'flame-blade', keptAt: 2 })).toMatchObject({
      spell: { economy: 'action', dice: '3d6+2' },
    });
  });

  test('takes a bonus action when its time says so', () => {
    const cleric = caster('cleric', 1, { prepared: ['healing-word'] });
    expect(direct(cleric, 'healing-word')).toMatchObject({
      spell: { economy: 'bonus', modifier: 2, dice: '2d4' },
    });
  });

  test('uses the best of the classes that have it ready, in whatever order it took them', () => {
    const cures = { cantripIds: [], preparedIds: ['cure-wounds'], spellbookIds: [] };
    const none = { cantripIds: [], preparedIds: [], spellbookIds: [] };
    const both = (order: string[], byClass: Character['spells']['byClass']) =>
      caster(
        'cleric',
        1,
        {},
        {
          classes: order.map((id) => classLevels(id, 1)),
          spells: { byClass, bonusCantripIds: {} },
        },
      );
    for (const order of [
      ['cleric', 'bard'],
      ['bard', 'cleric'],
    ]) {
      expect(direct(both(order, { bard: cures, cleric: cures }), 'cure-wounds')).toMatchObject({
        spell: { modifier: 2 },
      });
      expect(direct(both(order, { bard: cures, cleric: none }), 'cure-wounds')).toMatchObject({
        spell: { modifier: 0 },
      });
    }
  });

  test('is not rolled for a species that has not picked the ability of its magic', () => {
    const tiefling = (ability: Character['speciesSpellcastingAbility']) =>
      makeCharacter({
        speciesId: 'tiefling',
        speciesChoices: { 'fiendish-legacy': 'fiendish-legacy-infernal' },
        speciesSpellcastingAbility: ability,
      });
    expect(codeOf(tiefling(null), 'fire-bolt')).toBe('not_direct');
    expect(codeOf(tiefling('cha'), 'fire-bolt')).toBeNull();
  });

  test('is refused when it is not ready, not known to roll, changed, blocked or out of slots', () => {
    expect(codeOf(wizard(5), 'lightning-bolt')).toBe('spell_not_ready');
    expect(codeOf(wizard(5), 'shield')).toBe('not_direct');
    const sorcerer = caster('sorcerer', 5, { prepared: ['fireball'] });
    expect(codeOf(sorcerer, 'fireball')).toBe('not_direct');
    const clad = { equipment: [worn('plate-armor')] };
    expect(codeOf(wizard(5, clad), 'fireball')).toBe('armor_blocks');
    expect(codeOf(wizard(5, clad), 'fire-bolt')).toBe('armor_blocks');
    expect(codeOf(wizard(5, { spentSlots: { '3': 2 } }), 'fireball')).toBe('no_slots_left');
  });
});

describe('what the features of its caster add', () => {
  const evoker = (level: number, prepared: string[] = []) =>
    caster(
      'wizard',
      level,
      { cantrips: ['fire-bolt', 'acid-splash'], prepared: ['fireball', ...prepared] },
      { classes: [classLevels('wizard', level, { subclassId: 'evoker' })] },
    );
  const life = (level: number, spentSlots: Character['spentSlots'] = {}) =>
    caster(
      'cleric',
      level,
      { prepared: ['cure-wounds'] },
      { classes: [classLevels('cleric', level, { subclassId: 'life-domain' })], spentSlots },
    );
  const spellOf = (...of: Parameters<typeof direct>) => {
    const read = direct(...of);
    return read.ok ? read.spell : null;
  };

  test('an evoker halves the cantrips that are saved, and no spell of anybody else', () => {
    const halved = { effect: { halfOnSuccess: true } };
    expect(spellOf(evoker(3), 'acid-splash')).toMatchObject(halved);
    expect(spellOf(wizard(3), 'fire-bolt')).not.toHaveProperty('effect.halfOnSuccess');
    expect(spellOf(evoker(3), 'fire-bolt')).not.toHaveProperty('effect.halfOnSuccess');
    const cleric = caster('cleric', 3, { cantrips: ['sacred-flame'] });
    expect(spellOf(cleric, 'sacred-flame')).toMatchObject({ effect: { halfOnSuccess: false } });
  });

  test('an evoker spares friends, harms who escapes and hits harder once', () => {
    expect(spellOf(evoker(9), 'fireball', 4)).toMatchObject({ dice: '9d6', spares: 5 });
    expect(spellOf(evoker(10), 'fireball')).toMatchObject({ dice: '8d6+3', spares: 4 });
    expect(spellOf(evoker(10), 'fireball')).not.toHaveProperty('once');
    expect(spellOf(evoker(10, ['magic-missile']), 'magic-missile')).toMatchObject({
      dice: '1d4+1',
      once: 3,
    });
    expect(spellOf(evoker(6, ['magic-missile']), 'magic-missile')).not.toHaveProperty('once');
    expect(spellOf(evoker(3), 'fire-bolt')).toMatchObject({ halfOnMiss: true });
    expect(spellOf(evoker(3), 'fire-bolt')).not.toHaveProperty('spares');
    const splash = spellOf(evoker(3), 'acid-splash');
    expect(splash).toMatchObject({ effect: { halfOnSuccess: true } });
    expect(splash).not.toHaveProperty('halfOnMiss');
    expect(spellOf(wizard(5), 'fire-bolt')).not.toHaveProperty('halfOnMiss');
  });

  test('a warlock adds its Charisma to each ray and reaches further', () => {
    const warlock = caster(
      'warlock',
      5,
      { cantrips: ['eldritch-blast'] },
      {
        baseAbilityScores: abilityScores(10, 10, 10, 10, 10, 16),
        classFeatureChoices: {
          'warlock-eldritch-invocations': { invocations: ['agonizing-blast', 'eldritch-spear'] },
        },
      },
    );
    expect(spellOf(warlock, 'eldritch-blast')).toMatchObject({
      dice: '1d10+3',
      targets: 2,
      effect: { rangeFeet: 270 },
    });
  });

  test('a cleric of life heals more with a slot, itself too, and at last the most', () => {
    expect(spellOf(life(3), 'cure-wounds', 2)).toMatchObject({ dice: '4d8+4' });
    expect(spellOf(life(3), 'cure-wounds', 2)).not.toHaveProperty('healsCaster');
    expect(spellOf(life(6), 'cure-wounds')).toMatchObject({ dice: '2d8+3', healsCaster: 3 });
    expect(spellOf(life(17), 'cure-wounds')).toMatchObject({ dice: '19', healsCaster: 3 });
    expect(spellOf(life(17), 'cure-wounds')).not.toHaveProperty('once');
  });
});

test('the spells cast whole are those ready with an effect that no feature changes', () => {
  const ids = (character: Character) => directSpells(character, profile).map(({ id }) => id);
  expect(ids(wizard(5))).toStrictEqual(['fire-bolt', 'fireball']);
  expect(ids(caster('sorcerer', 5, { cantrips: ['fire-bolt'] }))).toStrictEqual([]);
});
