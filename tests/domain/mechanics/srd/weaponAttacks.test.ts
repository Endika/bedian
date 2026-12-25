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
import { homebrew } from '../../character/homebrewFixtures';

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
        byStrength: true,
        sneaky: false,
        reachFeet: 5,
        normalFeet: null,
        longFeet: null,
        light: false,
      },
    ]);
  });

  it('says whether it is Strength that it hits with', () => {
    const equipment = [worn('rapier'), worn('longbow'), worn('longsword')];
    const by = (baseAbilityScores: Character['baseAbilityScores']) =>
      ['rapier', 'longbow', 'longsword', 'unarmed-strike'].map(
        (id) => attackWith(fighter({ baseAbilityScores, equipment }), id)?.byStrength,
      );
    expect(by(strong)).toStrictEqual([true, false, true, true]);
    expect(by(nimble)).toStrictEqual([false, false, true, true]);
    expect(by(abilityScores(14, 14, 10, 10, 10, 10))[0]).toBe(true);
  });

  it('says which are fit for a Sneak Attack: the finesse and the ranged ones', () => {
    const attacker = fighter({ equipment: [worn('rapier'), worn('longbow'), worn('longsword')] });
    const fit = ['rapier', 'longbow', 'longsword'].map((id) => attackWith(attacker, id)?.sneaky);
    expect(fit).toStrictEqual([true, true, false]);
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
      byStrength: false,
      sneaky: true,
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

describe('martial arts', () => {
  type Columns = RuleProfile['classes'][number]['progression'];
  const monk = (level: number, equipment: Character['equipment'] = [], over = {}) =>
    fighter({
      classes: [classLevels('monk', level)],
      baseAbilityScores: nimble,
      equipment,
      ...over,
    });
  const unarmed = (character: Character) => attackWith(character, 'unarmed-strike');

  it('gives the body of a monk its die, by level, and the better of its two abilities', () => {
    expect(unarmed(monk(1))).toMatchObject({ bonus: 6, damage: '1d6+4', byStrength: false });
    expect(unarmed(monk(5))?.damage).toBe('1d8+4');
    const burly = monk(1, [], { baseAbilityScores: strong });
    expect(unarmed(burly)).toMatchObject({ damage: '1d6+3', byStrength: true });
  });

  it('gives a monk weapon the die when it is better than its own', () => {
    const club = attackWith(monk(1, [worn('club')]), 'club');
    expect(club).toMatchObject({ bonus: 6, damage: '1d6+4', byStrength: false });
    expect(attackWith(monk(1, [worn('mace')]), 'mace')?.damage).toBe('1d6+4');
    expect(attackWith(monk(1, [worn('scimitar')]), 'scimitar')?.damage).toBe('1d6+4');
    expect(attackWith(monk(5, [worn('mace')]), 'mace')?.damage).toBe('1d8+4');
  });

  it('uses Strength when it is as good as Dexterity', () => {
    const even = monk(1, [worn('club')], {
      baseAbilityScores: abilityScores(16, 16, 10, 10, 10, 10),
    });
    expect(unarmed(even)).toMatchObject({ damage: '1d6+3', byStrength: true });
    expect(attackWith(even, 'club')).toMatchObject({ damage: '1d6+3', byStrength: true });
  });

  it('keeps the die of a weapon that is better, and its own up to level 4', () => {
    const staff = attackWith(monk(1, [worn('greatclub')]), 'greatclub');
    expect(staff).toMatchObject({ damage: '1d8+4', byStrength: false });
    expect(unarmed(monk(4))?.damage).toBe('1d6+4');
  });

  it('reads the column of its die, and has none without it', () => {
    const withColumns = (change: (columns: Columns) => Columns): RuleProfile => ({
      ...profile,
      classes: profile.classes.map((one) => ({ ...one, progression: change(one.progression) })),
    });
    const damage = (against: RuleProfile) =>
      derive(monk(1), against).weaponAttacks.find(({ weaponId }) => weaponId === 'unarmed-strike')
        ?.damage;
    expect(damage(withColumns((columns) => [...columns].reverse()))).toBe('1d6+4');
    expect(damage(withColumns(() => []))).toBe('1');
  });

  it('is lost with a homebrew weapon in hand that is no monk weapon', () => {
    const holding = (baseItemId: string) =>
      unarmed(monk(1, [], { homebrew: [homebrew({ baseItemId })] }));
    expect(holding('longsword')?.damage).toBe('1');
    expect(holding('club')?.damage).toBe('1d6+4');
  });

  it('is lost with armour, a shield or another weapon in hand, and is of nobody else', () => {
    for (const item of ['leather-armor', 'shield', 'longsword', 'longbow'])
      expect(unarmed(monk(1, [worn(item)]))?.damage, item).toBe('1');
    expect(unarmed(monk(1, [carried('longsword')]))?.damage).toBe('1d6+4');
    expect(unarmed(fighter({ baseAbilityScores: nimble }))?.damage).toBe('1');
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

  it('grows for the fighter at 11 and 20', () => {
    expect(attacks('fighter', 10)).toBe(2);
    expect(attacks('fighter', 11)).toBe(3);
    expect(attacks('fighter', 19)).toBe(3);
    expect(attacks('fighter', 20)).toBe(4);
  });
});
