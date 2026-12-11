// Generated from src/server/dice/rollBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_DICE } from '../../domain/dice/DiceSpec.ts';
import type { RollSource, RollVisibility } from './ports.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTROL = /\p{C}/u;

export const MAX_PURPOSE_LENGTH = 80;

export type RollBody = {
  campaignId: string;
  spec: string;
  purpose: string;
  requestKey: string;
  visibility: RollVisibility;
  source: RollSource;
  /** What each die showed, in the order of the notation; present exactly when `source` is `physical`. */
  faces: readonly number[] | null;
};

const VISIBILITIES: readonly unknown[] = ['public', 'gm', 'self'];

const isVisibility = (value: unknown): value is RollVisibility => VISIBILITIES.includes(value);

const isFaces = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length <= MAX_DICE && value.every(Number.isInteger);

const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

/**
 * Reads the body of a roll request, or returns null. Only the known fields are read: anything else
 * the caller sends, a `seed` or a result of their own, never reaches the roll.
 * A physical roll carries `source: 'physical'` and the `faces` the person read, and nothing else may:
 * `faces` without that source, that source without them, or a hidden physical roll are all refused
 * (a value you have already typed cannot be committed to). Whether the faces fit the notation is the handler's call.
 * A token is refused for now. When tokens exist (C11) it must be checked against the `tokens` table:
 * a foreign key, the same campaign, and controlled by the person who rolls.
 */
export function parseRollBody(body: unknown): RollBody | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const { campaignId, spec, purpose, requestKey, actorTokenId, visibility, source, faces } =
    body as Record<string, unknown>;
  if (!isUuid(campaignId) || !isUuid(requestKey)) return null;
  if (actorTokenId !== undefined && actorTokenId !== null) return null;
  if (typeof spec !== 'string' || typeof purpose !== 'string') return null;
  if (visibility !== undefined && !isVisibility(visibility)) return null;
  if (source !== undefined && source !== 'server' && source !== 'physical') return null;
  const physical = source === 'physical';
  if (physical ? !isFaces(faces) : faces !== undefined) return null;
  if (physical && visibility !== undefined && visibility !== 'public') return null;
  if ([...purpose].length > MAX_PURPOSE_LENGTH || CONTROL.test(purpose)) return null;
  return {
    campaignId: campaignId.toLowerCase(),
    spec,
    purpose,
    requestKey: requestKey.toLowerCase(),
    visibility: visibility ?? 'public',
    source: physical ? 'physical' : 'server',
    faces: physical ? (faces as number[]) : null,
  };
}
