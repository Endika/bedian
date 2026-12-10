import { describe, expect, it } from 'vitest';
import {
  classLevels,
  featureLevels,
  mapProgression,
  mapSpellcasting,
  mapWeaponMastery,
} from '../../../../src/content/srd-5.2/mapping/classTables';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import type { RawClass, RawLevel } from '../../../../src/content/srd-5.2/mapping/raw';
import { realGlossary } from './realGlossary';

type Specific = NonNullable<RawLevel['class_specific']>;

const level = (classId: string, number: number, extra: Partial<RawLevel> = {}): RawLevel => ({
  level: number,
  prof_bonus: 2,
  class: { index: classId },
  ...extra,
});

const levelsOf = (
  classId: string,
  extra: (number: number) => Partial<RawLevel> = () => ({}),
): RawLevel[] => Array.from({ length: 20 }, (_, i) => level(classId, i + 1, extra(i + 1)));

const rowsWith = (classId: string, specific: (number: number) => Specific): RawLevel[] =>
  levelsOf(classId, (number) => ({ class_specific: specific(number) }));

describe('classLevels', () => {
  it('returns the twenty rows of the class in level order, without subclass rows or other classes', () => {
    const rows = [
      ...levelsOf('bard').reverse(),
      ...levelsOf('wizard'),
      level('bard', 3, { subclass: { index: 'lore' } }),
    ];
    const found = classLevels('bard', rows);
    expect(found.map((row) => row.level)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(found.every((row) => row.class?.index === 'bard' && row.subclass === undefined)).toBe(
      true,
    );
  });

  it('does not change the list it is given', () => {
    const rows = levelsOf('bard').reverse();
    classLevels('bard', rows);
    expect(rows[0]?.level).toBe(20);
  });

  it.each([
    ['a missing level', levelsOf('bard').slice(1)],
    ['a repeated level', [...levelsOf('bard').slice(0, 19), level('bard', 19)]],
    ['an extra level', [...levelsOf('bard'), level('bard', 21)]],
    ['a gap', [...levelsOf('bard').slice(0, 5), ...levelsOf('bard').slice(6), level('bard', 22)]],
  ])('rejects %s', (_name, rows) => {
    expect(() => classLevels('bard', rows)).toThrow(
      'Class "bard" needs one level row for each of the 20 levels',
    );
  });
});

describe('mapProgression', () => {
  const column = (value: (n: number) => number | { dice_count: number; dice_value: number }) =>
    Array.from({ length: 20 }, (_, i) => value(i + 1));

  it.each<
    [
      string,
      string,
      string,
      string,
      string,
      number | { dice_count: number; dice_value: number },
      number,
    ]
  >([
    ['barbarian', 'rage_count', 'rages', 'N.º de furias', 'count', 4, 4],
    ['barbarian', 'rage_damage_bonus', 'rage-damage', 'Daño por furia', 'bonus', 3, 3],
    ['bard', 'bardic_inspiration_die', 'bardic-inspiration-die', 'Dado bárdico', 'die', 8, 8],
    [
      'cleric',
      'channel_divinity_charges',
      'channel-divinity',
      'Canalizar divinidad',
      'count',
      2,
      2,
    ],
    ['druid', 'wild_shape_uses', 'wild-shape', 'Forma salvaje', 'count', 3, 3],
    ['fighter', 'second_wind_uses', 'second-wind', 'Tomar aliento', 'count', 3, 3],
    ['monk', 'martial_arts_die', 'martial-arts-die', 'Artes marciales', 'die', 10, 10],
    ['monk', 'focus_points', 'focus-points', 'Puntos de concentración', 'count', 7, 7],
    [
      'paladin',
      'channel_divinity_charges',
      'channel-divinity',
      'Canalizar divinidad',
      'count',
      3,
      3,
    ],
    ['ranger', 'favored_enemies', 'favored-enemy', 'Enemigo predilecto', 'count', 4, 4],
    [
      'rogue',
      'sneak_attack',
      'sneak-attack',
      'Ataque furtivo',
      'd6',
      { dice_count: 5, dice_value: 6 },
      5,
    ],
    ['sorcerer', 'sorcery_points', 'sorcery-points', 'Puntos de hechicería', 'count', 9, 9],
    [
      'warlock',
      'eldritch_invocations',
      'eldritch-invocations',
      'Invocaciones sobrenaturales',
      'count',
      5,
      5,
    ],
  ])('maps the %s column %s', (classId, key, id, name, unit, raw, expected) => {
    const siblings: Record<string, Specific> = {
      barbarian: { rage_count: 2, rage_damage_bonus: 2 },
      monk: { martial_arts_die: 6, focus_points: 0, unarmored_movement_bonus: 0 },
    };
    const rows = rowsWith(classId, () => ({ ...siblings[classId], [key]: raw }));
    const found = mapProgression(classId, rows, realGlossary, []).find((entry) => entry.id === id);
    expect(found).toEqual({ id, name, unit, values: column(() => expected) });
  });

  it('keeps the order of the SRD table columns', () => {
    const monk = rowsWith('monk', () => ({
      martial_arts_die: 6,
      focus_points: 0,
      unarmored_movement_bonus: 0,
    }));
    expect(mapProgression('monk', monk, realGlossary, []).map((entry) => entry.id)).toEqual([
      'martial-arts-die',
      'focus-points',
      'unarmored-movement',
    ]);
    const barbarian = rowsWith('barbarian', () => ({ rage_count: 2, rage_damage_bonus: 2 }));
    expect(
      mapProgression('barbarian', barbarian, realGlossary, []).map((entry) => entry.id),
    ).toEqual(['rages', 'rage-damage']);
  });

  it('keeps the values level by level', () => {
    const rows = rowsWith('cleric', (n) => ({ channel_divinity_charges: n }));
    expect(mapProgression('cleric', rows, realGlossary, [])[0]?.values).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
  });

  it('converts the unarmored movement from feet to metres', () => {
    const rows = rowsWith('monk', (n) => ({
      martial_arts_die: 6,
      focus_points: 0,
      unarmored_movement_bonus: n === 2 ? 10 : n === 6 ? 15 : 0,
    }));
    const movement = mapProgression('monk', rows, realGlossary, [])[2];
    expect(movement).toMatchObject({ id: 'unarmored-movement', unit: 'metres' });
    expect(movement?.values.slice(0, 7)).toEqual([0, 3, 0, 0, 0, 4.5, 0]);
  });

  it('has no columns for the wizard', () => {
    expect(mapProgression('wizard', levelsOf('wizard'), realGlossary, [])).toEqual([]);
  });

  it('refuses a class without defined columns', () => {
    expect(() => mapProgression('artificer', levelsOf('artificer'), realGlossary, [])).toThrow(
      'No class table columns are defined for class "artificer"',
    );
  });

  it('refuses a level row without any class table', () => {
    const rows = levelsOf('cleric', (n) =>
      n === 2 ? {} : { class_specific: { channel_divinity_charges: 2 } },
    );
    expect(() => mapProgression('cleric', rows, realGlossary, [])).toThrow(
      'Class "cleric" level 2 has no "channel_divinity_charges" value',
    );
  });

  it('refuses a missing value', () => {
    const rows = rowsWith('cleric', (n) => (n === 4 ? {} : { channel_divinity_charges: 2 }));
    expect(() => mapProgression('cleric', rows, realGlossary, [])).toThrow(
      'Class "cleric" level 4 has no "channel_divinity_charges" value',
    );
  });

  it('refuses data it does not map', () => {
    const rows = rowsWith('cleric', (n) => ({
      channel_divinity_charges: 2,
      ...(n === 9 ? { turn_undead: 1 } : {}),
    }));
    expect(() => mapProgression('cleric', rows, realGlossary, [])).toThrow(
      'Class "cleric" level 9 has unmapped data "turn_undead"',
    );
  });

  it('refuses a column that is not a number', () => {
    const rows = rowsWith('cleric', (n) => ({
      channel_divinity_charges: n === 2 ? { dice_count: 1, dice_value: 6 } : 2,
    }));
    expect(() => mapProgression('cleric', rows, realGlossary, [])).toThrow(
      'Class "cleric" level 2 "channel_divinity_charges" is not a number',
    );
  });

  it.each([
    ['dice other than d6', { dice_count: 1, dice_value: 8 }, 'is not a number of d6'],
    ['a plain number', 3, 'is not dice'],
  ])('refuses a sneak attack of %s', (_name, value, message) => {
    const rows = rowsWith('rogue', () => ({ sneak_attack: value }));
    expect(() => mapProgression('rogue', rows, realGlossary, [])).toThrow(
      `Class "rogue" level 1 "sneak_attack" ${message}`,
    );
  });

  describe('extra columns', () => {
    const metamagic = {
      id: 'metamagic',
      unit: 'count' as const,
      values: [0, 2, ...Array(18).fill(4)],
    };
    const sorcerer = () => rowsWith('sorcerer', () => ({ sorcery_points: 2 }));

    it('adds the columns of the fix data after those of the table', () => {
      expect(mapProgression('sorcerer', sorcerer(), realGlossary, [metamagic])).toEqual([
        {
          id: 'sorcery-points',
          name: 'Puntos de hechicería',
          unit: 'count',
          values: column(() => 2),
        },
        { id: 'metamagic', name: 'Metamagia', unit: 'count', values: metamagic.values },
      ]);
    });

    it('refuses a column that does not have a value for each level', () => {
      const short = { ...metamagic, values: [0, 2] };
      expect(() => mapProgression('sorcerer', sorcerer(), realGlossary, [short])).toThrow(
        'Class "sorcerer" cannot take the extra table column "metamagic"',
      );
      const long = { ...metamagic, values: [...metamagic.values, 4] };
      expect(() => mapProgression('sorcerer', sorcerer(), realGlossary, [long])).toThrow(
        'Class "sorcerer" cannot take the extra table column "metamagic"',
      );
    });

    it('refuses a column the table already has', () => {
      const taken = { ...metamagic, id: 'sorcery-points' };
      expect(() => mapProgression('sorcerer', sorcerer(), realGlossary, [taken])).toThrow(
        'Class "sorcerer" cannot take the extra table column "sorcery-points"',
      );
    });

    it('refuses a column the table has among several', () => {
      const barbarian = rowsWith('barbarian', () => ({ rage_count: 2, rage_damage_bonus: 2 }));
      const column = { id: 'rage-damage', unit: 'count' as const, values: Array(20).fill(1) };
      expect(() => mapProgression('barbarian', barbarian, realGlossary, [column])).toThrow(
        'Class "barbarian" cannot take the extra table column "rage-damage"',
      );
    });

    it('refuses a column the glossary has no name for', () => {
      const unnamed = { ...metamagic, id: 'unnamed' };
      expect(() => mapProgression('sorcerer', sorcerer(), realGlossary, [unnamed])).toThrow(
        MissingTranslationError,
      );
    });
  });

  it('ignores the weapon mastery column, which has its own table', () => {
    const rows = rowsWith('fighter', () => ({ second_wind_uses: 2, weapon_mastery: 3 }));
    expect(mapProgression('fighter', rows, realGlossary, []).map((entry) => entry.id)).toEqual([
      'second-wind',
    ]);
  });
});

describe('mapWeaponMastery', () => {
  const fixedMastery = { paladin: 2, ranger: 2, rogue: 2 };

  it('reads the column when the data has it', () => {
    const rows = rowsWith('fighter', (n) => ({ weapon_mastery: n < 4 ? 3 : 4 }));
    expect(mapWeaponMastery('fighter', rows, true, fixedMastery)).toEqual([
      3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4,
    ]);
  });

  it.each(['paladin', 'ranger', 'rogue'])('gives the %s two weapons from level 1', (classId) => {
    expect(mapWeaponMastery(classId, levelsOf(classId), true, fixedMastery)).toEqual(
      Array(20).fill(2),
    );
  });

  it.each(['paladin', 'ranger', 'rogue'])(
    'refuses a fixed number of weapons for the %s once the data has the column',
    (classId) => {
      const rows = rowsWith(classId, () => ({ weapon_mastery: 2 }));
      expect(() => mapWeaponMastery(classId, rows, true, fixedMastery)).toThrow(
        `Class "${classId}" now has a Weapon Mastery column; its fixed number of weapons must go`,
      );
    },
  );

  it('gives no weapons to a class without the feature', () => {
    expect(mapWeaponMastery('wizard', levelsOf('wizard'), false, fixedMastery)).toEqual(
      Array(20).fill(0),
    );
  });

  it('refuses a class that has the feature and no number of weapons', () => {
    expect(() => mapWeaponMastery('bard', levelsOf('bard'), true, fixedMastery)).toThrow(
      'Class "bard" has Weapon Mastery but no number of weapons',
    );
  });

  it('refuses a column with a gap or a value that is not a number', () => {
    const gap = rowsWith('fighter', (n) => (n === 2 ? {} : { weapon_mastery: 3 }));
    expect(() => mapWeaponMastery('fighter', gap, true, fixedMastery)).toThrow(
      'Class "fighter" level 2 has no "weapon_mastery" value',
    );
    const text = rowsWith('fighter', (n) => ({
      weapon_mastery: n === 3 ? { dice_count: 1, dice_value: 6 } : 3,
    }));
    expect(() => mapWeaponMastery('fighter', text, true, fixedMastery)).toThrow(
      'Class "fighter" level 3 "weapon_mastery" is not a number',
    );
  });
});

describe('mapSpellcasting', () => {
  const rawClass = (index: string, ability?: string): RawClass =>
    ({
      index,
      ...(ability && { spellcasting: { spellcasting_ability: { index: ability } } }),
    }) as RawClass;

  const slots = (n: number): Record<string, number> =>
    Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`spell_slots_level_${i + 1}`, n + i]));

  const rowsOf = (
    classId: string,
    table: (n: number) => Record<string, number> | undefined,
  ): RawLevel[] =>
    levelsOf(classId, (n) => {
      const spellcasting = table(n);
      return spellcasting ? { spellcasting } : {};
    });

  const full = (n: number): Record<string, number> => ({
    cantrips_known: n,
    prepared_spells: n * 2,
    ...slots(n),
  });

  it('has none for a class without the ability and tables', () => {
    expect(mapSpellcasting(rawClass('fighter'), levelsOf('fighter'))).toBeNull();
  });

  it('maps the ability, the three tables and the nine slot levels', () => {
    const spellcasting = mapSpellcasting(rawClass('wizard', 'int'), rowsOf('wizard', full));
    expect(spellcasting?.ability).toBe('int');
    expect(spellcasting?.cantripsKnown).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(spellcasting?.spellsPrepared).toEqual(Array.from({ length: 20 }, (_, i) => (i + 1) * 2));
    expect(spellcasting?.spellSlots).toHaveLength(20);
    expect(spellcasting?.spellSlots[0]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(spellcasting?.spellSlots[19]).toEqual([20, 21, 22, 23, 24, 25, 26, 27, 28]);
  });

  it('lets only the warlock recover its slots after a short rest', () => {
    expect(
      mapSpellcasting(rawClass('warlock', 'cha'), rowsOf('warlock', full))?.recoversOnShortRest,
    ).toBe(true);
    expect(
      mapSpellcasting(rawClass('bard', 'cha'), rowsOf('bard', full))?.recoversOnShortRest,
    ).toBe(false);
  });

  it('refuses spell tables on a single row of a class without an ability', () => {
    const rows = rowsOf('fighter', (n) => (n === 9 ? full(n) : undefined));
    expect(() => mapSpellcasting(rawClass('fighter'), rows)).toThrow(
      'Class "fighter" has spell tables but no spellcasting ability',
    );
  });

  it('refuses spell tables without an ability', () => {
    expect(() => mapSpellcasting(rawClass('fighter'), rowsOf('fighter', full))).toThrow(
      'Class "fighter" has spell tables but no spellcasting ability',
    );
  });

  it('refuses a level without spellcasting data', () => {
    expect(() =>
      mapSpellcasting(
        rawClass('wizard', 'int'),
        rowsOf('wizard', (n) => (n === 6 ? undefined : full(n))),
      ),
    ).toThrow('Class "wizard" level 6 has no spellcasting data');
  });

  it('refuses data it does not map', () => {
    expect(() =>
      mapSpellcasting(
        rawClass('wizard', 'int'),
        rowsOf('wizard', (n) => ({ ...full(n), spells_known: 3 })),
      ),
    ).toThrow('Class "wizard" level 1 has unmapped data "spells_known"');
  });

  it.each(['cantrips_known', 'prepared_spells', 'spell_slots_level_9'])(
    'refuses a missing %s',
    (key) => {
      const rows = rowsOf('wizard', (n) => {
        const { [key]: _removed, ...rest } = full(n);
        return n === 3 ? rest : full(n);
      });
      expect(() => mapSpellcasting(rawClass('wizard', 'int'), rows)).toThrow(
        `Class "wizard" level 3 has no "${key}" value`,
      );
    },
  );
});

describe('featureLevels', () => {
  const rows = [
    level('fighter', 6, { features: [{ index: 'fighter-expertise' }, { index: 'fighter-a' }] }),
    level('fighter', 1, { features: [{ index: 'fighter-expertise' }] }),
    level('fighter', 3, { subclass: { index: 'champion' }, features: [{ index: 'champion-b' }] }),
    level('fighter', 9),
  ];

  it('lists every level that gives each feature, lowest first, subclass rows included', () => {
    expect(featureLevels(rows)).toEqual(
      new Map([
        ['fighter-expertise', [1, 6]],
        ['fighter-a', [6]],
        ['champion-b', [3]],
      ]),
    );
  });

  it('does not change the rows it is given', () => {
    featureLevels(rows);
    expect(rows.map((row) => row.level)).toEqual([6, 1, 3, 9]);
  });
});
