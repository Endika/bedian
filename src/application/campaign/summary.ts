import type { CampaignRole, CampaignSummary } from './CampaignAccess';

export const SANDBOX_LABEL = 'Partida rápida';
export const QUICK_GAME_LEAD =
  'Una mesa sin campaña: elige un mapa, pon a tus personajes y a jugar.';

const ENDED_LABEL = 'Aventura terminada';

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

function peopleLabel(count: number): string {
  return count === 1 ? '1 persona' : `${count} personas`;
}

export function summaryTitle(summary: Pick<CampaignSummary, 'kind' | 'title'>): string {
  return summary.kind === 'sandbox' ? SANDBOX_LABEL : summary.title;
}

export function summaryPath(summary: Pick<CampaignSummary, 'kind' | 'id'>): string {
  return summary.kind === 'sandbox' ? '/mesa' : `/campanas/${summary.id}/mesa`;
}

/** `detail` is null for a quick game never opened. */
export type ListedGame = {
  id: string;
  title: string;
  path: string;
  lead: string | null;
  detail: string | null;
};

const listed = (summary: CampaignSummary): ListedGame => ({
  id: summary.id,
  title: summaryTitle(summary),
  path: summaryPath(summary),
  lead: summary.kind === 'sandbox' ? QUICK_GAME_LEAD : null,
  detail: [
    roleLabel(summary.role),
    peopleLabel(summary.memberCount),
    ...(summary.ended ? [ENDED_LABEL] : []),
  ].join(' · '),
});

/** Quick game first, even before it exists: opening its table makes it. */
export function listedGames(summaries: readonly CampaignSummary[]): ListedGame[] {
  const quick = summaries.find(({ kind }) => kind === 'sandbox');
  return [
    quick
      ? listed(quick)
      : { id: 'quick', title: SANDBOX_LABEL, path: '/mesa', lead: QUICK_GAME_LEAD, detail: null },
    ...summaries.filter(({ kind }) => kind !== 'sandbox').map(listed),
  ];
}
