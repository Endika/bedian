import type { BudgetScope } from '../../application/ai/TextModel';

type FunctionError = { name?: unknown; context?: unknown };

const SCOPES: readonly BudgetScope[] = ['daily', 'monthly'];

/**
 * Reads the short code an Edge Function answers with. A code that is not in `codes`, or any code
 * when there are none, is `unknown`,
 * and a request that never reached the function is `network`: what the function says besides its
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
  if (error instanceof TypeError || name === 'FunctionsFetchError') return { error: 'network' };
  if (name !== 'FunctionsHttpError') return { error: 'unknown' };
  let body: { error?: unknown; scope?: unknown } | null | undefined;
  try {
    body = (await (context as { json: () => Promise<unknown> }).json()) as typeof body;
  } catch {
    // No context, no reader or a body that is not JSON: there is no code.
  }
  const code = body?.error;
  const known = codes?.find((candidate) => candidate === code);
  if (known === undefined) return { error: 'unknown' };
  // Stryker disable next-line OptionalChaining: a known code means the body was read, so it is never null here
  const scope = SCOPES.find((candidate) => candidate === body?.scope);
  return scope === undefined ? { error: known } : { error: known, scope };
}
