import type { StateBadge } from '../../../application/campaign/dossier/dossierSummaryMessages';

/** Icon and words, so a state never depends on colour. */
export function StatePill({ badge }: { badge: StateBadge }) {
  return (
    <span class={`dossier-pill dossier-pill-${badge.state}`}>
      <span aria-hidden="true">{badge.icon}</span> {badge.text}
    </span>
  );
}
