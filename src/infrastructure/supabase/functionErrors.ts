import type { BudgetScope } from '../../application/ai/TextModel';
import { isObject } from '../../domain/shared/schema';

type Fields = Readonly<Record<string, unknown>>;

const fieldsOf = (value: unknown): Fields => (isObject(value) ? value : {});

async function bodyOf(context: Fields): Promise<Fields> {
  try {
    return fieldsOf(await (context as { json(): Promise<unknown> }).json());
  } catch {
    return {};
  }
}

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

export const BRIDGE_UNREACHABLE = 'BridgeUnreachableError';

/** The gateway has no function behind it: the function is down, not failing. */
const GATEWAY_DOWN: readonly number[] = [502, 503, 504];

const SCOPES: readonly BudgetScope[] = ['daily', 'monthly'];

/** Listed one by one, so the compiler asks for any missing. */
export const codesOf = <E extends string>(
  codes: Readonly<Record<Exclude<E, 'network' | 'unknown'>, true>>,
): readonly E[] => Object.keys(codes) as E[];

/** Only the code is read from the answer, nothing else the function says. */
export async function mapFunctionError<E extends string = never>(
  error: unknown,
  codes?: readonly E[],
): Promise<E | 'network' | 'unknown'> {
  return (await mapFunctionFailure(error, codes)).error;
}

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
    const isDown = name === 'FunctionsRelayError' || GATEWAY_DOWN.some((down) => down === status);
    return { error: (isDown ? known('unavailable') : undefined) ?? 'unknown' };
  }
  const scope = SCOPES.find((candidate) => candidate === body.scope);
  return scope === undefined ? { error: code } : { error: code, scope };
}
