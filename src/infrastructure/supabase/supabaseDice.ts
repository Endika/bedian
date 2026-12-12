import type { DiceError, DiceGateway, DiceResult } from '../../application/dice/DiceGateway';
import {
  type RollMessage,
  type RollSecret,
  rollMessageFromRow,
  rollSecretFromRow,
} from '../../application/dice/RollMessage';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseDiceApi = {
  functions: {
    invoke(name: 'roll', options: { body: Record<string, unknown> }): Reply<unknown>;
  };
  rpc(fn: 'export_rolls' | 'export_roll_secrets'): Reply<unknown>;
  /** Row level security decides which secrets come back. */
  from(table: 'roll_secrets'): {
    select(columns: '*'): {
      eq(column: 'roll_id', value: string): { maybeSingle(): Reply<unknown> };
    };
  };
};

const CODES: readonly DiceError[] = [
  'invalid_request',
  'invalid_spec',
  'physical_disabled',
  'wrong_dice_count',
  'face_out_of_range',
  'not_member',
  'forbidden',
  'conflict',
  'rate_limited',
  'campaign_full',
];

type FunctionError = { name?: unknown; context?: unknown };

/** Reads the short code the function answers with; anything else is `unknown`. */
async function mapDiceError(error: unknown): Promise<DiceError> {
  const { name, context } = (typeof error === 'object' && error ? error : {}) as FunctionError;
  if (error instanceof TypeError || name === 'FunctionsFetchError') return 'network';
  if (name !== 'FunctionsHttpError') return 'unknown';
  let body: { error?: unknown } | null | undefined;
  try {
    body = (await (context as { json: () => Promise<unknown> }).json()) as typeof body;
  } catch {
    // No context, no reader or a body that is not JSON: there is no code.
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
  const guarded = async <T>(run: () => Promise<DiceResult<T> | Failure>) => {
    try {
      return await run();
    } catch (error) {
      return failure(error);
    }
  };

  const callFunction = (body: Record<string, unknown>) =>
    guarded<RollMessage>(async () => {
      const { data, error } = await api.functions.invoke('roll', { body });
      if (error) return failure(error);
      const message = rollMessageFromRow(data);
      return message ? { ok: true as const, value: message } : UNKNOWN;
    });

  const exportAll = <T>(
    fn: 'export_rolls' | 'export_roll_secrets',
    read: (row: unknown) => T | null,
  ) =>
    guarded<readonly T[]>(async () => {
      const { data, error } = await api.rpc(fn);
      if (error || !Array.isArray(data)) return failure(error);
      const items = data.map(read);
      return items.every((item): item is T => item !== null)
        ? { ok: true as const, value: items }
        : UNKNOWN;
    });

  return {
    roll: ({ campaignId, spec, purpose, requestKey, visibility, faces }) =>
      callFunction({
        campaignId,
        spec,
        purpose,
        requestKey,
        visibility,
        ...(faces === undefined ? {} : { source: 'physical', faces }),
      }),

    reveal: (rollId) => callFunction({ action: 'reveal', rollId }),

    readSecret: (rollId) =>
      guarded<RollSecret | null>(async () => {
        const { data, error } = await api
          .from('roll_secrets')
          .select('*')
          .eq('roll_id', rollId)
          .maybeSingle();
        if (error) return failure(error);
        if (data === null) return { ok: true as const, value: null };
        const secret = rollSecretFromRow(data);
        return secret ? { ok: true as const, value: secret } : UNKNOWN;
      }),

    exportMine: () => exportAll('export_rolls', rollMessageFromRow),

    exportSecretsMine: () => exportAll('export_roll_secrets', rollSecretFromRow),
  };
}
