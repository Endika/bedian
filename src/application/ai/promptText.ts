import type { DistanceUnit } from '../../domain/campaign/distanceUnit';
import { feetToMeters } from '../../domain/shared/units';

export const list = (label: string, entries: readonly string[]): string =>
  `${label}: ${entries.join(', ')}`;

export const cellWords = (feet: number, unit: DistanceUnit): string =>
  unit === 'm' ? `${feetToMeters(feet)} metres` : `${feet} feet`;

export const quote = (text: string): string => JSON.stringify(text);
