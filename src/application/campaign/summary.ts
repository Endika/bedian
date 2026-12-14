import type { CampaignRole, CampaignSummary } from './CampaignAccess';

export const SANDBOX_LABEL = 'Mesa de pruebas';

const ROLE_LABELS: Record<CampaignRole, string> = { gm: 'Diriges', player: 'Juegas' };

export function roleLabel(role: CampaignRole): string {
  return ROLE_LABELS[role];
}

const ROLE_LEADS: Record<CampaignRole, string> = {
  gm: 'Diriges esta campaña.',
  player: 'Juegas en esta campaña.',
};

export function roleLead(role: CampaignRole): string {
  return ROLE_LEADS[role];
}

export function peopleLabel(count: number): string {
  return count === 1 ? '1 persona' : `${count} personas`;
}

/** What the list calls a campaign: the test table always has the same name. */
export function summaryTitle(summary: Pick<CampaignSummary, 'kind' | 'title'>): string {
  return summary.kind === 'sandbox' ? SANDBOX_LABEL : summary.title;
}

/** Where a campaign opens: the test table has its own page. */
export function summaryPath(summary: Pick<CampaignSummary, 'kind' | 'id'>): string {
  return summary.kind === 'sandbox' ? '/mesa' : `/campanas/${summary.id}`;
}
