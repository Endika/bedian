import { describe, expect, it } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import { srdDerivation } from '../../../../src/domain/mechanics/srd/srdDerivation';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import {
  abilityScores,
  carried,
  classLevels,
  makeCharacter,
  srdProfile,
  worn,
} from '../../character/characterFixtures';

const profile: RuleProfile = await srdProfile();

const derive = (character: Character, against: RuleProfile = profile) =>
  srdDerivation.derive(character, against);

const attacksOf = (character: Character) => derive(character).weaponAttacks;
const attackWith = (character: Character, weaponId: string) =>
  attacksOf(character).find((attack) => attack.weaponId === weaponId);

/** Strength 16 (+3), Dexterity 14 (+2). */
const strong = abilityScores(16, 14, 10, 10, 10, 10);
/** Strength 10 (+0), Dexterity 18 (+4). */
const nimble = abilityScores(10, 18, 10, 10, 10, 10);

const fighter = (overrides: Partial<Character> = {}) =>
  makeCharacter({ baseAbilityScores: strong, ...overrides });

describe('weapon attacks', () => {
  it('has only the unarmed strike with nothing equipped', () => {
    expect(attacksOf(fighter({ equipment: [carried('longsword')] }))).toStrictEqual([
      {
        weaponId: 'unarmed-strike',
        name: 'Ataque sin armas',
        bonus: 5,
        damage: '4',
        damageTypeId: 'bludgeoning',
        ranged: false,
        reachFeet: 5,
        normalFeet: null,
        longFeet: null,
        light: false,
      },
    ]);
  });

  it('lists each equipped weapon in the order of the equipment, and the unarmed strike last', () => {
    const character = fighter({
      equipment: [worn('longsword'), carried('dagger'), worn('club')],
    });
    expect(attacksOf(character).map(({ weaponId }) => weaponId)).toStrictEqual([
      'longsword',
      'club',
      'unarmed-strike',
    ]);
  });

  it('adds Strength and proficiency to a trained melee weapon', () => {
    expect(attackWith(fighter({ equipment: [worn('longsword')] }), 'longsword')).toStrictEqual({
      weaponId: 'longsword',
      name: 'Espada larga',
      bonus: 5,
      damage: '1d8+3',
      damageTypeId: 'slashing',
      ranged: false,
      reachFeet: 5,
      normalFeet: null,
      longFeet: null,
      light: false,
    });
  });

  it('leaves out proficiency for a weapon the class is not trained with', () => {
    const wizard = fighter({
      classes: [classLevels('wizard', 1)],
      equipment: [worn('longsword'), worn('club')],
    });
    expect(attackWith(wizard, 'longsword')?.bonus).toBe(3);
    expect(attackWith(wizard, 'club')?.bonus).toBe(5);
  });

  it('counts the weapons a class names one by one, and what the character was given', () => {
    const rogue = fighter({
      classes: [classLevels('rogue', 1)],
      equipment: [worn('rapier'), worn('longsword'), worn('battleaxe')],
      proficiencies: { ...makeCharacter().proficiencies, weaponIds: ['battleaxe'] },
    });
    expect(attackWith(rogue, 'rapier')?.bonus).toBe(5);
    expect(attackWith(rogue, 'longsword')?.bonus).toBe(3);
    expect(attackWith(rogue, 'battleaxe')?.bonus).toBe(5);
  });

  it('counts what multiclassing trains', () => {
    const multiclass = fighter({
      classes: [classLevels('wizard', 1), classLevels('fighter', 1, { hitPointRolls: [5] })],
      equipment: [worn('longsword')],
    });
    expect(attackWith(multiclass, 'longsword')?.bonus).toBe(5);
  });

  it('counts what an option picked grants', () => {
    const cleric = fighter({
      classes: [classLevels('cleric', 1)],
      classFeatureChoices: { 'cleric-divine-order': { order: ['protector'] } },
      equipment: [worn('longsword')],
    });
    expect(attackWith(cleric, 'longsword')?.bonus).toBe(5);
  });

  it('takes the better of Strength and Dexterity for a finesse weapon, in the damage too', () => {
    const rapier = attackWith(
      fighter({ baseAbilityScores: nimble, equipment: [worn('rapier')] }),
      'rapier',
    );
    expect(rapier?.bonus).toBe(6);
    expect(rapier?.damage).toBe('1d8+4');
    const strongRapier = attackWith(fighter({ equipment: [worn('rapier')] }), 'rapier');
    expect(strongRapier?.bonus).toBe(5);
    expect(strongRapier?.damage).toBe('1d8+3');
  });

  it('uses Dexterity for a ranged weapon and the range in feet', () => {
    const longbow = attackWith(
      fighter({ baseAbilityScores: nimble, equipment: [worn('longbow')] }),
      'longbow',
    );
    expect(longbow).toStrictEqual({
      weaponId: 'longbow',
      name: 'Arco largo',
      bonus: 6,
      damage: '1d8+4',
      damageTypeId: 'piercing',
      ranged: true,
      reachFeet: null,
      normalFeet: 150,
      longFeet: 600,
      light: false,
    });
  });

  it('does not use Strength for a ranged weapon that is not finesse', () => {
    const sling = attackWith(fighter({ equipment: [worn('sling')] }), 'sling');
    expect(sling?.bonus).toBe(4);
    expect(sling?.damage).toBe('1d4+2');
  });

  it('gives a thrown melee weapon its reach and its throwing range', () => {
    const dagger = attackWith(
      fighter({ baseAbilityScores: nimble, equipment: [worn('dagger')] }),
      'dagger',
    );
    expect(dagger).toStrictEqual({
      weaponId: 'dagger',
      name: 'Daga',
      bonus: 6,
      damage: '1d4+4',
      damageTypeId: 'piercing',
      ranged: false,
      reachFeet: 5,
      normalFeet: 20,
      longFeet: 60,
      light: true,
    });
  });

  it('keeps the range of a ranged weapon that can also be thrown', () => {
    const dart = attackWith(fighter({ equipment: [worn('dart')] }), 'dart');
    expect(dart).toMatchObject({ ranged: true, reachFeet: null, normalFeet: 20, longFeet: 60 });
  });

  it('rounds a range in metres to the nearest square', () => {
    const blowgun = attackWith(fighter({ equipment: [worn('blowgun')] }), 'blowgun');
    expect(blowgun).toMatchObject({ damage: '1+2', normalFeet: 25, longFeet: 100 });
  });

  it('adds 5 feet of reach to a weapon with the reach property', () => {
    expect(attackWith(fighter({ equipment: [worn('halberd')] }), 'halberd')).toMatchObject({
      reachFeet: 10,
      normalFeet: null,
      longFeet: null,
    });
    expect(attackWith(fighter({ equipment: [worn('whip')] }), 'whip')?.reachFeet).toBe(10);
  });

  it('writes a negative modifier, and none when it is zero', () => {
    const weak = abilityScores(8, 10, 10, 10, 10, 10);
    expect(
      attackWith(fighter({ baseAbilityScores: weak, equipment: [worn('club')] }), 'club'),
    ).toMatchObject({ bonus: 1, damage: '1d4-1' });
    const plain = abilityScores(10, 10, 10, 10, 10, 10);
    expect(
      attackWith(fighter({ baseAbilityScores: plain, equipment: [worn('club')] }), 'club'),
    ).toMatchObject({ bonus: 2, damage: '1d4' });
  });

  it('adds Strength and proficiency to the unarmed strike, and 1 plus Strength of damage that never drops below 0', () => {
    const weak = abilityScores(6, 10, 10, 10, 10, 10);
    const [unarmed] = attacksOf(fighter({ baseAbilityScores: weak }));
    expect(unarmed).toMatchObject({ bonus: 0, damage: '0' });
    const wizard = attacksOf(fighter({ classes: [classLevels('wizard', 5)] }))[0];
    expect(wizard).toMatchObject({ bonus: 6, damage: '4' });
  });
});

