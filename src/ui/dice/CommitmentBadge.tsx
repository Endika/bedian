import type { RollMessage, RollResult } from '../../application/dice/RollMessage';
import { Icon } from '../layout/icons';
import { useCommitmentStatus } from './useCommitmentStatus';

const BADGES = {
  sealed: { icon: 'sealed', text: 'Sellada' },
  verified: { icon: 'sealed-checked', text: 'Sellada y comprobada' },
  tampered: { icon: 'tampered', text: 'Manipulada' },
  unavailable: { icon: 'unchecked', text: 'No se puede comprobar aquí' },
} as const;

type CommitmentBadgeProps = {
  roll: Pick<RollMessage, 'id' | 'spec' | 'commitment'>;
  result: RollResult | null;
  salt: string | null;
};

/** The state of a hidden roll's commitment in words and an icon, never in colour alone. */
export function CommitmentBadge({ roll, result, salt }: CommitmentBadgeProps) {
  const status = useCommitmentStatus(roll, result, salt);
  if (status === null) return <span class="roll-badge roll-seal">Comprobando…</span>;
  const { icon, text } = BADGES[status];
  return (
    <span class="roll-badge roll-seal" data-seal={status}>
      <Icon name={icon} size={16} /> {text}
    </span>
  );
}
