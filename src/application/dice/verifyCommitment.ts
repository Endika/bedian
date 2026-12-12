import { computeCommitment, type Sha256 } from '../../domain/dice/commitment';
import type { RollMessage, RollResult } from './RollMessage';

/**
 * What a hidden roll can claim: `sealed` (nothing to check yet), `verified` (the result and salt
 * hash to the commitment), or `tampered` (they do not, or the roll has no commitment to check).
 */
export type CommitmentStatus = 'sealed' | 'verified' | 'tampered';

/** SHA-256 with WebCrypto, which the browser and Node both have. */
export const webCryptoSha256: Sha256 = async (data) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', data));

/**
 * Recomputes the commitment of a hidden roll from its id, notation, result and salt. Nothing is
 * trusted but the commitment the server published before anyone could see the result.
 */
export async function verifyCommitment(
  roll: Pick<RollMessage, 'id' | 'spec' | 'commitment'>,
  result: RollResult | null,
  salt: string | null,
  sha256: Sha256 = webCryptoSha256,
): Promise<CommitmentStatus> {
  if (result === null || salt === null) return 'sealed';
  if (roll.commitment === null) return 'tampered';
  const expected = await computeCommitment(sha256, roll.id, roll.spec, result, salt);
  return expected === roll.commitment ? 'verified' : 'tampered';
}
