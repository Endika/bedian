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
