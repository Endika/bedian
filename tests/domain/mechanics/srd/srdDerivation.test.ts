import { describe, expect, it } from 'vitest';
import type { Character, EquipmentEntry } from '../../../../src/domain/character/Character';
import type { ArmorClassSource } from '../../../../src/domain/character/DerivedStats';
import { srdDerivation } from '../../../../src/domain/mechanics/srd/srdDerivation';
import type { ArmorCategory, RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import {
  abilityScoreImprovement,
  abilityScores,
  carried,
  classLevels,
  makeCharacter,
  srdProfile,
  worn,
} from '../../character/characterFixtures';

const profile: RuleProfile = await srdProfile();

const derive = (character: Character) => srdDerivation.derive(character, profile);
const slots = (...firstLevels: number[]): number[] =>
  Array.from({ length: 9 }, (_, index) => firstLevels[index] ?? 0);

interface Expected {
  readonly proficiencyBonus: number;
  readonly armorClass: number;
  readonly source: ArmorClassSource;
  readonly maxHitPoints: number;
  readonly speed: number;
  readonly caster: { dc: number; attack: number; cantrips: number; prepared: number } | null;
  readonly slots: number[];
}

interface ClassCase {
  readonly classId: string;
  readonly scores: ReturnType<typeof abilityScores>;
  readonly gear: readonly string[];
  readonly saves: readonly [string, string];
  readonly levelOne: Expected;
  readonly levelFive: Expected;
}

const none = slots();

/** Every class as a human soldier with the scores and armor given; each number is worked out from the SRD by hand. */
const classCases: readonly ClassCase[] = [
  {
    // Con +2, Dex +1: 10 + 1 + 2 = 13. 12 + 2 at level 1, then 4 x (7 + 2). Fast Movement adds 3 m at level 5.
    classId: 'barbarian',
    scores: abilityScores(15, 13, 14, 8, 10, 12),
    gear: [],
    saves: ['str', 'con'],
    levelOne: {
      proficiencyBonus: 2,
      armorClass: 13,
      source: 'unarmored-defense',
      maxHitPoints: 14,
      speed: 9,
      caster: null,
      slots: none,
    },
    levelFive: {
      proficiencyBonus: 3,
      armorClass: 13,
      source: 'unarmored-defense',
      maxHitPoints: 50,
      speed: 12,
      caster: null,
      slots: none,
    },
  },
  {
    // Leather armor 11 + Dex 2. Cha +2.
    classId: 'bard',
    scores: abilityScores(8, 14, 13, 10, 12, 15),
    gear: ['leather-armor'],
    saves: ['dex', 'cha'],
    levelOne: {
      proficiencyBonus: 2,
      armorClass: 13,
      source: 'armor',
      maxHitPoints: 9,
      speed: 9,
      caster: { dc: 12, attack: 4, cantrips: 2, prepared: 4 },
      slots: slots(2),
    },
    levelFive: {
      proficiencyBonus: 3,
      armorClass: 13,
      source: 'armor',
      maxHitPoints: 33,
      speed: 9,
      caster: { dc: 13, attack: 5, cantrips: 3, prepared: 9 },
      slots: slots(4, 3, 2),
    },
  },
  {
    // Breastplate 14 + Dex 0 (capped at 2), shield 2. Wis +2.
    classId: 'cleric',
    scores: abilityScores(14, 10, 13, 8, 15, 12),
    gear: ['breastplate', 'shield'],
    saves: ['wis', 'cha'],
    levelOne: {
      proficiencyBonus: 2,
      armorClass: 16,
      source: 'armor',
      maxHitPoints: 9,
      speed: 9,
      caster: { dc: 12, attack: 4, cantrips: 3, prepared: 4 },
      slots: slots(2),
    },
    levelFive: {
      proficiencyBonus: 3,
      armorClass: 16,
      source: 'armor',
      maxHitPoints: 33,
      speed: 9,
      caster: { dc: 13, attack: 5, cantrips: 4, prepared: 9 },
      slots: slots(4, 3, 2),
    },
  },
  {
    // Leather 11 + Dex 2, shield 2. Wis +2.
    classId: 'druid',
    scores: abilityScores(10, 14, 13, 8, 15, 12),
    gear: ['leather-armor', 'shield'],
    saves: ['int', 'wis'],
    levelOne: {
      proficiencyBonus: 2,
      armorClass: 15,
      source: 'armor',
      maxHitPoints: 9,
      speed: 9,
      caster: { dc: 12, attack: 4, cantrips: 2, prepared: 4 },
      slots: slots(2),
    },
    levelFive: {
      proficiencyBonus: 3,
      armorClass: 15,
      source: 'armor',
      maxHitPoints: 33,
      speed: 9,
      caster: { dc: 13, attack: 5, cantrips: 3, prepared: 9 },
      slots: slots(4, 3, 2),
    },
  },
  {
    // Chain mail 16, shield 2. Con +2: 10 + 2, then 4 x (6 + 2).
    classId: 'fighter',
    scores: abilityScores(16, 13, 14, 10, 12, 8),
    gear: ['chain-mail', 'shield'],
    saves: ['str', 'con'],
    levelOne: {
      proficiencyBonus: 2,
      armorClass: 18,
      source: 'armor',
      maxHitPoints: 12,
      speed: 9,
      caster: null,
      slots: none,
    },
    levelFive: {
      proficiencyBonus: 3,
      armorClass: 18,
      source: 'armor',
      maxHitPoints: 44,
      speed: 9,
      caster: null,
      slots: none,
    },
  },
  {
    // Dex +3, Wis +2: 15. Unarmored Movement is 0 at level 1 and 3 m at level 5.
    classId: 'monk',
    scores: abilityScores(10, 16, 12, 8, 15, 9),
    gear: [],
    saves: ['str', 'dex'],
    levelOne: {
      proficiencyBonus: 2,
      armorClass: 15,
      source: 'unarmored-defense',
      maxHitPoints: 9,
      speed: 9,
      caster: null,
      slots: none,
    },
    levelFive: {
      proficiencyBonus: 3,
      armorClass: 15,
      source: 'unarmored-defense',
      maxHitPoints: 33,
      speed: 12,
      caster: null,
      slots: none,
    },
  },
  {
    // Plate 18 (Str 16 meets the 15 it asks for), shield 2. Cha +2. Con +2.
    classId: 'paladin',
    scores: abilityScores(16, 10, 14, 8, 12, 15),
    gear: ['plate-armor', 'shield'],
    saves: ['wis', 'cha'],
    levelOne: {
      proficiencyBonus: 2,
      armorClass: 20,
      source: 'armor',
      maxHitPoints: 12,
      speed: 9,
      caster: { dc: 12, attack: 4, cantrips: 0, prepared: 2 },
      slots: slots(2),
    },
    levelFive: {
      proficiencyBonus: 3,
      armorClass: 20,
      source: 'armor',
      maxHitPoints: 44,
      speed: 9,
      caster: { dc: 13, attack: 5, cantrips: 0, prepared: 6 },
      slots: slots(4, 2),
    },
  },
  {
    // Studded leather 12 + Dex 3. Wis +2. Con +1.
    classId: 'ranger',
    scores: abilityScores(12, 16, 13, 10, 14, 8),
    gear: ['studded-leather-armor'],
    saves: ['str', 'dex'],
    levelOne: {
      proficiencyBonus: 2,
      armorClass: 15,
      source: 'armor',
      maxHitPoints: 11,
      speed: 9,
      caster: { dc: 12, attack: 4, cantrips: 0, prepared: 2 },
      slots: slots(2),
    },
    levelFive: {
      proficiencyBonus: 3,
      armorClass: 15,
      source: 'armor',
      maxHitPoints: 39,
      speed: 9,
      caster: { dc: 13, attack: 5, cantrips: 0, prepared: 6 },
      slots: slots(4, 2),
    },
  },
  {
    // Leather 11 + Dex 3.
    classId: 'rogue',
    scores: abilityScores(10, 16, 12, 14, 13, 8),
    gear: ['leather-armor'],
    saves: ['dex', 'int'],
    levelOne: {
      proficiencyBonus: 2,
      armorClass: 14,
      source: 'armor',
      maxHitPoints: 9,
      speed: 9,
      caster: null,
      slots: none,
    },
    levelFive: {
      proficiencyBonus: 3,
      armorClass: 14,
      source: 'armor',
      maxHitPoints: 33,
      speed: 9,
      caster: null,
      slots: none,
    },
  },
  {
    // No armor: 10 + Dex 2. Con +2: 6 + 2, then 4 x (4 + 2). Cha +2.
    classId: 'sorcerer',
    scores: abilityScores(8, 14, 14, 10, 12, 15),
    gear: [],
    saves: ['con', 'cha'],
    levelOne: {
      proficiencyBonus: 2,
      armorClass: 12,
      source: 'unarmored',
      maxHitPoints: 8,
      speed: 9,
      caster: { dc: 12, attack: 4, cantrips: 4, prepared: 2 },
      slots: slots(2),
    },
    levelFive: {
      proficiencyBonus: 3,
      armorClass: 12,
      source: 'unarmored',
      maxHitPoints: 32,
      speed: 9,
      caster: { dc: 13, attack: 5, cantrips: 5, prepared: 9 },
      slots: slots(4, 3, 2),
    },
  },
  {
    // Leather 11 + Dex 2. Pact Magic is not in the shared slots.
    classId: 'warlock',
    scores: abilityScores(8, 14, 13, 10, 12, 15),
    gear: ['leather-armor'],
    saves: ['wis', 'cha'],
    levelOne: {
      proficiencyBonus: 2,
      armorClass: 13,
      source: 'armor',
      maxHitPoints: 9,
      speed: 9,
      caster: { dc: 12, attack: 4, cantrips: 2, prepared: 2 },
      slots: none,
    },
    levelFive: {
      proficiencyBonus: 3,
      armorClass: 13,
      source: 'armor',
      maxHitPoints: 33,
      speed: 9,
      caster: { dc: 13, attack: 5, cantrips: 3, prepared: 6 },
      slots: none,
    },
  },
  {
    // No armor: 10 + Dex 2. Con +1: 6 + 1, then 4 x (4 + 1). Int +2.
    classId: 'wizard',
    scores: abilityScores(8, 14, 13, 15, 12, 10),
    gear: [],
    saves: ['int', 'wis'],
    levelOne: {
      proficiencyBonus: 2,
      armorClass: 12,
      source: 'unarmored',
      maxHitPoints: 7,
      speed: 9,
      caster: { dc: 12, attack: 4, cantrips: 3, prepared: 4 },
      slots: slots(2),
    },
    levelFive: {
      proficiencyBonus: 3,
      armorClass: 12,
      source: 'unarmored',
      maxHitPoints: 27,
      speed: 9,
      caster: { dc: 13, attack: 5, cantrips: 4, prepared: 9 },
      slots: slots(4, 3, 2),
    },
  },
];

const characterOf = (
  { classId, scores, gear }: ClassCase,
  level: number,
  overrides: Partial<Character> = {},
): Character =>
  makeCharacter({
    classes: [classLevels(classId, level)],
    baseAbilityScores: scores,
    equipment: gear.map(worn),
    ...overrides,
  });

describe('srdDerivation: every class at levels 1 and 5', () => {
  const rows = classCases.flatMap((entry) => [
    [`${entry.classId} 1`, entry, 1, entry.levelOne] as const,
    [`${entry.classId} 5`, entry, 5, entry.levelFive] as const,
  ]);

  it.each(rows)('%s', (_name, entry, level, expected) => {
    const stats = derive(characterOf(entry, level));
    expect(stats.totalLevel).toBe(level);
    expect(stats.proficiencyBonus).toBe(expected.proficiencyBonus);
    expect(stats.armorClass).toEqual({ value: expected.armorClass, source: expected.source });
    expect(stats.maxHitPoints).toBe(expected.maxHitPoints);
    expect(stats.speed).toBe(expected.speed);
    expect(stats.spellSlots).toEqual(expected.slots);
    expect(stats.spellcasting).toEqual(
      expected.caster === null
        ? []
        : [
            {
              classId: entry.classId,
              abilityId: expect.any(String),
              saveDc: expected.caster.dc,
              attackBonus: expected.caster.attack,
              cantripsKnown: expected.caster.cantrips,
              spellsPrepared: expected.caster.prepared,
            },
          ],
    );
    expect(
      stats.savingThrows.filter(({ proficient }) => proficient).map(({ abilityId }) => abilityId),
    ).toEqual(profile.abilities.map(({ id }) => id).filter((id) => entry.saves.includes(id)));
    expect(stats.initiative).toBe(Math.floor((entry.scores.dex - 10) / 2));
  });

  it.each([
    ['bard', 'cha'],
    ['cleric', 'wis'],
    ['druid', 'wis'],
    ['paladin', 'cha'],
    ['ranger', 'wis'],
    ['sorcerer', 'cha'],
    ['warlock', 'cha'],
    ['wizard', 'int'],
  ])('%s casts with %s', (classId, abilityId) => {
    const entry = classCases.find((candidate) => candidate.classId === classId) as ClassCase;
    expect(derive(characterOf(entry, 1)).spellcasting[0]?.abilityId).toBe(abilityId);
  });

  it('gives Pact Magic apart from the shared slots', () => {
    const warlock = classCases.find(({ classId }) => classId === 'warlock') as ClassCase;
    expect(derive(characterOf(warlock, 1)).pactMagic).toEqual({ slotLevel: 1, slots: 1 });
    expect(derive(characterOf(warlock, 2)).pactMagic).toEqual({ slotLevel: 1, slots: 2 });
    expect(derive(characterOf(warlock, 5)).pactMagic).toEqual({ slotLevel: 3, slots: 2 });
    expect(derive(characterOf(warlock, 11)).pactMagic).toEqual({ slotLevel: 5, slots: 3 });
    expect(derive(characterOf(warlock, 17)).pactMagic).toEqual({ slotLevel: 5, slots: 4 });
  });

  it('has no Pact Magic when the class table gives no slot at the level', () => {
    const noSlots = {
      ...profile,
      classes: profile.classes.map((entry) =>
        entry.spellcasting === null || entry.id !== 'warlock'
          ? entry
          : {
              ...entry,
              spellcasting: {
                ...entry.spellcasting,
                spellSlots: entry.spellcasting.spellSlots.map(() => slots()),
              },
            },
      ),
    };
    const warlock = makeCharacter({ classes: [classLevels('warlock', 3)] });
    expect(srdDerivation.derive(warlock, noSlots).pactMagic).toBeNull();
  });

  it('has no Pact Magic for the other classes', () => {
    for (const entry of classCases.filter(({ classId }) => classId !== 'warlock')) {
      expect(derive(characterOf(entry, 5)).pactMagic).toBeNull();
    }
  });
});

describe('srdDerivation: spell slots of a single caster', () => {
  const odd = {
    ...profile,
    classes: profile.classes.map((entry) =>
      entry.id !== 'wizard' || entry.spellcasting === null
        ? entry
        : {
            ...entry,
            spellcasting: {
              ...entry.spellcasting,
              spellSlots: entry.spellcasting.spellSlots.map(() => slots(7, 6)),
            },
          },
    ),
  };

  it('comes from the table of its class, and from the multiclass table only for several casters', () => {
    expect(
      srdDerivation.derive(makeCharacter({ classes: [classLevels('wizard', 1)] }), odd).spellSlots,
    ).toEqual(slots(7, 6));
    expect(
      srdDerivation.derive(
        makeCharacter({ classes: [classLevels('wizard', 1), classLevels('cleric', 1)] }),
        odd,
      ).spellSlots,
    ).toEqual(slots(3));
  });

  it('is a copy that the caller may change', () => {
    const stats = derive(makeCharacter({ classes: [classLevels('wizard', 1)] }));
    (stats.spellSlots as number[])[0] = 99;
    expect(derive(makeCharacter({ classes: [classLevels('wizard', 1)] })).spellSlots[0]).toBe(2);
    (derive(makeCharacter()).spellSlots as number[])[0] = 99;
    expect(derive(makeCharacter()).spellSlots).toEqual(slots());
  });
});

describe('srdDerivation: level 20', () => {
  const stats = derive(
    makeCharacter({
      classes: [classLevels('wizard', 20)],
      baseAbilityScores: abilityScores(8, 14, 13, 18, 12, 10),
      feats: [
        abilityScoreImprovement('wizard', 4, { int: 2 }),
        abilityScoreImprovement('wizard', 8, { int: 1, con: 1 }),
      ],
    }),
  );

  it('has the proficiency bonus, slots and spell numbers of level 20', () => {
    // Int 18 + 2 + 1, kept at the cap of 20 (+5).
    expect(stats.proficiencyBonus).toBe(6);
    expect(stats.spellSlots).toEqual([4, 3, 3, 3, 3, 2, 2, 1, 1]);
    expect(stats.spellcasting).toEqual([
      {
        classId: 'wizard',
        abilityId: 'int',
        saveDc: 19,
        attackBonus: 11,
        cantripsKnown: 5,
        spellsPrepared: 25,
      },
    ]);
  });

  it('adds the Constitution modifier to each of the 20 levels', () => {
    // Con 13 + 1 = 14 (+2): 6 + 2, then 19 x (4 + 2).
    expect(stats.maxHitPoints).toBe(122);
  });
});

describe('srdDerivation: abilities', () => {
  it('adds the increases of the background and of the levels to the base scores', () => {
    const stats = derive(
      makeCharacter({
        baseAbilityScores: abilityScores(10, 11, 12, 13, 14, 15),
        backgroundAbilityIncreases: { str: 2, dex: 1 },
        feats: [
          abilityScoreImprovement('fighter', 4, { str: 1, cha: 1 }),
          abilityScoreImprovement('fighter', 6, { str: 1 }),
        ],
      }),
    );
    expect(stats.abilities).toEqual([
      { id: 'str', score: 14, modifier: 2 },
      { id: 'dex', score: 12, modifier: 1 },
      { id: 'con', score: 12, modifier: 1 },
      { id: 'int', score: 13, modifier: 1 },
      { id: 'wis', score: 14, modifier: 2 },
      { id: 'cha', score: 16, modifier: 3 },
    ]);
  });

  it.each([
    [1, -5],
    [2, -4],
    [3, -4],
    [8, -1],
    [9, -1],
    [10, 0],
    [11, 0],
    [12, 1],
    [19, 4],
    [20, 5],
    [29, 9],
    [30, 10],
  ])('turns a score of %i into a modifier of %i', (score, modifier) => {
    const stats = derive(
      makeCharacter({ baseAbilityScores: abilityScores(score, 10, 10, 10, 10, 10) }),
    );
    expect(stats.abilities[0]).toEqual({ id: 'str', score, modifier });
  });

  it('does not cap scores, as checking them belongs to creation', () => {
    const stats = derive(
      makeCharacter({ baseAbilityScores: abilityScores(30, 10, 10, 10, 10, 10) }),
    );
    expect(stats.abilities[0]?.score).toBe(30);
  });
});

describe('srdDerivation: armor class', () => {
  const ac = (
    gear: readonly EquipmentEntry[],
    dex: number,
    classId = 'fighter',
    extra: Partial<Character> = {},
  ) =>
    derive(
      makeCharacter({
        classes: [classLevels(classId, 1)],
        baseAbilityScores: abilityScores(10, dex, 10, 10, 10, 10),
        equipment: gear,
        ...extra,
      }),
    ).armorClass;

  it('is 10 plus Dexterity without armor', () => {
    expect(ac([], 14)).toEqual({ value: 12, source: 'unarmored' });
    expect(ac([], 7)).toEqual({ value: 8, source: 'unarmored' });
  });

  it('adds the whole Dexterity modifier to light armor', () => {
    expect(ac([worn('leather-armor')], 18)).toEqual({ value: 15, source: 'armor' });
    expect(ac([worn('leather-armor')], 8)).toEqual({ value: 10, source: 'armor' });
  });

  it('caps the Dexterity modifier of medium armor at 2', () => {
    expect(ac([worn('breastplate')], 16).value).toBe(16);
    expect(ac([worn('breastplate')], 14).value).toBe(16);
    expect(ac([worn('breastplate')], 13).value).toBe(15);
    expect(ac([worn('breastplate')], 8).value).toBe(13);
  });

  it('gives heavy armor no Dexterity, a bonus or a penalty', () => {
    expect(ac([worn('chain-mail')], 18)).toEqual({ value: 16, source: 'armor' });
    expect(ac([worn('chain-mail')], 6)).toEqual({ value: 16, source: 'armor' });
    expect(ac([worn('ring-mail')], 12).value).toBe(14);
  });

  it('tells heavy armor by its category, not by a cap of 0', () => {
    const armored = (id: string, overrides: object): RuleProfile => ({
      ...profile,
      armors: profile.armors.map((armor) => (armor.id === id ? { ...armor, ...overrides } : armor)),
    });
    const wearing = (armor: string, against: RuleProfile, dex: number) =>
      srdDerivation.derive(
        makeCharacter({
          baseAbilityScores: abilityScores(15, dex, 10, 10, 10, 10),
          equipment: [worn(armor)],
        }),
        against,
      ).armorClass.value;
    expect(wearing('chain-mail', armored('chain-mail', { dexCap: null }), 18)).toBe(16);
    expect(wearing('chain-mail', armored('chain-mail', { dexCap: 5 }), 18)).toBe(16);
    expect(wearing('leather-armor', armored('leather-armor', { dexCap: 0 }), 14)).toBe(11);
    expect(wearing('leather-armor', armored('leather-armor', { dexCap: 0 }), 8)).toBe(10);
  });

  it('adds the shield bonus on top of the armor, or of no armor', () => {
    expect(ac([worn('chain-mail'), worn('shield')], 10).value).toBe(18);
    expect(ac([worn('shield')], 14)).toEqual({ value: 14, source: 'unarmored' });
  });

  it('ignores what is carried but not worn', () => {
    const gear = [carried('plate-armor'), worn('leather-armor'), carried('shield'), worn('dagger')];
    expect(ac(gear, 14)).toEqual({ value: 13, source: 'armor' });
  });

  it('gives no shield bonus to a class that is not trained with shields', () => {
    expect(ac([worn('shield')], 14, 'sorcerer')).toEqual({ value: 12, source: 'unarmored' });
    expect(ac([worn('shield')], 14, 'bard').value).toBe(12);
  });

  it('gives the shield bonus to a class trained by multiclassing, not to the first class only', () => {
    const wizardFirst = { classes: [classLevels('wizard', 1), classLevels('fighter', 1)] };
    expect(ac([worn('shield')], 10, 'wizard', wizardFirst).value).toBe(12);
    const fighterFirst = { classes: [classLevels('fighter', 1), classLevels('wizard', 1)] };
    expect(ac([worn('shield')], 10, 'fighter', fighterFirst).value).toBe(12);
    const barbarianSecond = { classes: [classLevels('wizard', 1), classLevels('barbarian', 1)] };
    expect(ac([worn('shield')], 10, 'wizard', barbarianSecond).value).toBe(12);
    const notTrained = { classes: [classLevels('wizard', 1), classLevels('sorcerer', 1)] };
    expect(ac([worn('shield')], 10, 'wizard', notTrained).value).toBe(10);
  });

  it('takes the training of the first class from the class, and of the others from multiclassing', () => {
    const shieldIn = (
      classId: string,
      multiclassShield: boolean,
      own: readonly ArmorCategory[],
    ) => ({
      ...profile,
      classes: profile.classes.map((entry) =>
        entry.id === classId ? { ...entry, armorProficiencies: own } : entry,
      ),
      multiclassing: {
        ...profile.multiclassing,
        classes: profile.multiclassing.classes.map((entry) =>
          entry.classId === classId
            ? {
                ...entry,
                proficiencies: {
                  ...entry.proficiencies,
                  armorCategories: multiclassShield ? ['shield' as const] : [],
                },
              }
            : entry,
        ),
      },
    });
    const withShield = (classes: Character['classes'], against: RuleProfile) =>
      srdDerivation.derive(makeCharacter({ classes, equipment: [worn('shield')] }), against)
        .armorClass.value;
    expect(withShield([classLevels('wizard', 1)], shieldIn('wizard', true, []))).toBe(10);
    expect(withShield([classLevels('wizard', 1)], shieldIn('wizard', false, ['shield']))).toBe(12);
    expect(
      withShield(
        [classLevels('fighter', 1), classLevels('wizard', 1)],
        shieldIn('wizard', true, []),
      ),
    ).toBe(12);
    expect(
      withShield(
        [classLevels('fighter', 1), classLevels('wizard', 1)],
        shieldIn('wizard', false, []),
      ),
    ).toBe(12);
  });

  describe('Unarmored Defense', () => {
    const scores = abilityScores(10, 14, 16, 10, 12, 10);
    const as = (classId: string, gear: readonly EquipmentEntry[], values = scores) =>
      derive(
        makeCharacter({
          classes: [classLevels(classId, 1)],
          baseAbilityScores: values,
          equipment: gear,
        }),
      ).armorClass;

    it('lets the barbarian add Constitution, with a shield too', () => {
      // 10 + Dex 2 + Con 3.
      expect(as('barbarian', [])).toEqual({ value: 15, source: 'unarmored-defense' });
      expect(as('barbarian', [worn('shield')])).toEqual({ value: 17, source: 'unarmored-defense' });
    });

    it('lets the monk add Wisdom, without armor or shield', () => {
      // 10 + Dex 2 + Wis 1.
      expect(as('monk', [])).toEqual({ value: 13, source: 'unarmored-defense' });
      expect(as('monk', [worn('shield')])).toEqual({ value: 12, source: 'unarmored' });
    });

    it('is lost when armor is worn', () => {
      expect(as('barbarian', [worn('leather-armor')])).toEqual({ value: 13, source: 'armor' });
      expect(as('monk', [worn('leather-armor')])).toEqual({ value: 13, source: 'armor' });
    });

    it('keeps the plain base when the defense would give less', () => {
      const weak = abilityScores(10, 14, 8, 10, 8, 10);
      expect(as('barbarian', [], weak)).toEqual({ value: 12, source: 'unarmored' });
      expect(as('monk', [], weak)).toEqual({ value: 12, source: 'unarmored' });
    });

    it('does not call it a defense when it only ties the plain base', () => {
      const even = abilityScores(10, 14, 10, 10, 10, 10);
      expect(as('barbarian', [], even)).toEqual({ value: 12, source: 'unarmored' });
    });

    it('takes the best of the defenses of a multiclass character', () => {
      const classes = (first: string, second: string) =>
        derive(
          makeCharacter({
            classes: [classLevels(first, 1), classLevels(second, 1)],
            baseAbilityScores: abilityScores(10, 14, 16, 10, 12, 10),
          }),
        ).armorClass;
      expect(classes('monk', 'barbarian')).toEqual({ value: 15, source: 'unarmored-defense' });
      expect(classes('barbarian', 'monk')).toEqual({ value: 15, source: 'unarmored-defense' });
      const wiser = derive(
        makeCharacter({
          classes: [classLevels('barbarian', 1), classLevels('monk', 1)],
          baseAbilityScores: abilityScores(10, 14, 10, 10, 18, 10),
        }),
      );
      expect(wiser.armorClass).toEqual({ value: 16, source: 'unarmored-defense' });
    });

    it('does not apply to a class without it', () => {
      expect(as('fighter', [])).toEqual({ value: 12, source: 'unarmored' });
    });

    it('applies the shield rule of each class: a shield voids the monk, not the barbarian', () => {
      const both = derive(
        makeCharacter({
          classes: [classLevels('monk', 1), classLevels('barbarian', 1)],
          baseAbilityScores: abilityScores(10, 14, 16, 10, 12, 10),
          equipment: [worn('shield')],
        }),
      );
      // Barbarian 15 + shield 2 (trained by multiclassing the barbarian: light, medium, shield).
      expect(both.armorClass).toEqual({ value: 17, source: 'unarmored-defense' });
    });
  });
});

describe('srdDerivation: hit points', () => {
  const hp = (classes: Character['classes'], con: number) =>
    derive(makeCharacter({ classes, baseAbilityScores: abilityScores(10, 10, con, 10, 10, 10) }))
      .maxHitPoints;

  it('has the maximum of the die at level 1 and the fixed value of the class after', () => {
    expect(hp([classLevels('wizard', 1)], 10)).toBe(6);
    expect(hp([classLevels('wizard', 2)], 10)).toBe(10);
    expect(hp([classLevels('barbarian', 3)], 10)).toBe(26);
  });

  it('adds the Constitution modifier to every level', () => {
    expect(hp([classLevels('fighter', 3)], 14)).toBe(10 + 2 + 2 * (6 + 2));
    expect(hp([classLevels('fighter', 3)], 8)).toBe(10 - 1 + 2 * (6 - 1));
  });

  it('takes the rolled hit points instead of the fixed value, from level 2 in the first class', () => {
    const rolled = classLevels('fighter', 4, { hitPointRolls: [3, 9] });
    // 10 + 2, then 3 + 2, 9 + 2 and the fixed 6 + 2.
    expect(hp([rolled], 14)).toBe(12 + 5 + 11 + 8);
  });

  it('never gains less than 1 hit point from a level after the first', () => {
    const unlucky = classLevels('wizard', 3, { hitPointRolls: [1, 2] });
    // Con 3 is -4: 6 - 4 = 2, then max(1, 1 - 4) and max(1, 2 - 4).
    expect(hp([unlucky], 3)).toBe(2 + 1 + 1);
    expect(hp([classLevels('wizard', 2)], 3)).toBe(2 + 1);
    // A gain of exactly 1 is kept.
    expect(hp([classLevels('wizard', 2, { hitPointRolls: [5] })], 3)).toBe(2 + 1);
    expect(hp([classLevels('wizard', 2, { hitPointRolls: [6] })], 3)).toBe(2 + 2);
  });

  it('adds up each class of a multiclass character, with the maximum only for the first level', () => {
    // Paladin first: 10 + 2, 6 + 2. Sorcerer: 4 + 2 on each of its 3 levels.
    const classes = [classLevels('paladin', 2), classLevels('sorcerer', 3)];
    expect(hp(classes, 14)).toBe(12 + 8 + 3 * 6);
  });

  it('counts the rolls of a later class from its first level', () => {
    const classes = [
      classLevels('paladin', 1),
      classLevels('sorcerer', 2, { hitPointRolls: [1, 4] }),
    ];
    // Paladin 10 + 2; sorcerer first level rolled 1 + 2, second level rolled 4 + 2.
    expect(hp(classes, 14)).toBe(12 + 3 + 6);
  });
});

describe('srdDerivation: speed and initiative', () => {
  const speedOf = (overrides: Partial<Character>) =>
    derive(
      makeCharacter({ baseAbilityScores: abilityScores(10, 10, 10, 10, 10, 10), ...overrides }),
    ).speed;

  it('is the speed of the species', () => {
    expect(speedOf({ speciesId: 'human' })).toBe(9);
    expect(speedOf({ speciesId: 'goliath' })).toBe(10.5);
  });

  it('takes 3 m off heavy armor that asks for more Strength than the character has', () => {
    const gear = { equipment: [worn('plate-armor')] };
    expect(speedOf({ ...gear, baseAbilityScores: abilityScores(14, 10, 10, 10, 10, 10) })).toBe(6);
    expect(speedOf({ ...gear, baseAbilityScores: abilityScores(15, 10, 10, 10, 10, 10) })).toBe(9);
    expect(speedOf({ ...gear, baseAbilityScores: abilityScores(16, 10, 10, 10, 10, 10) })).toBe(9);
  });

  it('does not penalise armor that asks for no Strength', () => {
    expect(speedOf({ equipment: [worn('ring-mail')] })).toBe(9);
    expect(speedOf({ equipment: [worn('leather-armor')] })).toBe(9);
  });

  it('measures the Strength requirement with the increases', () => {
    const character = makeCharacter({
      equipment: [worn('chain-mail')],
      baseAbilityScores: abilityScores(12, 10, 10, 10, 10, 10),
      backgroundAbilityIncreases: { str: 1 },
    });
    expect(derive(character).speed).toBe(9);
  });

  it('adds the Unarmored Movement of the monk only without armor or shield', () => {
    const monk = (level: number, gear: readonly EquipmentEntry[]) =>
      speedOf({ classes: [classLevels('monk', level)], equipment: gear });
    expect(monk(1, [])).toBe(9);
    expect(monk(2, [])).toBe(12);
    expect(monk(6, [])).toBe(13.5);
    expect(monk(10, [])).toBe(15);
    expect(monk(18, [])).toBe(18);
    expect(monk(6, [worn('leather-armor')])).toBe(9);
    expect(monk(6, [worn('shield')])).toBe(9);
    expect(monk(6, [carried('shield'), carried('leather-armor')])).toBe(13.5);
  });

  it('adds the movement of a monk level to a multiclass character', () => {
    expect(speedOf({ classes: [classLevels('fighter', 3), classLevels('monk', 2)] })).toBe(12);
  });

  it('is the Dexterity modifier for initiative', () => {
    const initiative = (dex: number) =>
      derive(makeCharacter({ baseAbilityScores: abilityScores(10, dex, 10, 10, 10, 10) }))
        .initiative;
    expect(initiative(16)).toBe(3);
    expect(initiative(9)).toBe(-1);
  });
});

describe('srdDerivation: saving throws and skills', () => {
  const rogue = makeCharacter({
    classes: [classLevels('rogue', 5)],
    baseAbilityScores: abilityScores(10, 16, 12, 14, 13, 8),
    proficiencies: {
      skillIds: ['stealth', 'perception', 'insight'],
      expertiseSkillIds: ['stealth', 'insight'],
      toolIds: [],
      backgroundToolId: null,
      languageIds: [],
      weaponIds: [],
    },
  });
  const stats = derive(rogue);
  const skill = (id: string) => stats.skills.find(({ skillId }) => skillId === id);

  it('adds the proficiency bonus to the saves of the first class only', () => {
    expect(stats.savingThrows).toEqual([
      { abilityId: 'str', proficient: false, bonus: 0 },
      { abilityId: 'dex', proficient: true, bonus: 6 },
      { abilityId: 'con', proficient: false, bonus: 1 },
      { abilityId: 'int', proficient: true, bonus: 5 },
      { abilityId: 'wis', proficient: false, bonus: 1 },
      { abilityId: 'cha', proficient: false, bonus: -1 },
    ]);
    const multiclass = derive(
      makeCharacter({ classes: [classLevels('rogue', 1), classLevels('fighter', 1)] }),
    );
    expect(multiclass.savingThrows.filter((save) => save.proficient)).toHaveLength(2);
  });

  it('lists every skill of the profile with its ability', () => {
    expect(stats.skills).toHaveLength(18);
    expect(skill('athletics')).toMatchObject({ abilityId: 'str' });
    expect(skill('stealth')).toMatchObject({ abilityId: 'dex' });
    expect(skill('arcana')).toMatchObject({ abilityId: 'int' });
  });

  it('adds nothing without proficiency, the bonus with it and double with expertise', () => {
    expect(skill('acrobatics')).toEqual({
      skillId: 'acrobatics',
      abilityId: 'dex',
      proficiency: 'none',
      bonus: 3,
    });
    // Proficiency bonus 3.
    expect(skill('perception')).toMatchObject({ proficiency: 'proficient', bonus: 1 + 3 });
    expect(skill('stealth')).toMatchObject({ proficiency: 'expertise', bonus: 3 + 6 });
    expect(skill('insight')).toMatchObject({ proficiency: 'expertise', bonus: 1 + 6 });
  });

  it('has the skills the background gives as proficient', () => {
    // The soldier is proficient in Athletics and Intimidation.
    expect(skill('athletics')).toMatchObject({ proficiency: 'proficient', bonus: 0 + 3 });
    expect(skill('intimidation')).toMatchObject({ proficiency: 'proficient', bonus: -1 + 3 });
  });

  it('is 10 plus Perception for passive Perception', () => {
    expect(stats.passivePerception).toBe(10 + 1 + 3);
    const untrained = derive(
      makeCharacter({ baseAbilityScores: abilityScores(10, 10, 10, 10, 8, 10) }),
    );
    expect(untrained.passivePerception).toBe(9);
  });
});

describe('srdDerivation: multiclass spellcasting', () => {
  const stats = derive(
    makeCharacter({
      classes: [classLevels('paladin', 2), classLevels('sorcerer', 3)],
      baseAbilityScores: abilityScores(14, 10, 14, 8, 10, 16),
    }),
  );

  it('uses the multiclass table with half of the paladin levels, rounded up', () => {
    // Caster level 1 + 3 = 4.
    expect(stats.totalLevel).toBe(5);
    expect(stats.proficiencyBonus).toBe(3);
    expect(stats.spellSlots).toEqual(slots(4, 3));
  });

  it('keeps the numbers of each class apart', () => {
    expect(stats.spellcasting).toEqual([
      {
        classId: 'paladin',
        abilityId: 'cha',
        saveDc: 14,
        attackBonus: 6,
        cantripsKnown: 0,
        spellsPrepared: 3,
      },
      {
        classId: 'sorcerer',
        abilityId: 'cha',
        saveDc: 14,
        attackBonus: 6,
        cantripsKnown: 4,
        spellsPrepared: 6,
      },
    ]);
    expect(stats.maxHitPoints).toBe(12 + 8 + 3 * 6);
  });

  const slotsFor = (...classes: Character['classes'][number][]) =>
    derive(makeCharacter({ classes })).spellSlots;

  it('adds full casters level by level', () => {
    expect(slotsFor(classLevels('wizard', 3), classLevels('cleric', 2))).toEqual(slots(4, 3, 2));
    expect(slotsFor(classLevels('sorcerer', 1), classLevels('wizard', 1))).toEqual(slots(3));
  });

  it('rounds half levels up for each half caster on its own', () => {
    expect(slotsFor(classLevels('paladin', 1), classLevels('ranger', 1))).toEqual(slots(3));
    expect(slotsFor(classLevels('paladin', 3), classLevels('ranger', 3))).toEqual(slots(4, 3));
    expect(slotsFor(classLevels('paladin', 5), classLevels('wizard', 1))).toEqual(slots(4, 3));
  });

  it('ignores the classes that cast nothing', () => {
    expect(slotsFor(classLevels('fighter', 4), classLevels('wizard', 2))).toEqual(slots(3));
    expect(slotsFor(classLevels('fighter', 4), classLevels('monk', 2))).toEqual(slots());
  });

  it('uses the table of the class for a single caster, whatever its position', () => {
    expect(slotsFor(classLevels('fighter', 4), classLevels('paladin', 5))).toEqual(slots(4, 2));
    expect(slotsFor(classLevels('paladin', 5), classLevels('rogue', 1))).toEqual(slots(4, 2));
  });

  it('leaves Pact Magic out of the shared slots and out of the caster level', () => {
    const mixed = derive(
      makeCharacter({
        classes: [classLevels('paladin', 1), classLevels('warlock', 2)],
        baseAbilityScores: abilityScores(10, 10, 10, 10, 10, 14),
      }),
    );
    expect(mixed.spellSlots).toEqual(slots(2));
    expect(mixed.pactMagic).toEqual({ slotLevel: 1, slots: 2 });
    expect(mixed.spellcasting.map(({ classId }) => classId)).toEqual(['paladin', 'warlock']);
    const alone = derive(
      makeCharacter({ classes: [classLevels('warlock', 3), classLevels('wizard', 2)] }),
    );
    expect(alone.spellSlots).toEqual(slots(3));
    expect(alone.pactMagic).toEqual({ slotLevel: 2, slots: 2 });
  });
});

describe('srdDerivation: spells of the species', () => {
  it('has none without a chosen ability', () => {
    expect(derive(makeCharacter()).innateSpellcasting).toBeNull();
  });

  it('works out the save DC and the attack bonus of the chosen ability', () => {
    const stats = derive(
      makeCharacter({
        speciesId: 'elf',
        speciesSpellcastingAbility: 'wis',
        baseAbilityScores: abilityScores(10, 10, 10, 10, 16, 10),
      }),
    );
    expect(stats.innateSpellcasting).toEqual({
      abilityId: 'wis',
      saveDc: 8 + 2 + 3,
      attackBonus: 5,
    });
  });
});
