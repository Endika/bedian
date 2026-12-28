// Generated from src/server/combat/combatRoller.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RollOutcome } from '../../domain/dice/RollOutcome.ts';
import type { RollEvents, RollSecrets } from '../dice/ports.ts';
import type { RollError, RollReply } from '../dice/rollHandler.ts';

/** The combat line says it all. */
export const silentRollEvents: RollEvents = {
  rolled: async () => {},
  revealed: async () => {},
};

export type CombatRoll = {
  id: string;
  spec: string;
  total: number;
  /** 0 when the roll has no d20. */
  natural: number;
  /** Of the dice that count. */
  faces?: readonly number[];
};

export type CombatRollRequest = {
  campaignId: string;
  /** The campaign owner, so the same action always rolls the same. */
  rollerId: string;
  requestKey: string;
  spec: string;
  /** Must give away no creature the group cannot see. */
  purpose: string;
  /** A 'gm' roll is sealed. */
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

/** The same key with another notation is a `conflict`. */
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
      roll: {
        id: roll.id,
        spec,
        total: outcome.total,
        natural: naturalOf(outcome),
        faces: outcome.dice.flatMap(({ value, discarded }) => (discarded ? [] : [value])),
      },
    };
  };
}

export type RollDice = (request: {
  spec: string;
  purpose: string;
  visibility: 'public' | 'gm';
}) => Promise<{ ok: true; roll: CombatRoll } | { ok: false; error: CombatRollFailure }>;
