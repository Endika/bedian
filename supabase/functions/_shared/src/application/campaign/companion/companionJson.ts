// Generated from src/application/campaign/companion/companionJson.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { CHARACTER_SCHEMA_VERSION } from '../../../domain/character/Character.ts';
import { parseCompanionPersonality } from '../../../domain/character/companionPersonality.ts';
import { isObject } from '../../../domain/shared/schema.ts';
import { migrateCharacterData, toColumns } from '../../character/characterDto.ts';
import type { GeneratedCompanion } from './CompanionWriter.ts';

export function companionToJson({ character, personality }: GeneratedCompanion): unknown {
  return { character: toColumns(character), personality };
}

export function companionFromJson(value: unknown): GeneratedCompanion | null {
  if (!isObject(value) || !isObject(value.character)) return null;
  const { id, schemaVersion, data } = value.character;
  // A non number is no known version, so the migrations answer null.
  const read = migrateCharacterData(data, schemaVersion as number);
  if (typeof id !== 'string' || read === null) return null;
  const personality = parseCompanionPersonality(value.personality);
  if (!personality.ok) return null;
  return {
    character: { id, schemaVersion: CHARACTER_SCHEMA_VERSION, ...read },
    personality: personality.personality,
  };
}
