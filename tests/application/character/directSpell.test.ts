import { describe, expect, test } from 'vitest';
import { directSpell, directSpells } from '../../../src/application/character/directSpell';
import { withMetamagic } from '../../../src/application/character/metamagic';
import type { Character } from '../../../src/domain/character/Character';
import type { DirectSpell } from '../../../src/domain/character/DirectSpell';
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

  test('says how far its dice and its leaps go', () => {
    const wise = { baseAbilityScores: abilityScores(10, 10, 10, 10, 10, 16) };
    const spells = { cantrips: ['sorcerous-burst'], prepared: ['chromatic-orb'] };
    const sorcerer = caster('sorcerer', 5, spells, wise);
    expect(direct(sorcerer, 'sorcerous-burst')).toMatchObject({ spell: { explodes: 3 } });
    expect(direct(sorcerer, 'sorcerous-burst')).not.toHaveProperty('spell.leaps');
    expect(direct(sorcerer, 'chromatic-orb', 2)).toMatchObject({ spell: { leaps: 2 } });
    expect(direct(sorcerer, 'chromatic-orb')).not.toHaveProperty('spell.explodes');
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
    const clad = { equipment: [worn('plate-armor')] };
    expect(codeOf(wizard(5, clad), 'fireball')).toBe('armor_blocks');
    expect(codeOf(wizard(5, clad), 'fire-bolt')).toBe('armor_blocks');
    expect(codeOf(wizard(5, { spentSlots: { '3': 2 } }), 'fireball')).toBe('no_slots_left');
  });
});

describe('a spell cast with a metamagic', () => {
  /** Of level 5, with 5 points and a modifier of 0 or 3. */
  const sorcerer = (options: string[], over: Partial<Character> = {}) =>
    caster(
      'sorcerer',
      5,
      { cantrips: ['fire-bolt', 'shocking-grasp'], prepared: ['fireball', 'burning-hands'] },
      { classFeatureChoices: { 'sorcerer-metamagic': { metamagic: options } }, ...over },
    );
  const all = ['careful', 'distant', 'heightened', 'quickened', 'subtle', 'empowered'].map(
    (name) => `${name}-spell`,
  );
  const cast = (metamagic: string, spellId = 'fireball', character = sorcerer(all)) =>
    directSpell(character, profile, { spellId, metamagic });

  test('is what it was, changed as the metamagic says, and takes its points', () => {
    const wise = { baseAbilityScores: abilityScores(10, 10, 10, 10, 10, 16) };
    expect(cast('careful-spell')).toMatchObject({
      spell: { spares: 1, sorceryPoints: { name: 'Conjuro cuidadoso', cost: 1, was: 0 } },
    });
    expect(cast('careful-spell', 'fireball', sorcerer(all, wise))).toMatchObject({
      spell: { spares: 3 },
    });
    expect(cast('distant-spell')).toMatchObject({ spell: { effect: { rangeFeet: 300 } } });
    expect(cast('distant-spell', 'shocking-grasp')).toMatchObject({
      spell: { effect: { rangeFeet: 30 } },
    });
    expect(cast('heightened-spell')).toMatchObject({
      spell: { heightened: true, sorceryPoints: { cost: 2 } },
    });
    expect(cast('quickened-spell', 'fire-bolt')).toMatchObject({ spell: { economy: 'bonus' } });
    const spent = sorcerer(all, { spentSlots: { 'sorcery-points': 4 } });
    expect(cast('subtle-spell', 'fireball', spent)).toMatchObject({
      spell: { economy: 'action', sorceryPoints: { cost: 1, was: 4 } },
    });
  });

  test('is refused when it changes nothing, or is not the sorcerer who may pay for it', () => {
    const codes = (...of: Parameters<typeof cast>) => {
      const read = cast(...of);
      return read.ok ? null : read.code;
    };
    expect(codes('careful-spell', 'fire-bolt')).toBe('no_metamagic');
    expect(codes('heightened-spell', 'fire-bolt')).toBe('no_metamagic');
    expect(codes('distant-spell', 'burning-hands')).toBe('no_metamagic');
    expect(codes('quickened-spell', 'fireball', sorcerer(['subtle-spell']))).toBe('no_metamagic');
    const poor = sorcerer(all, { spentSlots: { 'sorcery-points': 4 } });
    expect(codes('quickened-spell', 'fireball', poor)).toBe('no_metamagic');
    expect(codes('subtle-spell', 'fireball', wizard(5))).toBe('no_metamagic');
    // The game master plays this one.
    expect(codes('empowered-spell')).toBe('not_direct');
  });

  test('is quickened only when it takes the action', () => {
    const read = cast('subtle-spell', 'fire-bolt');
    const plain = (read as { spell: DirectSpell }).spell;
    const quickened = (economy: DirectSpell['economy']) =>
      withMetamagic(sorcerer(all), profile, { ...plain, economy }, 'quickened-spell');
    expect(quickened('action')).toMatchObject({ ok: true, spell: { economy: 'bonus' } });
    expect(quickened('bonus')).toStrictEqual({ ok: false, code: 'no_metamagic' });
  });

  test('is not for the spells of another class', () => {
    const none = { cantripIds: [], preparedIds: [], spellbookIds: [] };
    const both = sorcerer(['subtle-spell'], {
      classes: [classLevels('sorcerer', 5), classLevels('wizard', 1)],
      spells: {
        byClass: { sorcerer: none, wizard: { ...none, cantripIds: ['fire-bolt'] } },
        bonusCantripIds: {},
      },
    });
    expect(cast('subtle-spell', 'fire-bolt', both)).toMatchObject({ code: 'no_metamagic' });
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

  test('does half with a miss, whoever casts it, when its text says so', () => {
    const own = caster('wizard', 3, { prepared: ['acid-arrow', 'scorching-ray'] });
    expect(spellOf(own, 'acid-arrow')).toMatchObject({ halfOnMiss: true, later: '2d4' });
    expect(spellOf(own, 'scorching-ray')).not.toHaveProperty('halfOnMiss');
  });

  test('takes the action to hurl a flame lit before', () => {
    const druid = caster('druid', 5, { cantrips: ['produce-flame'] });
    expect(spellOf(druid, 'produce-flame')).toMatchObject({ economy: 'action', dice: '2d8' });
  });

  test('is a reaction when its text says so', () => {
    const warlock = caster('warlock', 3, { prepared: ['hellish-rebuke'] });
    expect(spellOf(warlock, 'hellish-rebuke')).toMatchObject({ economy: 'reaction', dice: '3d10' });
  });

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
  expect(ids(caster('sorcerer', 5, { cantrips: ['fire-bolt'] }))).toStrictEqual(['fire-bolt']);
});
