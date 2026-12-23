import { describe, expect, test } from 'vitest';
import type { HomebrewEffect, HomebrewUses } from '../../../../src/domain/character/Homebrew';
import { srdHomebrew } from '../../../../src/domain/mechanics/srd/srdHomebrew';
import { srdProfile } from '../../character/characterFixtures';

const profile = await srdProfile();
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
  srdHomebrew.measure({ baseItemId: 'scimitar', effects, uses }, 1, profile).total;

test.each<[string, HomebrewEffect, number]>([
  ['+0', { kind: 'attack', bonus: 0 }, 0],
  ['a fixed 21 to one type', extra('21', REPTILES), 4],
  ['dice that cannot be read', extra('mucho'), 100],
])('weighs %s', (_, effect, points) => {
  expect(total([effect])).toBe(points);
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
    .measure({ baseItemId: 'scimitar', effects, uses: ALWAYS }, 1, profile)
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
  const known = profile.magicItems.map(({ id }) => id);
  for (const id of like.slice(0, -1)) expect(known).toContain(id);
});

test('leaves words for a person: they weigh nothing and say so', () => {
  const measure = srdHomebrew.measure(
    {
      baseItemId: 'scimitar',
      effects: [{ kind: 'words', text: 'Oyes tras las puertas.' }, extra('1d6', REPTILES)],
      uses: ALWAYS,
    },
    1,
    profile,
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

describe('a spell', () => {
  const measure = (baseItemId: string, effects: HomebrewEffect[], level = 5) =>
    srdHomebrew.measure({ baseItemId, baseKind: 'spell', effects, uses: ALWAYS }, level, profile);
  const heal = (dice: string): HomebrewEffect => ({ kind: 'healing', dice });

  test.each<[string, string, HomebrewEffect[], number]>([
    ['one more for each of many', 'fireball', [extra('6d6')], 9],
    ['two more for the healing over it', 'cure-wounds', [heal('2d4+2')], 3],
    ['three for a cantrip that does more, as it takes no slot', 'fire-bolt', [extra('1d6')], 3],
    ['too much with what only an item does', 'fireball', [{ kind: 'attack', bonus: 1 }], 103],
  ])('is worth %s', (_, base, effects, total) => {
    expect(measure(base, effects).total).toBe(total);
  });
});
