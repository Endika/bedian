import { describe, expect, test } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import type { HomebrewEffect, HomebrewUses } from '../../../../src/domain/character/Homebrew';
import { srdDerivation } from '../../../../src/domain/mechanics/srd/srdDerivation';
import { abilityScores, makeCharacter, srdProfile, worn } from '../../character/characterFixtures';
import { homebrew } from '../../character/homebrewFixtures';

const profile = await srdProfile();
const derive = (over: Partial<Character>) =>
  srdDerivation.derive(
    makeCharacter({ baseAbilityScores: abilityScores(16, 14, 10, 10, 10, 10), ...over }),
    profile,
  );

const charges = (left: number, whenSpent: 'plain' | 'gone' | 'recharge'): HomebrewUses => ({
  kind: 'charges',
  maximum: 3,
  left,
  whenSpent,
});

const REPTILES = { kind: 'type', creatureTypeId: 'dragon' } as const;

describe('a homebrew weapon', () => {
  const plain = derive({ equipment: [worn('scimitar')] }).weaponAttacks[0];
  const attackOf = (over: Parameters<typeof homebrew>[0] = {}) =>
    derive({ homebrew: [homebrew(over)] }).weaponAttacks[0];

  test('attacks as the weapon it is made from, with what it adds', () => {
    expect(plain).toMatchObject({ damage: '1d6+3' });
    expect(attackOf()).toStrictEqual({
      ...plain,
      weaponId: homebrew().id,
      name: 'Cimitarra de escamas',
      bonus: (plain?.bonus ?? 0) + 1,
      damage: '1d6+4',
      extraDamage: [{ dice: '1d6', damageTypeId: 'slashing', against: REPTILES }],
    });
  });

  test('does the damage of its own type, and says nothing of what it does not do', () => {
    const fire: HomebrewEffect = {
      kind: 'damage',
      dice: '1d4',
      damageTypeId: 'fire',
      against: null,
    };
    expect(attackOf({ effects: [fire] })?.extraDamage).toStrictEqual([
      { dice: '1d4', damageTypeId: 'fire', against: null },
    ]);
    expect(attackOf({ effects: [] })).toStrictEqual({
      ...plain,
      weaponId: homebrew().id,
      name: 'Cimitarra de escamas',
    });
  });

  test.each<[string, HomebrewUses, boolean]>([
    ['charges left', charges(1, 'plain'), true],
    ['no charges left', charges(0, 'plain'), false],
    ['no charges until it is recharged', charges(0, 'recharge'), false],
    ['its use of the day', { kind: 'daily', spent: false }, true],
    ['its use of the day spent', { kind: 'daily', spent: true }, false],
  ])('with %s: %j adds something, %s', (_, uses, adds) => {
    const attack = attackOf({ uses });
    expect(attack?.name).toBe('Cimitarra de escamas');
    expect(attack?.damage).toBe(adds ? '1d6+4' : '1d6+3');
    expect(attack?.extraDamage === undefined).toBe(!adds);
  });

  test('is not there when it is put away or when it vanished with its last use', () => {
    const only = ['unarmed-strike'];
    const idsOf = (over: Parameters<typeof homebrew>[0]) =>
      derive({ homebrew: [homebrew(over)] }).weaponAttacks.map(({ weaponId }) => weaponId);
    expect(idsOf({ equipped: false })).toEqual(only);
    expect(idsOf({ uses: charges(0, 'gone') })).toEqual(only);
    expect(idsOf({ uses: charges(1, 'gone') })).toEqual([homebrew().id, ...only]);
  });

  test('comes after the weapons of the equipment', () => {
    const { weaponAttacks } = derive({ equipment: [worn('club')], homebrew: [homebrew()] });
    expect(weaponAttacks.map(({ weaponId }) => weaponId)).toEqual([
      'club',
      homebrew().id,
      'unarmed-strike',
    ]);
  });
});

describe('the armor class', () => {
  const armorClassOf = (over: Partial<Character> = {}) => derive(over).armorClass;
  const lucky = homebrew({ baseItemId: 'rope', effects: [{ kind: 'armor-class', bonus: 1 }] });

  test('has what a homebrew item adds, only while it is worn and has uses', () => {
    const { value } = armorClassOf();
    expect(armorClassOf({ homebrew: [lucky, homebrew()] }).value).toBe(value + 1);
    expect(armorClassOf({ homebrew: [{ ...lucky, equipped: false }] }).value).toBe(value);
    expect(armorClassOf({ homebrew: [{ ...lucky, uses: charges(0, 'plain') }] }).value).toBe(value);
  });

  test('comes from a homebrew armor as from the one it is made from', () => {
    const mail = homebrew({ baseItemId: 'chain-mail', effects: [] });
    expect(armorClassOf({ homebrew: [mail] })).toStrictEqual(
      armorClassOf({ equipment: [worn('chain-mail')] }),
    );
  });
});

test('refuses an item made from one the rules do not have, worn or not', () => {
  for (const equipped of [true, false]) {
    expect(() => derive({ homebrew: [homebrew({ baseItemId: 'lightsaber', equipped })] })).toThrow(
      'lightsaber',
    );
  }
});

test('a spell is never worn, though it shares its id with a shield', () => {
  const armorOf = (over: Parameters<typeof homebrew>[0]) =>
    derive({ homebrew: [homebrew({ baseItemId: 'shield', effects: [], ...over })] }).armorClass
      .value;
  expect(armorOf({})).toBe(armorOf({ baseKind: 'spell' }) + 2);
});
