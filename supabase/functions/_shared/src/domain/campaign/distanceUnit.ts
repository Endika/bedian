// Generated from src/domain/campaign/distanceUnit.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { feetToMeters, formatDecimal } from '../shared/units.ts';

export const DISTANCE_UNITS = ['m', 'ft'] as const;

export type DistanceUnit = (typeof DISTANCE_UNITS)[number];

/** The rules count in feet; what a table sees and types is in the unit of its campaign. */
export const DEFAULT_DISTANCE_UNIT: DistanceUnit = 'm';

/** The distance as people read it: «9 m» or «30 pies». */
export function distanceText(feet: number, unit: DistanceUnit): string {
  return unit === 'm' ? `${formatDecimal(feetToMeters(feet))} m` : `${feet} pies`;
}

/** The number of `distanceText`, for where the unit is said apart, as in a label. */
export function distanceAmount(feet: number, unit: DistanceUnit): string {
  return unit === 'm' ? formatDecimal(feetToMeters(feet)) : String(feet);
}

export function distanceUnitWord(unit: DistanceUnit): string {
  return unit === 'm' ? 'm' : 'pies';
}

/** The unit as a plural noun, for a label or a hint. */
export function distanceUnitName(unit: DistanceUnit): string {
  return unit === 'm' ? 'metros' : 'pies';
}

/** The step of a number field: a cell, in the unit of the field. */
export function distanceStep(unit: DistanceUnit): number {
  return unit === 'm' ? 1.5 : 5;
}

/** The value of a number field, with a dot as `<input type="number">` wants. */
export function distanceFieldValue(feet: number, unit: DistanceUnit): string {
  return unit === 'm' ? String(feetToMeters(feet)) : String(feet);
}

const METRES = /^(\d+)(?:[.,](\d))?$/;
const FEET = /^\d+$/;
const TENTHS_IN_A_CELL = 15;

/**
 * The feet that a person typed in `unit`, or null when it is not a distance the table can hold. Metres
 * come in whole cells of 1.5 m, the way the rules count them, with a comma or a dot.
 */
export function parseDistance(text: string, unit: DistanceUnit): number | null {
  if (unit === 'ft') return FEET.test(text) ? Number(text) : null;
  const found = METRES.exec(text);
  if (!found) return null;
  const tenths = Number(found[1]) * 10 + Number(found[2] ?? 0);
  return tenths % TENTHS_IN_A_CELL === 0 ? tenths / 3 : null;
}

/** What to say when a typed distance is refused, with the range that is allowed, given in feet. */
export function distanceRangeMessage(minFeet: number, maxFeet: number, unit: DistanceUnit): string {
  const range = `de ${distanceAmount(minFeet, unit)} a ${distanceText(maxFeet, unit)}`;
  return unit === 'm' ? `Un múltiplo de 1,5 m ${range}.` : `Un número entero ${range}.`;
}
