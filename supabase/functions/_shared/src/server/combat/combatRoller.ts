// Generated from src/server/combat/combatRoller.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RollOutcome } from '../../domain/dice/RollOutcome.ts';
import type { RollEvents, RollSecrets } from '../dice/ports.ts';
import type { RollError, RollReply } from '../dice/rollHandler.ts';

/** The rolls of a combat leave nothing in the record: the line of the combat says it all. */
export const silentRollEvents: RollEvents = {
  rolled: async () => {},
  revealed: async () => {},
};

export type CombatRoll = {
  id: string;
  spec: string;
  total: number;
  /** What the kept d20 showed, or 0 when the roll has none. */
  natural: number;
};

export type CombatRollRequest = {
  campaignId: string;
  /** The person who rolls; the owner of the campaign, so the same action always meets the same roll. */
  rollerId: string;
  requestKey: string;
  spec: string;
  /** What the group reads in the dice log: nothing that gives away a creature it cannot see. */
  purpose: string;
  /** Whether the group reads the roll; a roll only the game master reads is sealed. */
  visibility: 'public' | 'gm';
};

export type CombatRollFailure = 'rate_limited' | 'conflict' | 'unavailable';

export type CombatRollReply =
  { ok: true; roll: CombatRoll } | { ok: false; error: CombatRollFailure };

export type CombatRoller = (request: CombatRollRequest) => Promise<CombatRollReply>;

const FAILURES: Readonly<Partial<Record<RollError, CombatRollFailure>>> = {
  rate_limited: 'rate_limited',
  conflict: 'conflict',
};

type RollHandler = (userId: string, body: unknown) => Promise<RollReply>;

const naturalOf = (outcome: RollOutcome): number =>
  outcome.dice.find(({ sides, discarded }) => sides === 20 && !discarded)?.value ?? 0;

/**
 * Rolls for a combat through the roll handler and gives back what the combat needs: the total and the
 * natural d20. A sealed roll is read from its secret. Asking again with the same key gives the same roll,
 * but one that was made for another notation is a `conflict`.
 */
export function createCombatRoller(deps: {
  roll: RollHandler;
  secrets: RollSecrets;
}): CombatRoller {
  return async ({ campaignId, rollerId, requestKey, spec, purpose, visibility }) => {
    const reply = await deps.roll(rollerId, { campaignId, spec, purpose, requestKey, visibility });
    if (!reply.ok) {
      return { ok: false, error: FAILURES[reply.error] ?? 'unavailable' };
    }
    const { roll } = reply;
    if (roll.spec !== spec) return { ok: false, error: 'conflict' };
    const secret = roll.outcome === null ? await deps.secrets.secretOf(roll.id) : null;
    const outcome = roll.outcome ?? secret?.outcome ?? null;
    if (outcome === null) return { ok: false, error: 'unavailable' };
    return {
      ok: true,
      roll: { id: roll.id, spec, total: outcome.total, natural: naturalOf(outcome) },
    };
  };
}

/** Rolls for one act, under the next key of it. */
export type RollDice = (request: {
  spec: string;
  purpose: string;
  visibility: 'public' | 'gm';
}) => Promise<{ ok: true; roll: CombatRoll } | { ok: false; error: CombatRollFailure }>;
