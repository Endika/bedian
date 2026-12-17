import type {
  ProgressionColumn,
  ProgressionUnit,
  Spellcasting,
} from '../../../domain/rules/RuleProfile.ts';
import { feetToMeters } from '../../../domain/shared/units.ts';
import { MAX_LEVEL } from './core.ts';
import type { ClassFixes, ProgressionFix } from './fixes.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawClass, RawLevel } from './raw.ts';

type ClassSpecific = NonNullable<RawLevel['class_specific']>[string];

interface ProgressionSpec {
  readonly id: string;
  readonly key: string;
  readonly unit: ProgressionUnit;
  readonly read: (value: ClassSpecific, where: string) => number;
}

const plain = (value: ClassSpecific, where: string): number => {
  if (typeof value !== 'number') {
    throw new Error(`${where} is not a number`);
  }
  return value;
};

const metres = (value: ClassSpecific, where: string): number => feetToMeters(plain(value, where));

const d6Count = (value: ClassSpecific, where: string): number => {
  if (typeof value === 'number') {
    throw new Error(`${where} is not dice`);
  }
  if (value.dice_value !== 6) {
    throw new Error(`${where} is not a number of d6`);
  }
  return value.dice_count;
};

const count = (id: string, key: string): ProgressionSpec => ({
  id,
  key,
  unit: 'count',
  read: plain,
});

/** The class table columns the profile keeps, in the order of the Spanish SRD tables. */
const PROGRESSIONS: Readonly<Record<string, readonly ProgressionSpec[]>> = {
  barbarian: [
    count('rages', 'rage_count'),
    { id: 'rage-damage', key: 'rage_damage_bonus', unit: 'bonus', read: plain },
  ],
  bard: [{ id: 'bardic-inspiration-die', key: 'bardic_inspiration_die', unit: 'die', read: plain }],
  cleric: [count('channel-divinity', 'channel_divinity_charges')],
  druid: [count('wild-shape', 'wild_shape_uses')],
  fighter: [count('second-wind', 'second_wind_uses')],
  monk: [
    { id: 'martial-arts-die', key: 'martial_arts_die', unit: 'die', read: plain },
    count('focus-points', 'focus_points'),
    { id: 'unarmored-movement', key: 'unarmored_movement_bonus', unit: 'metres', read: metres },
  ],
  paladin: [count('channel-divinity', 'channel_divinity_charges')],
  ranger: [count('favored-enemy', 'favored_enemies')],
  rogue: [{ id: 'sneak-attack', key: 'sneak_attack', unit: 'd6', read: d6Count }],
  sorcerer: [count('sorcery-points', 'sorcery_points')],
  warlock: [count('eldritch-invocations', 'eldritch_invocations')],
  wizard: [],
};

const MASTERY_KEY = 'weapon_mastery';
const SPELL_LEVELS = 9;
const SLOT_KEYS = Array.from(
  { length: SPELL_LEVELS },
  (_, index) => `spell_slots_level_${index + 1}`,
);
const SPELLCASTING_KEYS: ReadonlySet<string> = new Set([
  'cantrips_known',
  'prepared_spells',
  ...SLOT_KEYS,
]);

/** Pact Magic slots come back after a short rest. */
const SHORT_REST_CASTERS: readonly string[] = ['warlock'];

/** The level rows of a class, one for each level from 1 to 20. */
export function classLevels(classId: string, levels: readonly RawLevel[]): RawLevel[] {
  const rows = levels
    .filter((row) => row.class.index === classId && row.subclass === undefined)
    .sort((a, b) => a.level - b.level);
  if (rows.length !== MAX_LEVEL || rows.some((row, index) => row.level !== index + 1)) {
    throw new Error(`Class "${classId}" needs one level row for each of the ${MAX_LEVEL} levels`);
  }
  return rows;
}

function required<V>(
  classId: string,
  level: number,
  record: Readonly<Record<string, V>> | undefined,
  key: string,
): V {
  const value = record?.[key];
  if (value === undefined) {
    throw new Error(`Class "${classId}" level ${level} has no "${key}" value`);
  }
  return value;
}

function column(classId: string, rows: readonly RawLevel[], key: string): readonly ClassSpecific[] {
  return rows.map((row) => required(classId, row.level, row.class_specific, key));
}

