// Generated from src/domain/board/tokenConditions.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/**
 * The database's limit: the 14 SRD conditions, concentration, and surrender, rage or
 * innate sorcery, which no creature has at once.
 */
export const MAX_CONDITIONS = 16;

/**
 * Not a condition of the rules: a foe that lays down its arms is out of the fight, as if fallen.
 */
export const SURRENDERED = 'surrendered';

export const RAGING = 'raging';

export const INNATE_SORCERY = 'innate-sorcery';

export const CONCENTRATING = 'concentrating';

export const MAX_CONDITION_ID = 40;

export const MAX_EXHAUSTION = 6;

/** Three of either end it; the database allows no more. */
export const DEATH_SAVE_LIMIT = 3;

/** Only for the token of a character. `stable` is at 0 hit points; three failures are death. */
export type DeathSaves = {
  successes: number;
  failures: number;
  stable: boolean;
};

export const NO_DEATH_SAVES: DeathSaves = { successes: 0, failures: 0, stable: false };

export const NO_CONDITIONS: readonly string[] = [];

const CONDITION_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const isLevel = (value: unknown, most: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most;

export const isConditionList = (value: unknown): value is readonly string[] =>
  Array.isArray(value) &&
  value.length <= MAX_CONDITIONS &&
  value.every(
    (id) => typeof id === 'string' && id.length <= MAX_CONDITION_ID && CONDITION_ID.test(id),
  );

export const isExhaustion = (value: unknown): value is number => isLevel(value, MAX_EXHAUSTION);

export function isDeathSaves(value: unknown): value is DeathSaves {
  if (typeof value !== 'object' || value === null || Object.keys(value).length !== 3) return false;
  const { successes, failures, stable } = value as Record<string, unknown>;
  return (
    isLevel(successes, DEATH_SAVE_LIMIT) &&
    isLevel(failures, DEATH_SAVE_LIMIT) &&
    typeof stable === 'boolean'
  );
}

export const shownDeathSaves = (saves: DeathSaves, ofParty: boolean): DeathSaves =>
  ofParty ? saves : NO_DEATH_SAVES;

export const ailmentsOf = ({
  conditions,
  exhaustion,
}: {
  readonly conditions: readonly string[];
  readonly exhaustion: number;
}): readonly string[] =>
  exhaustion > 0 ? [...conditions, `exhaustion ${exhaustion}`] : conditions;
