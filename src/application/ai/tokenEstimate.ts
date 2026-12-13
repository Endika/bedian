const CHARS_PER_TOKEN = 4;

/**
 * A cheap, provider-neutral estimate: four characters to a token, rounded up. It is only used to
 * keep the context inside a budget, so it errs on the side of a few tokens either way.
 */
export const estimateTokens = (text: string): number => Math.ceil(text.length / CHARS_PER_TOKEN);

/**
 * The longest run of the newest items (a suffix of the list) whose rendering fits in `limit`
 * tokens; the oldest items are the ones dropped.
 */
export function newestThatFit<T>(
  items: readonly T[],
  render: (kept: readonly T[]) => string,
  limit: number,
): readonly T[] {
  for (let start = 0; start < items.length; start += 1) {
    const kept = items.slice(start);
    if (estimateTokens(render(kept)) <= limit) return kept;
  }
  return [];
}
