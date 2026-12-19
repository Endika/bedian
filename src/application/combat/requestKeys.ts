import type { CombatResult } from './CombatGateway';

/** The key of the act the person asked for, and which act it is. */
export type KeptKey = { signature: string; value: string };

/** What is not known after it fails: the request may have got there and been done, so the same key asks again. */
const UNDETERMINED: readonly string[] = ['network', 'unknown', 'unavailable'];

/** The key for the act with this signature: the one kept if it is the same act asked again, else a new one. */
export const keyFor = (kept: KeptKey | null, signature: string, fresh: () => string): KeptKey =>
  kept?.signature === signature ? kept : { signature, value: fresh() };

/** The key to keep once the act is answered: only one whose fate is unknown, which the person may ask again. */
export const keptAfter = (key: KeptKey, answer: CombatResult<unknown>): KeptKey | null =>
  !answer.ok && UNDETERMINED.includes(answer.error) ? key : null;
