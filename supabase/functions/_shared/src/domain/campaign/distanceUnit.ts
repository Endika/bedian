// Generated from src/domain/campaign/distanceUnit.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { feetToMeters, formatDecimal } from '../shared/units.ts';

export const DISTANCE_UNITS = ['m', 'ft'] as const;

export type DistanceUnit = (typeof DISTANCE_UNITS)[number];

/** The rules count in feet; a table sees and types its campaign's unit. */
export const DEFAULT_DISTANCE_UNIT: DistanceUnit = 'm';

export function distanceText(feet: number, unit: DistanceUnit): string {
  return unit === 'm' ? `${formatDecimal(feetToMeters(feet))} m` : `${feet} pies`;
}

export function distanceAmount(feet: number, unit: DistanceUnit): string {
  return unit === 'm' ? formatDecimal(feetToMeters(feet)) : String(feet);
}

export function distanceUnitWord(unit: DistanceUnit): string {
  return unit === 'm' ? 'm' : 'pies';
}

export function distanceUnitName(unit: DistanceUnit): string {
  return unit === 'm' ? 'metros' : 'pies';
}

export function distanceStep(unit: DistanceUnit): number {
  return unit === 'm' ? 1.5 : 5;
}

export function distanceFieldValue(feet: number, unit: DistanceUnit): string {
  return unit === 'm' ? String(feetToMeters(feet)) : String(feet);
}

const METRES = /^(\d+)(?:[.,](\d))?$/;
const FEET = /^\d+$/;
const TENTHS_IN_A_CELL = 15;

/** Null when invalid. Metres come in whole cells of 1.5 m, with a comma or a dot. */
export function parseDistance(text: string, unit: DistanceUnit): number | null {
  if (unit === 'ft') return FEET.test(text) ? Number(text) : null;
  const found = METRES.exec(text);
  if (!found) return null;
  const tenths = Number(found[1]) * 10 + Number(found[2] ?? 0);
  return tenths % TENTHS_IN_A_CELL === 0 ? tenths / 3 : null;
}

export function distanceRangeMessage(minFeet: number, maxFeet: number, unit: DistanceUnit): string {
  const range = `de ${distanceAmount(minFeet, unit)} a ${distanceText(maxFeet, unit)}`;
  return unit === 'm' ? `Un múltiplo de 1,5 m ${range}.` : `Un número entero ${range}.`;
}
