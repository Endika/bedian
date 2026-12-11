import { useEffect, useState } from 'preact/hooks';
import type { RollMessage, RollResult } from '../../application/dice/RollMessage';
import { type CommitmentStatus, verifyCommitment } from '../../application/dice/verifyCommitment';

/** `unavailable`: this browser cannot hash, which says nothing about the roll. */
export type CheckState = CommitmentStatus | 'unavailable';

/** The state of a hidden roll's commitment, or null while the hash is being recomputed. */
export function useCommitmentStatus(
  roll: Pick<RollMessage, 'id' | 'spec' | 'commitment'>,
  result: RollResult | null,
  salt: string | null,
): CheckState | null {
  const [checked, setChecked] = useState<{ key: string; status: CheckState } | null>(null);
  const key = JSON.stringify([roll.id, roll.spec, roll.commitment, result, salt]);

  useEffect(() => {
    let current = true;
    verifyCommitment(roll, result, salt)
      .catch((): CheckState => 'unavailable')
      .then((status) => {
        if (current) setChecked({ key, status });
      });
    return () => {
      current = false;
    };
  }, [key, roll, result, salt]);

  return checked?.key === key ? checked.status : null;
}
