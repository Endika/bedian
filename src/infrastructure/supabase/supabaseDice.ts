import type { DiceError, DiceGateway } from '../../application/dice/DiceGateway';
import { type RollMessage, rollMessageFromRow } from '../../application/dice/RollMessage';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseDiceApi = {
  functions: {
    invoke(name: 'roll', options: { body: Record<string, string> }): Reply<unknown>;
  };
  rpc(fn: 'export_rolls'): Reply<unknown>;
};

const CODES: readonly DiceError[] = [
  'invalid_request',
  'invalid_spec',
  'not_member',
  'conflict',
  'rate_limited',
  'campaign_full',
];

type FunctionError = { name?: unknown; context?: { json?: () => Promise<unknown> } };

/** Reads the short code the function answers with; anything else is `unknown`. */
async function mapDiceError(error: unknown): Promise<DiceError> {
  const { name, context } = (typeof error === 'object' && error ? error : {}) as FunctionError;
  if (error instanceof TypeError || name === 'FunctionsFetchError') return 'network';
  if (name !== 'FunctionsHttpError' || typeof context?.json !== 'function') return 'unknown';
  let body: { error?: unknown } | null | undefined;
  try {
    body = (await context.json()) as typeof body;
  } catch {
    // A body that is not JSON carries no code.
  }
  const code = body?.error;
  return CODES.find((known) => known === code) ?? 'unknown';
}

type Failure = { ok: false; error: DiceError };

const failure = async (error: unknown): Promise<Failure> => ({
  ok: false,
  error: await mapDiceError(error),
});

const UNKNOWN: Failure = { ok: false, error: 'unknown' };

export function createSupabaseDice(api: SupabaseDiceApi): DiceGateway {
  const guarded = async <T>(run: () => Promise<T | Failure>) => {
    try {
      return await run();
    } catch (error) {
      return failure(error);
    }
  };

  return {
    roll: (request) =>
      guarded(async () => {
        const { campaignId, spec, purpose, requestKey } = request;
        const body = { campaignId, spec, purpose, requestKey };
        const { data, error } = await api.functions.invoke('roll', { body });
        if (error) return failure(error);
        const message = rollMessageFromRow(data);
        return message ? { ok: true as const, value: message } : UNKNOWN;
      }),

    exportMine: () =>
      guarded(async () => {
        const { data, error } = await api.rpc('export_rolls');
        if (error || !Array.isArray(data)) return failure(error);
        const messages = data.map(rollMessageFromRow);
        return messages.every((message): message is RollMessage => message !== null)
          ? { ok: true as const, value: messages }
          : UNKNOWN;
      }),
  };
}
