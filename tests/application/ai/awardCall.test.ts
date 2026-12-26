import { expect, test } from 'vitest';
import { awardOfCall } from '../../../src/application/ai/awardCall';
import type { ToolCall } from '../../../src/application/ai/toolSpec';
import { classLevels, makeCharacter } from '../../domain/character/characterFixtures';
import { sharedProfile } from '../../fakes/fakeProfiles';

const profile = await sharedProfile();
const kaela = makeCharacter({
  coins: { gp: 10 },
  equipment: [{ itemId: 'rope', quantity: 5, equipped: false }],
});
const read = (name: string, args: ToolCall['args']) =>
  awardOfCall({ name, args: { characterId: 'k1', ...args } }, kaela, profile);

test('an item is given or taken one at a time unless the call says how many', () => {
  expect(read('give_item', { itemId: 'rope' })).toMatchObject({ line: { amount: 1 } });
  expect(read('give_item', { itemId: 'rope', quantity: 3 })).toMatchObject({ line: { amount: 3 } });
  expect(read('take_item', { itemId: 'rope', quantity: 2 })).toMatchObject({
    character: { equipment: [{ quantity: 3 }] },
    line: { of: 'item', what: 'Cuerda', amount: -2 },
  });
});

test('an item that is given comes with what the rules ask for all of it', () => {
  expect(read('give_item', { itemId: 'lantern-hooded' })).toMatchObject({ price: '5 gp' });
  expect(read('give_item', { itemId: 'lantern-hooded', quantity: 3 })).toMatchObject({
    price: '15 gp',
  });
  expect(read('give_item', { itemId: 'arrows', quantity: 40 })).toMatchObject({ price: '2 gp' });
  expect(read('give_item', { name: 'Llave' })).not.toHaveProperty('price');
  expect(read('take_item', { itemId: 'rope' })).not.toHaveProperty('price');
});

test('an item that is not sold comes with no price', () => {
  const free = {
    ...profile,
    items: profile.items.map((item) => (item.id === 'rope' ? { ...item, cost: null } : item)),
  };
  const call = { name: 'give_item', args: { characterId: 'k1', itemId: 'rope' } };
  expect(awardOfCall(call, kaela, free)).toMatchObject({ ok: true });
  expect(awardOfCall(call, kaela, free)).not.toHaveProperty('price');
});

test('a thing of the story goes by its name', () => {
  expect(read('give_item', { name: ' Llave ' })).toMatchObject({
    character: { keepsakes: [{ name: 'Llave', quantity: 1 }] },
    line: { of: 'item', what: 'Llave', amount: 1 },
  });
});

test('coins are paid with a negative amount', () => {
  expect(read('change_coins', { currency: 'gp', amount: -4 })).toMatchObject({
    character: { coins: { gp: 6 } },
    line: { of: 'coins', what: 'po', amount: -4 },
  });
});

test('a spell of the sheet spends a slot, of the level asked for', () => {
  const cleric = makeCharacter({
    classes: [classLevels('wizard', 3)],
    spells: {
      byClass: { wizard: { cantripIds: [], preparedIds: ['shield'], spellbookIds: [] } },
      bonusCantripIds: {},
    },
  });
  const cast = (args: ToolCall['args']) =>
    awardOfCall({ name: 'cast_spell', args }, cleric, profile);
  expect(cast({ spellId: 'shield' })).toMatchObject({ line: { of: 'spell', amount: 1 } });
  expect(cast({ spellId: 'shield', level: 2 })).toMatchObject({ line: { amount: 2 } });
  expect(cast({ spellId: 'blur' })).toStrictEqual({
    ok: false,
    code: 'spell_not_ready',
    detail: expect.stringContaining('its sheet lists as ready'),
  });
});

test('a spell that harms is not cast before the combat, and the model is told to open it', () => {
  const wizard = makeCharacter({
    classes: [classLevels('wizard', 3)],
    spells: {
      byClass: { wizard: { cantripIds: [], preparedIds: ['magic-missile'], spellbookIds: [] } },
      bonusCantripIds: {},
    },
  });
  const cast = { name: 'cast_spell', args: { spellId: 'magic-missile' } };
  expect(awardOfCall(cast, wizard, profile, true)).toStrictEqual({
    ok: false,
    code: 'combat_first',
    detail: expect.stringContaining('start_combat'),
  });
  expect(awardOfCall(cast, wizard, profile)).toMatchObject({ ok: true });
});

test('says why it cannot be, for the model to tell it', () => {
  expect(read('change_coins', { currency: 'gp', amount: 0 })).toStrictEqual({
    ok: false,
    code: 'no_change',
    detail: 'the amount cannot be zero',
  });
  const refusals = [
    read('change_coins', { currency: 'gp', amount: -40 }),
    read('take_item', { name: 'Llave' }),
    read('give_item', { itemId: 'bronze-key' }),
    read('give_item', { itemId: 'rope', quantity: 9999 }),
  ];
  expect(refusals).toMatchObject([
    { code: 'not_enough_coins', detail: expect.stringContaining('not enough coins') },
    { code: 'not_carried', detail: expect.stringContaining('does not carry') },
    { code: 'unknown_id', detail: expect.stringContaining('send the lowercase English name') },
    { code: 'bag_full', detail: expect.stringContaining('cannot carry any more') },
  ]);
});

test('a sorcerer uses its points for the one thing the call names, and magic comes back to it', () => {
  const sorcerer = makeCharacter({
    classes: [classLevels('sorcerer', 5)],
    classFeatureChoices: {
      'sorcerer-metamagic': { metamagic: ['subtle-spell', 'quickened-spell'] },
    },
    spentSlots: { '1': 1, 'sorcery-points': 3 },
  });
  const use = (name: string, args: ToolCall['args'] = {}) =>
    awardOfCall({ name, args: { characterId: 'k1', ...args } }, sorcerer, profile);
  expect(use('use_sorcery_points', { metamagic: 'subtle-spell' })).toMatchObject({
    line: { of: 'sorcery', amount: -1 },
  });
  expect(use('use_sorcery_points', { makeSlot: 1 })).toMatchObject({ line: { amount: -2 } });
  expect(use('use_sorcery_points', { burnSlot: 2 })).toMatchObject({ line: { amount: 2 } });
  expect(use('recover_magic')).toMatchObject({ line: { of: 'slots', amount: 2 } });
  expect(use('use_sorcery_points', { metamagic: 'careful-spell' })).toStrictEqual({
    ok: false,
    code: 'unknown_option',
    detail: expect.stringContaining('metamagic its sheet lists'),
  });
  expect(read('recover_magic', {})).toMatchObject({
    code: 'no_recovery',
    detail: expect.stringContaining('gives no magic back'),
  });
});
