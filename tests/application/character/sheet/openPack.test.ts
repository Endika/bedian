import { describe, expect, test } from 'vitest';
import { MAX_STACK } from '../../../../src/application/character/sheet/edits';
import {
  openingMessage,
  openPack,
  type PackOpening,
} from '../../../../src/application/character/sheet/openPack';
import type { EquipmentEntry } from '../../../../src/domain/character/Character';
import type { Item, RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { fighterAt } from '../../../domain/character/levelUpFixtures';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const real = await sharedProfile();

const item = (id: string, name: string, contents?: Item['contents']): Item => ({
  id,
  name,
  categories: [],
  cost: null,
  weight: null,
  bundleSize: 1,
  ...(contents === undefined ? {} : { contents }),
});

const profile: RuleProfile = {
  ...real,
  items: [
    item('bag', 'Bolsa', [
      { itemId: 'coin', quantity: 3 },
      { itemId: 'gem', quantity: 1 },
    ]),
    item('empty-bag', 'Bolsa vacía', []),
    item('coin', 'Moneda'),
    item('gem', 'Gema'),
    item('pebble', 'Guijarro'),
  ],
  weapons: [],
  armors: [],
};

const entry = (itemId: string, quantity: number, equipped = false): EquipmentEntry => ({
  itemId,
  quantity,
  equipped,
});
const holding = (...equipment: EquipmentEntry[]) => fighterAt(1, 0, { equipment });

const opened = (opening: PackOpening) => {
  if (!opening.opened) throw new Error('the pack should have opened');
  return opening;
};

describe('openPack', () => {
  test('takes the pack out and starts a stack of everything it holds, in order', () => {
    const result = opened(openPack(holding(entry('pebble', 2), entry('bag', 1)), profile, 'bag'));
    expect(result.character.equipment).toStrictEqual([
      entry('pebble', 2),
      entry('coin', 3),
      entry('gem', 1),
    ]);
    expect(result.packName).toBe('Bolsa');
    expect(result.received).toStrictEqual([
      { name: 'Moneda', quantity: 3 },
      { name: 'Gema', quantity: 1 },
    ]);
  });

  test('opens one unit of a stack and leaves the others', () => {
    const result = opened(openPack(holding(entry('bag', 2, true)), profile, 'bag'));
    expect(result.character.equipment[0]).toStrictEqual(entry('bag', 1, true));
    expect(result.character.equipment).toHaveLength(3);
  });

  test('a stack of two becomes one, not none', () => {
    const result = opened(openPack(holding(entry('bag', 2)), profile, 'bag'));
    expect(result.character.equipment.map(({ itemId }) => itemId)).toStrictEqual([
      'bag',
      'coin',
      'gem',
    ]);
  });

  test('adds to the stacks that exist and keeps them worn or not', () => {
    const result = opened(
      openPack(holding(entry('coin', 4, true), entry('bag', 1), entry('gem', 9)), profile, 'bag'),
    );
    expect(result.character.equipment).toStrictEqual([entry('coin', 7, true), entry('gem', 10)]);
  });

  test('changes nothing else of the character', () => {
    const before = holding(entry('bag', 1));
    const after = opened(openPack(before, profile, 'bag')).character;
    expect({ ...after, equipment: before.equipment }).toStrictEqual(before);
  });

  test('does not touch the character it was given', () => {
    const before = holding(entry('bag', 1));
    openPack(before, profile, 'bag');
    expect(before.equipment).toStrictEqual([entry('bag', 1)]);
  });

  test('a stack may reach the limit exactly', () => {
    const result = opened(
      openPack(holding(entry('bag', 1), entry('coin', MAX_STACK - 3)), profile, 'bag'),
    );
    expect(result.character.equipment.find(({ itemId }) => itemId === 'coin')?.quantity).toBe(
      MAX_STACK,
    );
  });

  test('opens nothing when a stack would pass the limit, and says which', () => {
    const before = holding(entry('bag', 1), entry('coin', MAX_STACK - 2));
    expect(openPack(before, profile, 'bag')).toStrictEqual({
      opened: false,
      reason: 'full',
      packName: 'Bolsa',
      itemName: 'Moneda',
    });
  });

  test('it is the later content that does not fit that stops it', () => {
    const before = holding(entry('bag', 1), entry('gem', MAX_STACK));
    expect(openPack(before, profile, 'bag')).toMatchObject({ reason: 'full', itemName: 'Gema' });
  });

  test('what repeats among the contents adds up before the limit', () => {
    const twice: RuleProfile = {
      ...profile,
      items: [
        ...profile.items,
        item('twin', 'Gemelo', [
          { itemId: 'gem', quantity: 2 },
          { itemId: 'gem', quantity: 2 },
        ]),
      ],
    };
    const result = opened(openPack(holding(entry('twin', 1)), twice, 'twin'));
    expect(result.character.equipment).toStrictEqual([entry('gem', 4)]);
    expect(
      openPack(holding(entry('twin', 1), entry('gem', MAX_STACK - 3)), twice, 'twin'),
    ).toMatchObject({
      reason: 'full',
    });
  });

  test('refuses what holds nothing', () => {
    for (const id of ['pebble', 'empty-bag', 'nothing']) {
      expect(openPack(holding(entry(id, 1)), profile, id)).toStrictEqual({
        opened: false,
        reason: 'not-a-pack',
      });
    }
  });

  test('refuses a pack the character does not hold', () => {
    expect(openPack(holding(entry('pebble', 1)), profile, 'bag')).toStrictEqual({
      opened: false,
      reason: 'not-held',
    });
  });

  test('opens the packs of the SRD into the stacks of its items', () => {
    const result = opened(
      openPack(holding(entry('explorers-pack', 1), entry('rations', 1)), real, 'explorers-pack'),
    );
    const quantities = Object.fromEntries(
      result.character.equipment.map(({ itemId, quantity }) => [itemId, quantity]),
    );
    expect(quantities).toStrictEqual({
      rations: 11,
      backpack: 1,
      bedroll: 1,
      oil: 2,
      rope: 1,
      tinderbox: 1,
      torch: 10,
      waterskin: 1,
    });
  });
});

describe('openingMessage', () => {
  test('tells what came out', () => {
    const opening = opened(openPack(holding(entry('bag', 1)), profile, 'bag'));
    expect(openingMessage(opening)).toBe('Has abierto Bolsa: 3 × Moneda, 1 × Gema.');
  });

  test('tells why it did not open', () => {
    expect(
      openingMessage(openPack(holding(entry('bag', 1), entry('coin', MAX_STACK)), profile, 'bag')),
    ).toBe('No se puede abrir Bolsa: tendrías más de 9999 de Moneda, el máximo de una pila.');
    expect(openingMessage({ opened: false, reason: 'not-held' })).toBe('No llevas ese paquete.');
    expect(openingMessage({ opened: false, reason: 'not-a-pack' })).toBe('Ese objeto no se abre.');
  });
});
