export type KeptKey = { signature: string; value: string };

/** The request may have been done, so the same key asks again. */
const UNDETERMINED: readonly string[] = ['network', 'unknown', 'unavailable'];

export const keyFor = (kept: KeptKey | null, signature: string, fresh: () => string): KeptKey =>
  kept?.signature === signature ? kept : { signature, value: fresh() };

/** Kept only when its fate is unknown. */
export const keptAfter = <Answer extends { ok: true } | { ok: false; error: string }>(
  key: KeptKey,
  answer: Answer,
): KeptKey | null => (!answer.ok && UNDETERMINED.includes(answer.error) ? key : null);
