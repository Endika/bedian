import { list, nullable, readOrNull, shape, string } from '../../application/character/schema';
import {
  type DiceError,
  type DiceGateway,
  type DiceResult,
  TABLE_LOG_LIMIT,
} from '../../application/dice/DiceGateway';
import {
  type RollMessage,
  type RollSecret,
  rollMessageFromRow,
  rollSecretFromRow,
} from '../../application/dice/RollMessage';
import { mapFunctionError } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseDiceApi = {
  functions: {
    invoke(name: 'roll', options: { body: Record<string, unknown> }): Reply<unknown>;
  };
  rpc(fn: 'export_rolls' | 'export_roll_secrets'): Reply<unknown>;
  rpc(fn: 'table_die_colors', args: { p_campaign: string }): Reply<unknown>;
  /** Row level security decides which secrets come back. */
  from(table: 'roll_secrets'): {
    select(columns: '*'): {
      eq(column: 'roll_id', value: string): { maybeSingle(): Reply<unknown> };
    };
  };
  from(table: 'rolls'): {
    select(columns: '*'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        order(
          column: 'created_at',
          options: { ascending: false },
        ): {
          limit(count: number): Reply<unknown>;
        };
      };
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

type Failure = { ok: false; error: DiceError };

const failure = async (error: unknown): Promise<Failure> => ({
  ok: false,
  error: await mapFunctionError(error, CODES),
});

const dieColorRows = list(shape({ user_id: string, die_color: nullable(string) }));

/** What PostgREST answers for a function the database does not have: an old database before the migration. */
const isMissingFunction = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  ((error as { code?: unknown }).code === 'PGRST202' ||
    (error as { status?: unknown }).status === 404);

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

  let colorsMissing = false;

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

    listTable: (campaignId) =>
      guarded<readonly RollMessage[]>(async () => {
        const { data, error } = await api
          .from('rolls')
          .select('*')
          .eq('campaign_id', campaignId)
          .order('created_at', { ascending: false })
          .limit(TABLE_LOG_LIMIT);
        if (error || !Array.isArray(data)) return failure(error);
        const rolls = data.map(rollMessageFromRow);
        return rolls.every((roll): roll is RollMessage => roll !== null)
          ? { ok: true as const, value: rolls }
          : UNKNOWN;
      }),

    tableDieColors: (campaignId) =>
      guarded<Readonly<Record<string, string>>>(async () => {
        // An old database never gets the call: nobody chose a colour there, so it is not asked again.
        if (colorsMissing) return { ok: true as const, value: {} };
        const { data, error } = await api.rpc('table_die_colors', { p_campaign: campaignId });
        if (isMissingFunction(error)) {
          colorsMissing = true;
          return { ok: true as const, value: {} };
        }
        if (error) return failure(error);
        const rows = readOrNull(dieColorRows, data);
        if (!rows) return UNKNOWN;
        const chosen = rows.flatMap((row) =>
          row.die_color === null ? [] : [[row.user_id, row.die_color]],
        );
        return { ok: true as const, value: Object.fromEntries(chosen) };
      }),

    exportMine: () => exportAll('export_rolls', rollMessageFromRow),

    exportSecretsMine: () => exportAll('export_roll_secrets', rollSecretFromRow),
  };
}