describe('attacks per action', () => {
  const attacks = (classId: string, level: number, subclassId: string | null = null) =>
    derive(makeCharacter({ classes: [classLevels(classId, level, { subclassId })] }))
      .attacksPerAction;

  it('is one without Extra Attack', () => {
    expect(attacks('fighter', 4)).toBe(1);
    expect(attacks('barbarian', 4)).toBe(1);
    expect(attacks('rogue', 20)).toBe(1);
    expect(attacks('wizard', 20)).toBe(1);
  });

  it('is two from level 5 for the classes that have Extra Attack', () => {
    for (const classId of ['barbarian', 'fighter', 'monk', 'paladin', 'ranger']) {
      expect(attacks(classId, 5)).toBe(2);
    }
    expect(attacks('ranger', 20)).toBe(2);
  });

  it('grows for the fighter at 11 and 20', () => {
    expect(attacks('fighter', 10)).toBe(2);
    expect(attacks('fighter', 11)).toBe(3);
    expect(attacks('fighter', 19)).toBe(3);
    expect(attacks('fighter', 20)).toBe(4);
  });

  it('is the most any class gives, not their sum', () => {
    const levels = (fighterLevel: number) =>
      makeCharacter({
        classes: [
          classLevels('fighter', fighterLevel),
          classLevels('barbarian', 5, { hitPointRolls: [7, 7, 7, 7] }),
        ],
      });
    expect(derive(levels(5)).attacksPerAction).toBe(2);
    expect(derive(levels(11)).attacksPerAction).toBe(3);
  });
});
