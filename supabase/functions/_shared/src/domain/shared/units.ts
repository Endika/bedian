// Generated from src/domain/shared/units.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The Spanish SRD uses metres and kilograms: 5 ft = 1.5 m and 1 lb = 0.5 kg. */
export const feetToMeters = (feet: number): number => (feet * 3) / 10;

/** The inverse, to the nearest five feet: a cell is 5 ft and 1.5 m. */
export const metersToFeet = (meters: number): number => Math.round(meters / 1.5) * 5;

export const poundsToKilograms = (pounds: number): number => pounds / 2;

/** The Spanish SRD writes decimals with a comma. */
export const formatDecimal = (value: number): string => String(value).replace('.', ',');

/** The Spanish SRD counts a mile as 1.5 km. */
export const milesToKilometers = (miles: number): number => (miles * 3) / 2;
