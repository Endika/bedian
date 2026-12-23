import type { BudgetScope } from '../../application/ai/TextModel';

type FunctionError = { name?: unknown; context?: unknown };

/** What the local bridge adapter throws up when nothing listens where the bridge should be. */
export const BRIDGE_UNREACHABLE = 'BridgeUnreachableError';

/** The statuses of a gateway that has no function behind it: the function is down, not it that failed. */
const GATEWAY_DOWN: readonly number[] = [502, 503, 504];

const SCOPES: readonly BudgetScope[] = ['daily', 'monthly'];

/** The codes that a function may answer with, one by one, so that the compiler asks for any that is missing. */
export const codesOf = <E extends string>(
  codes: Readonly<Record<Exclude<E, 'network' | 'unknown'>, true>>,
): readonly E[] => Object.keys(codes) as E[];

/**
 * Reads the short code an Edge Function answers with. A code that is not in `codes`, or any code
 * when there are none, is `unknown`, unless a gateway that has no function behind it answered, which is
 * `unavailable` when `codes` has it. A request that never reached the function is `network`, or
 * `bridge_down` when the local bridge adapter says nothing listens: what the function says besides its
 * code is never read.
 */
export async function mapFunctionError<E extends string = never>(
  error: unknown,
  codes?: readonly E[],
): Promise<E | 'network' | 'unknown'> {
  return (await mapFunctionFailure(error, codes)).error;
}

/** Like `mapFunctionError`, and with the spend cap the function says it hit, when it says one. */
export async function mapFunctionFailure<E extends string = never>(
  error: unknown,
  codes?: readonly E[],
): Promise<{ error: E | 'network' | 'unknown'; scope?: BudgetScope }> {
  const { name, context } = (typeof error === 'object' && error ? error : {}) as FunctionError;
  const known = (code: unknown) => codes?.find((candidate) => candidate === code);
  if (name === BRIDGE_UNREACHABLE) return { error: known('bridge_down') ?? 'network' };
  if (error instanceof TypeError || name === 'FunctionsFetchError') return { error: 'network' };
  const down = known('unavailable') ?? 'unknown';
  if (name === 'FunctionsRelayError') return { error: down };
  if (name !== 'FunctionsHttpError') return { error: 'unknown' };
  let body: { error?: unknown; scope?: unknown } | null | undefined;
  try {
    body = (await (context as { json: () => Promise<unknown> }).json()) as typeof body;
  } catch {
    // No context, no reader or a body that is not JSON: there is no code.
  }
  const code = known(body?.error);
  if (code === undefined) {
    const { status } = (context ?? {}) as { status?: unknown };
    return { error: GATEWAY_DOWN.includes(status as number) ? down : 'unknown' };
  }
  // Stryker disable next-line OptionalChaining: a known code means the body was read, so it is never null here
  const scope = SCOPES.find((candidate) => candidate === body?.scope);
  return scope === undefined ? { error: code } : { error: code, scope };
}
