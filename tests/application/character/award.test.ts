import { describe, expect, test } from 'vitest';
import { type Award, awarded } from '../../../src/application/character/award';
import {
  MAX_COINS,
  MAX_KEEPSAKES,
  MAX_STACK,
} from '../../../src/application/character/sheet/edits';
import type { Character } from '../../../src/domain/character/Character';
import { makeCharacter } from '../../domain/character/characterFixtures';
import { sharedProfile } from '../../fakes/fakeProfiles';

const profile = await sharedProfile();
const kaela = makeCharacter({
  coins: { gp: 10 },
  equipment: [{ itemId: 'rope', quantity: 2, equipped: false }],
  keepsakes: [
    { name: 'Llave de Bronce', quantity: 1 },
    { name: 'Reloj', quantity: 3 },
  ],
});
const give = (award: Award, to: Character = kaela) => awarded(to, profile, award);
const sheetAfter = (award: Award, to: Character = kaela): Character | null => {
  const done = give(award, to);
  return done.ok ? done.character : null;
};
const refusal = (award: Award, to: Character = kaela) => {
  const done = give(award, to);
  return done.ok ? null : done.code;
};

describe('coins', () => {
  const gold = (amount: number): Award => ({ of: 'coins', currencyId: 'gp', amount });

  test('are added to the purse and paid from it, and the line names the coin', () => {
    expect(give(gold(50))).toStrictEqual({
      ok: true,
      character: { ...kaela, coins: { gp: 60 } },
      line: { of: 'coins', what: 'po', amount: 50 },
    });
    expect(give(gold(-4))).toStrictEqual({
      ok: true,
      character: { ...kaela, coins: { gp: 6 } },
      line: { of: 'coins', what: 'po', amount: -4 },
    });
    expect(sheetAfter({ of: 'coins', currencyId: 'sp', amount: 3 })?.coins).toStrictEqual({
      gp: 10,
      sp: 3,
    });
  });

  test('are refused when there are too few, too many or no such coin', () => {
    expect(refusal(gold(-11))).toBe('not_enough_coins');
    expect(sheetAfter(gold(MAX_COINS - 10))?.coins.gp).toBe(MAX_COINS);
    expect(refusal(gold(MAX_COINS - 9))).toBe('bag_full');
    expect(refusal({ of: 'coins', currencyId: 'euro', amount: 1 })).toBe('unknown_id');
  });
});

describe('items of the rules', () => {
  const rope = (amount: number): Award => ({ of: 'item', itemId: 'rope', amount });

  test('are added to the stack, taken from it and gone with the last one', () => {
    const line = { of: 'item', what: 'Cuerda', amount: 1 };
    expect(give(rope(1))).toMatchObject({ character: { equipment: [{ quantity: 3 }] }, line });
    expect(sheetAfter(rope(-1))?.equipment).toStrictEqual([
      { itemId: 'rope', quantity: 1, equipped: false },
    ]);
    expect(sheetAfter(rope(-2))?.equipment).toStrictEqual([]);
    expect(sheetAfter({ of: 'item', itemId: 'shield', amount: 1 })?.equipment).toHaveLength(2);
  });

  test('are refused when it does not carry that many, cannot carry more or there is no such item', () => {
    expect(refusal(rope(-3))).toBe('not_carried');
    expect(refusal({ of: 'item', itemId: 'shield', amount: -1 })).toBe('not_carried');
    expect(sheetAfter(rope(MAX_STACK - 2))?.equipment[0]?.quantity).toBe(MAX_STACK);
    expect(refusal(rope(MAX_STACK - 1))).toBe('bag_full');
    expect(refusal({ of: 'item', itemId: 'bronze-key', amount: 1 })).toBe('unknown_id');
  });
});

describe('things of the story', () => {
  const thing = (name: string, amount: number): Award => ({ of: 'keepsake', name, amount });

  test('are known by their name, however it is written', () => {
    expect(give(thing('llave de bronce', 1))).toMatchObject({
      character: { keepsakes: [{ name: 'Llave de Bronce', quantity: 2 }, { name: 'Reloj' }] },
      line: { of: 'item', what: 'Llave de Bronce', amount: 1 },
    });
    expect(sheetAfter(thing('Carta', 2))?.keepsakes?.[2]).toStrictEqual({
      name: 'Carta',
      quantity: 2,
    });
  });

  test('are taken a few at a time or all at once', () => {
    expect(sheetAfter(thing('RELOJ', -1))?.keepsakes).toStrictEqual([
      { name: 'Llave de Bronce', quantity: 1 },
      { name: 'Reloj', quantity: 2 },
    ]);
    expect(sheetAfter(thing('Reloj', -3))?.keepsakes).toStrictEqual([
      { name: 'Llave de Bronce', quantity: 1 },
    ]);
  });

  test('are refused when it does not carry that many or the bag is full', () => {
    expect(refusal(thing('Reloj', -4))).toBe('not_carried');
    expect(refusal(thing('Mapa', -1), makeCharacter())).toBe('not_carried');
    expect(sheetAfter(thing('Reloj', MAX_STACK - 3))?.keepsakes?.[1]?.quantity).toBe(MAX_STACK);
    expect(refusal(thing('Reloj', MAX_STACK - 2))).toBe('bag_full');
    const full = makeCharacter({
      keepsakes: Array.from({ length: MAX_KEEPSAKES }, (_, n) => ({
        name: `Cosa ${n}`,
        quantity: 1,
      })),
    });
    expect(refusal(thing('Otra', 1), full)).toBe('bag_full');
    expect(sheetAfter(thing('Cosa 3', 1), full)?.keepsakes?.[3]?.quantity).toBe(2);
  });
});
