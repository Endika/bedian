type FunctionError = { name?: unknown; context?: unknown };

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
  return codes?.find((known) => known === code) ?? 'unknown';
}