function assertAllMapped(
  classId: string,
  specs: readonly ProgressionSpec[],
  rows: readonly RawLevel[],
): void {
  const mapped = new Set([MASTERY_KEY, ...specs.map((spec) => spec.key)]);
  for (const row of rows) {
    for (const key of Object.keys(row.class_specific ?? {})) {
      if (!mapped.has(key)) {
        throw new Error(`Class "${classId}" level ${row.level} has unmapped data "${key}"`);
      }
    }
  }
}

export function mapProgression(
  classId: string,
  rows: readonly RawLevel[],
  glossary: Glossary,
  extra: readonly ProgressionFix[],
): ProgressionColumn[] {
  const specs = PROGRESSIONS[classId];
  if (specs === undefined) {
    throw new Error(`No class table columns are defined for class "${classId}"`);
  }
  assertAllMapped(classId, specs, rows);
  const columns = specs.map(({ id, key, unit, read }) => ({
    id,
    name: translate(glossary, 'progressions', id).name,
    unit,
    values: column(classId, rows, key).map((value, index) =>
      read(value, `Class "${classId}" level ${index + 1} "${key}"`),
    ),
  }));
  const added = extra.map(({ id, unit, values }) => {
    if (values.length !== rows.length || columns.some((taken) => taken.id === id)) {
      throw new Error(`Class "${classId}" cannot take the extra table column "${id}"`);
    }
    return { id, name: translate(glossary, 'progressions', id).name, unit, values };
  });
  return [...columns, ...added];
}

/** Weapons whose mastery property can be used, by class level. */
export function mapWeaponMastery(
  classId: string,
  rows: readonly RawLevel[],
  hasFeature: boolean,
  fixedNumbers: ClassFixes['weaponMastery'],
): number[] {
  if (rows.some((row) => row.class_specific?.[MASTERY_KEY] !== undefined)) {
    if (fixedNumbers[classId] !== undefined) {
      throw new Error(
        `Class "${classId}" now has a Weapon Mastery column; its fixed number of weapons must go`,
      );
    }
    return column(classId, rows, MASTERY_KEY).map((value, index) =>
      plain(value, `Class "${classId}" level ${index + 1} "${MASTERY_KEY}"`),
    );
  }
  const fixed = fixedNumbers[classId];
  if (fixed === undefined && hasFeature) {
    throw new Error(`Class "${classId}" has Weapon Mastery but no number of weapons`);
  }
  return rows.map(() => fixed ?? 0);
}

export function mapSpellcasting(raw: RawClass, rows: readonly RawLevel[]): Spellcasting | null {
  const classId = raw.index;
  const ability = raw.spellcasting?.spellcasting_ability.index;
  if (ability === undefined) {
    if (rows.some((row) => row.spellcasting !== undefined)) {
      throw new Error(`Class "${classId}" has spell tables but no spellcasting ability`);
    }
    return null;
  }
  const tables = rows.map(({ level, spellcasting }) => {
    if (spellcasting === undefined) {
      throw new Error(`Class "${classId}" level ${level} has no spellcasting data`);
    }
    for (const key of Object.keys(spellcasting)) {
      if (!SPELLCASTING_KEYS.has(key)) {
        throw new Error(`Class "${classId}" level ${level} has unmapped data "${key}"`);
      }
    }
    return { level, table: spellcasting };
  });
  const read = (key: string) =>
    tables.map(({ level, table }) => required(classId, level, table, key));
  return {
    ability: ability as Spellcasting['ability'],
    cantripsKnown: read('cantrips_known'),
    spellsPrepared: read('prepared_spells'),
    spellSlots: tables.map(({ level, table }) =>
      SLOT_KEYS.map((key) => required(classId, level, table, key)),
    ),
    recoversOnShortRest: SHORT_REST_CASTERS.includes(classId),
  };
}

/**
 * The class levels that give each feature, by feature id, from every level row of the data,
 * subclass rows included. Features that recur, such as Expertise, list each level.
 */
export function featureLevels(levels: readonly RawLevel[]): Map<string, number[]> {
  const found = new Map<string, number[]>();
  for (const row of [...levels].sort((a, b) => a.level - b.level)) {
    for (const { index } of row.features ?? []) {
      found.set(index, [...(found.get(index) ?? []), row.level]);
    }
  }
  return found;
}
