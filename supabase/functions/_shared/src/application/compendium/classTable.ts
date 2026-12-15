// Generated from src/application/compendium/classTable.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CharacterClass, ClassFeature, ProgressionUnit } from '../../domain/rules/RuleProfile.ts';
import { formatMetres, formatNumber, formatSigned } from './format.ts';
import { required } from './required.ts';

export interface TableColumn {
  readonly id: string;
  readonly name: string;
}

export interface TableCell {
  readonly columnId: string;
  readonly value: string;
}

export interface TableRow {
  readonly level: number;
  /** One cell per column, the first being the level. */
  readonly cells: readonly TableCell[];
}

export interface ClassTable {
  readonly columns: readonly TableColumn[];
  readonly rows: readonly TableRow[];
}

const SPELL_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

function formatProgression(unit: ProgressionUnit, value: number): string {
  switch (unit) {
    case 'die':
      return `d${value}`;
    case 'd6':
      return `${value}d6`;
    case 'bonus':
      return formatSigned(value);
    case 'metres':
      return value === 0 ? '—' : formatMetres(value);
    case 'count':
      return formatNumber(value);
  }
}

function featureNames(features: readonly ClassFeature[], level: number): string {
  const names = features.filter((feature) => feature.levels.includes(level)).map((f) => f.name);
  return names.length === 0 ? '—' : names.join(', ');
}

interface Column {
  readonly id: string;
  readonly name: string;
  readonly cells: readonly string[];
  /** Every value is zero, so the column says nothing and stays out of the table. */
  readonly empty: boolean;
}

function textColumn(id: string, name: string, cells: readonly string[]): Column {
  return { id, name, cells, empty: false };
}

function numberColumn(
  id: string,
  name: string,
  values: readonly number[],
  format: (value: number) => string,
): Column {
  return { id, name, cells: values.map(format), empty: values.every((value) => value === 0) };
}

const plain = (value: number): string => (value === 0 ? '—' : String(value));

function slotColumns(characterClass: CharacterClass): Column[] {
  const { spellcasting } = characterClass;
  if (!spellcasting) return [];
  const columns = [
    numberColumn('cantrips', 'Trucos', spellcasting.cantripsKnown, String),
    numberColumn('prepared', 'Conjuros preparados', spellcasting.spellsPrepared, String),
  ];
  if (spellcasting.recoversOnShortRest) {
    const counts = spellcasting.spellSlots.map((row) => Math.max(...row));
    const levels = spellcasting.spellSlots.map((row) => row.findIndex((count) => count > 0) + 1);
    return [
      ...columns,
      numberColumn('slots', 'Espacios de conjuro', counts, plain),
      numberColumn('slot-level', 'Nivel de espacio', levels, plain),
    ];
  }
  const perLevel = SPELL_LEVELS.map((level) =>
    numberColumn(
      `slot-${level}`,
      `Nv. ${level}`,
      spellcasting.spellSlots.map((row) => required(row, level - 1)),
      plain,
    ),
  );
  return [...columns, ...perLevel];
}

/** The table of a class, one row per level: bonus, features, resources, masteries and spell slots. */
export function buildClassTable(
  characterClass: CharacterClass,
  proficiencyBonusByLevel: readonly number[],
): ClassTable {
  const levels = proficiencyBonusByLevel.map((_, index) => index + 1);
  const all: Column[] = [
    textColumn('level', 'Nivel', levels.map(String)),
    textColumn('proficiency', 'Bonif. competencia', proficiencyBonusByLevel.map(formatSigned)),
    textColumn(
      'features',
      'Rasgos',
      levels.map((level) => featureNames(characterClass.features, level)),
    ),
    ...characterClass.progression.map((column) =>
      numberColumn(column.id, column.name, column.values, (value) =>
        formatProgression(column.unit, value),
      ),
    ),
    numberColumn('mastery', 'Maestría con armas', characterClass.weaponMasteryByLevel, plain),
    ...slotColumns(characterClass),
  ];
  const columns = all.filter((column) => !column.empty);
  return {
    columns: columns.map(({ id, name }) => ({ id, name })),
    rows: levels.map((level, index) => ({
      level,
      cells: columns.map((column) => ({
        columnId: column.id,
        value: required(column.cells, index),
      })),
    })),
  };
}
