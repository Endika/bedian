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

  test('a stack may reach the limit exactly', () => {
    const result = opened(
      openPack(holding(entry('bag', 1), entry('coin', MAX_STACK - 3)), profile, 'bag'),
    );
    expect(result.character.equipment.find(({ itemId }) => itemId === 'coin')?.quantity).toBe(
      MAX_STACK,
    );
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
