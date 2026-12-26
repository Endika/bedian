// Generated from src/domain/board/tokenConditions.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The most conditions a token carries at once, as the database allows: the 14 of the SRD, the concentration, and the surrender or the rage, which no creature has at once. */
export const MAX_CONDITIONS = 16;

/** What a foe that lays down its arms carries: no condition of the rules, it takes it out of the fight as a fall does. */
export const SURRENDERED = 'surrendered';

/** What a barbarian in its rage carries, which no condition of the rules is either. */
export const RAGING = 'raging';

/** What a creature that keeps a spell up carries. */
export const CONCENTRATING = 'concentrating';

/** The longest id of a condition, as the database allows. */
export const MAX_CONDITION_ID = 40;

/** The most levels of exhaustion a token has, as the database allows. */
export const MAX_EXHAUSTION = 6;

/** The death saving throws of one kind a token may count, as the database allows: three of either end it. */
export const DEATH_SAVE_LIMIT = 3;

/**
 * The death saving throws of the token of a character: how many it has passed and failed, and whether it is
 * stable at 0 hit points. Three failures are a death.
 */
export type DeathSaves = {
  successes: number;
  failures: number;
  stable: boolean;
};

/** A token that has made no death saving throw. */
export const NO_DEATH_SAVES: DeathSaves = { successes: 0, failures: 0, stable: false };

/** A token with no condition. */
export const NO_CONDITIONS: readonly string[] = [];

const CONDITION_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const isLevel = (value: unknown, most: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most;

/** Whether `value` is the list of conditions the database accepts: slugs, at most `MAX_CONDITIONS`. */
export const isConditionList = (value: unknown): value is readonly string[] =>
  Array.isArray(value) &&
  value.length <= MAX_CONDITIONS &&
  value.every(
    (id) => typeof id === 'string' && id.length <= MAX_CONDITION_ID && CONDITION_ID.test(id),
  );

/** Whether `value` is a level of exhaustion the database accepts, 0 to `MAX_EXHAUSTION`. */
export const isExhaustion = (value: unknown): value is number => isLevel(value, MAX_EXHAUSTION);

/** Whether `value` is the death saves of a token, with exactly its three keys. */
export function isDeathSaves(value: unknown): value is DeathSaves {
  if (typeof value !== 'object' || value === null || Object.keys(value).length !== 3) return false;
  const { successes, failures, stable } = value as Record<string, unknown>;
  return (
    isLevel(successes, DEATH_SAVE_LIMIT) &&
    isLevel(failures, DEATH_SAVE_LIMIT) &&
    typeof stable === 'boolean'
  );
}

/** The death saves of a token as players may read them: those of the party's own, and none of anyone else. */
export const shownDeathSaves = (saves: DeathSaves, ofParty: boolean): DeathSaves =>
  ofParty ? saves : NO_DEATH_SAVES;

/** What ails a token in words for the game master: the ids of its conditions, and its exhaustion if it has any. */
export const ailmentsOf = ({
  conditions,
  exhaustion,
}: {
  readonly conditions: readonly string[];
  readonly exhaustion: number;
}): readonly string[] =>
  exhaustion > 0 ? [...conditions, `exhaustion ${exhaustion}`] : conditions;
