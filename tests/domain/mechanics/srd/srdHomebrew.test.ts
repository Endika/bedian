import { describe, expect, test } from 'vitest';
import type { HomebrewEffect, HomebrewUses } from '../../../../src/domain/character/Homebrew';
import { srdHomebrew } from '../../../../src/domain/mechanics/srd/srdHomebrew';
import { srdProfile } from '../../character/characterFixtures';

const ALWAYS: HomebrewUses = { kind: 'always' };
const charges = (maximum: number, whenSpent: 'plain' | 'gone' | 'recharge'): HomebrewUses => ({
  kind: 'charges',
  maximum,
  left: maximum,
  whenSpent,
});
const REPTILES = { kind: 'type', creatureTypeId: 'dragon' } as const;
const extra = (dice: string, against: typeof REPTILES | null = null): HomebrewEffect => ({
  kind: 'damage',
  dice,
  damageTypeId: null,
  against,
});

const total = (effects: HomebrewEffect[], uses: HomebrewUses = ALWAYS) =>
  srdHomebrew.measure({ effects, uses }, 1).total;

test.each([
  [1, 2],
  [4, 2],
  [5, 4],
  [10, 4],
  [11, 6],
  [16, 6],
  [17, 10],
  [20, 10],
])('at level %i the rules give up to %i', (level, allowance) => {
  expect(srdHomebrew.measure({ effects: [], uses: ALWAYS }, level).allowance).toBe(allowance);
});

test.each<[string, HomebrewEffect, number]>([
  ['+1 to attack', { kind: 'attack', bonus: 1 }, 1],
  ['+2 to attack', { kind: 'attack', bonus: 2 }, 3],
  ['+3 to attack', { kind: 'attack', bonus: 3 }, 5],
  ['+4 to attack, which the rules never give', { kind: 'attack', bonus: 4 }, 100],
  ['a cursed blade', { kind: 'attack', bonus: -1 }, 0],
  ['+0', { kind: 'attack', bonus: 0 }, 0],
  ['+1 to the armor class', { kind: 'armor-class', bonus: 1 }, 2],
  ['+2 to the armor class', { kind: 'armor-class', bonus: 2 }, 5],
  ['+3 to the armor class', { kind: 'armor-class', bonus: 3 }, 8],
  ['1d4 to anyone', extra('1d4'), 2],
  ['2d6 to anyone, as Flame Tongue', extra('2d6'), 3],
  ['1d6 to one type', extra('1d6', REPTILES), 1],
  ['3d6 to one type, as Dragon Slayer', extra('3d6', REPTILES), 2],
  ['3d6+1 to one type', extra('3d6+1', REPTILES), 3],
  ['a fixed 21 to one type', extra('21', REPTILES), 4],
  ['damage that takes away', extra('1d4-9'), 0],
  ['dice taken away', extra('6-1d4', REPTILES), 1],
  ['dice that cannot be read', extra('mucho'), 100],
  ['resistance', { kind: 'resistance', damageTypeId: 'fire' }, 3],
  ['advantage on a skill', { kind: 'advantage', on: { kind: 'skill', skillId: 'stealth' } }, 1],
  ['advantage on an ability', { kind: 'advantage', on: { kind: 'ability', abilityId: 'str' } }, 2],
  ['advantage on a save', { kind: 'advantage', on: { kind: 'save', abilityId: 'str' } }, 3],
])('weighs %s', (_, effect, points) => {
  expect(total([effect])).toBe(points);
});

test('adds up the effects: a small scimitar fits a new character, and a third effect does not', () => {
  const scimitar: HomebrewEffect[] = [{ kind: 'attack', bonus: 1 }, extra('1d6', REPTILES)];
  expect(total(scimitar)).toBe(2);
  expect(total([...scimitar, { kind: 'armor-class', bonus: 1 }])).toBe(4);
});

test('compares each effect with a magic item of the rules, if there is one like it', async () => {
  const effects: HomebrewEffect[] = [
    { kind: 'attack', bonus: 1 },
    { kind: 'armor-class', bonus: 1 },
    extra('2d6'),
    extra('2d6', REPTILES),
    { kind: 'healing', dice: '2d4' },
    { kind: 'resistance', damageTypeId: 'fire' },
    { kind: 'advantage', on: { kind: 'skill', skillId: 'stealth' } },
    { kind: 'advantage', on: { kind: 'save', abilityId: 'dex' } },
  ];
  const like = srdHomebrew
    .measure({ effects, uses: ALWAYS }, 1)
    .weights.map((weight) => weight?.likeId);
  expect(like).toEqual([
    'weapon',
    'armor',
    'flame-tongue',
    'dragon-slayer',
    'potions-of-healing',
    'ring-of-resistance',
    'cloak-of-elvenkind',
    null,
  ]);
  const known = (await srdProfile()).magicItems.map(({ id }) => id);
  for (const id of like.slice(0, -1)) expect(known).toContain(id);
});

test('leaves words for a person: they weigh nothing and say so', () => {
  const measure = srdHomebrew.measure(
    {
      effects: [{ kind: 'words', text: 'Oyes tras las puertas.' }, extra('1d6', REPTILES)],
      uses: ALWAYS,
    },
    1,
  );
  expect(measure.weights).toEqual([null, { points: 1, likeId: 'dragon-slayer' }]);
  expect(measure.total).toBe(1);
});

describe('the uses', () => {
  const blast = [extra('2d6')];

  test('halve what is used once and never again, and only that', () => {
    expect(total(blast, charges(1, 'gone'))).toBe(1.5);
    expect(total(blast, charges(1, 'plain'))).toBe(1.5);
    expect(total(blast, charges(1, 'recharge'))).toBe(3);
    expect(total(blast, charges(2, 'gone'))).toBe(3);
    expect(total(blast, { kind: 'daily', spent: false })).toBe(3);
  });

  test('count each time that something heals', () => {
    const potion: HomebrewEffect[] = [{ kind: 'healing', dice: '2d4+2' }];
    expect(total(potion, charges(1, 'gone'))).toBe(1);
    expect(total(potion, charges(3, 'plain'))).toBe(3);
    expect(total(potion, charges(3, 'recharge'))).toBe(6);
    expect(total(potion, { kind: 'daily', spent: false })).toBe(2);
    expect(total(potion)).toBe(100);
    expect(total([{ kind: 'healing', dice: '8d4+8' }], charges(1, 'gone'))).toBe(2);
  });
});
