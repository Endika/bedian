// Generated from src/application/ai/promptText.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DistanceUnit } from '../../domain/campaign/distanceUnit.ts';
import { feetToMeters } from '../../domain/shared/units.ts';

export const list = (label: string, entries: readonly string[]): string =>
  `${label}: ${entries.join(', ')}`;

export const cellWords = (feet: number, unit: DistanceUnit): string =>
  unit === 'm' ? `${feetToMeters(feet)} metres` : `${feet} feet`;

export const quote = (text: string): string => JSON.stringify(text);
