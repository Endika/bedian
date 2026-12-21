import type { StateBadge } from '../../../application/campaign/dossier/dossierSummaryMessages';

/** A state in an icon and in words, so that it never depends on the colour. */
export function StatePill({ badge }: { badge: StateBadge }) {
  return (
    <span class={`dossier-pill dossier-pill-${badge.state}`}>
      <span aria-hidden="true">{badge.icon}</span> {badge.text}
    </span>
  );
}
