// Generated from src/application/campaign/companion/companionJson.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { CHARACTER_SCHEMA_VERSION } from '../../../domain/character/Character.ts';
import { parseCompanionPersonality } from '../../../domain/character/companionPersonality.ts';
import { migrateCharacterData, toColumns } from '../../character/characterDto.ts';
import type { GeneratedCompanion } from './CompanionWriter.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** What the `gm` function answers: the character as the store keeps it (id, schema version and data), and the personality. */
export function companionToJson({ character, personality }: GeneratedCompanion): unknown {
  return { character: toColumns(character), personality };
}

/** The companion an answer holds, or null when it is not one the current sheet and personality read. */
export function companionFromJson(value: unknown): GeneratedCompanion | null {
  if (!isRecord(value) || !isRecord(value.character)) return null;
  const { id, schemaVersion, data } = value.character;
  // A version that is not a number is no version the migrations know, so they answer null.
  const read = migrateCharacterData(data, schemaVersion as number);
  if (typeof id !== 'string' || read === null) return null;
  const personality = parseCompanionPersonality(value.personality);
  if (!personality.ok) return null;
  return {
    character: { id, schemaVersion: CHARACTER_SCHEMA_VERSION, ...read },
    personality: personality.personality,
  };
}
