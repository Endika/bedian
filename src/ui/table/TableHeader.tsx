import type { ComponentChildren } from 'preact';
import { SANDBOX_LABEL, summaryTitle } from '../../application/campaign/summary';
import { withBase } from '../../application/navigation/paths';
import { PageHeader } from '../layout/PageHeader';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';
import { DayControl } from './DayControl';
import { SessionControl } from './SessionControl';
import { SoundSettings } from './SoundSettings';

const FALLBACK_TITLE = 'Mesa';
const LEAD =
  'Tira los dados y deja constancia: cada tirada la decide el servidor, no el dado de la pantalla.';

/** The title of the game whose table this is, with the way to manage it and what the person may do about it. The quick game has nothing to manage: its settings are the table's own. */
export function TableHeader({
  campaignId,
  children,
}: {
  campaignId: string | null;
  /** What the person may do about the table, beside the way to manage it. */
  children?: ComponentChildren;
}) {
  const { campaigns } = useServices();
  const { state } = useLoad(
    async () => (campaignId === null ? null : await campaigns.listMine()),
    [campaigns, campaignId],
  );
  const listed = state.status === 'ready' && state.data?.ok ? state.data.value : [];
  const found = listed.find((summary) => summary.id === campaignId);
  const title = campaignId === null ? SANDBOX_LABEL : found ? summaryTitle(found) : FALLBACK_TITLE;
  return (
    <div class="table-header">
      <PageHeader title={title} lead={LEAD} />
      <div class="table-header-actions">
        {children}
        <SoundSettings />
        {campaignId === null ? null : (
          <>
            <DayControl
              key={`day-${campaignId}`}
              campaignId={campaignId}
              isGm={found?.role === 'gm'}
            />
            <SessionControl key={campaignId} campaignId={campaignId} isGm={found?.role === 'gm'} />
            <a class="button button-quiet" href={withBase(`/campanas/${campaignId}`)}>
              Gestionar la partida
            </a>
          </>
        )}
      </div>
    </div>
  );
}
