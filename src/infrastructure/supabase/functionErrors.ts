import type { BudgetScope } from '../../application/ai/TextModel';
import { isObject } from '../../domain/shared/schema';

type Fields = Readonly<Record<string, unknown>>;

const fieldsOf = (value: unknown): Fields => (isObject(value) ? value : {});

/** The body of the answer of a function, with no fields when there is none to read or it is not JSON. */
async function bodyOf(context: Fields): Promise<Fields> {
  try {
    return fieldsOf(await (context as { json(): Promise<unknown> }).json());
  } catch {
    return {};
  }
}

/** Why a call to an Edge Function failed: it never arrived, or what the client says of it and what the function answered. */
export async function functionFailure(
  error: unknown,
): Promise<'network' | { name: unknown; status: unknown; body: Fields }> {
  const { name, context } = fieldsOf(error);
  if (error instanceof TypeError || name === 'FunctionsFetchError') return 'network';
  const answer = fieldsOf(context);
  return {
    name,
    status: answer.status,
    body: name === 'FunctionsHttpError' ? await bodyOf(answer) : {},
  };
}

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
  const known = (code: unknown) => codes?.find((candidate) => candidate === code);
  const failed = await functionFailure(error);
  if (failed === 'network') return { error: 'network' };
  const { name, status, body } = failed;
  if (name === BRIDGE_UNREACHABLE) return { error: known('bridge_down') ?? 'network' };
  const code = known(body.error);
  if (code === undefined) {
    const isDown =
      name === 'FunctionsRelayError' ||
      (name === 'FunctionsHttpError' && GATEWAY_DOWN.some((down) => down === status));
    return { error: (isDown ? known('unavailable') : undefined) ?? 'unknown' };
  }
  const scope = SCOPES.find((candidate) => candidate === body.scope);
  return scope === undefined ? { error: code } : { error: code, scope };
}
