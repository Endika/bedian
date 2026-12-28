import { useState } from 'preact/hooks';
import type { CampaignSummary } from '../../application/campaign/CampaignAccess';
import { deleteMaps, mapsOfCampaign } from '../../application/campaign/campaignMaps';
import { removalOf, removeCampaign } from '../../application/campaign/removal';
import { ConfirmDialog } from '../pages/characters/ConfirmDialog';
import { useServices } from '../services/ServicesProvider';
import { CampaignMapsChoice, type FoundMaps } from './CampaignMapsChoice';
import '../pages/characters/sheet/sheet.css';
import '../auth/forms.css';

/** The gm deletes the campaign for everyone, a player only leaves it; renders nothing for the quick game. */
export function RemoveCampaign({
  campaign,
  onRemoved,
}: {
  readonly campaign: Pick<CampaignSummary, 'id' | 'kind' | 'role' | 'title'>;
  readonly onRemoved: (done: string) => void;
}) {
  const { campaigns, dossiers, board, maps } = useServices();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<FoundMaps>('checking');
  const [withMaps, setWithMaps] = useState(false);
  const removal = removalOf(campaign);
  if (!removal) return null;

  const confirm = async () => {
    setBusy(true);
    const result = await removeCampaign(campaigns, removal.action, campaign.id);
    const left =
      result.ok && withMaps && typeof found === 'object' ? await deleteMaps(maps, found.own) : '';
    setBusy(false);
    if (result.ok) onRemoved(removal.done + left);
    else setError(result.message);
  };

  const ask = () => {
    setError(null);
    setWithMaps(false);
    setFound('checking');
    setAsking(true);
    if (removal.action === 'delete') {
      void mapsOfCampaign({ campaigns, dossiers, board, maps }, campaign.id).then((all) =>
        setFound(all ?? 'unknown'),
      );
    }
  };

  return (
    <>
      <button type="button" class="button button-quiet" onClick={ask}>
        {removal.buttonLabel}
      </button>
      {asking ? (
        <ConfirmDialog
          id={`remove-${campaign.id}`}
          title={removal.title}
          body={removal.body}
          confirmLabel={removal.confirmLabel}
          cancelLabel={removal.cancelLabel}
          busy={busy}
          error={error}
          onConfirm={confirm}
          onCancel={() => setAsking(false)}
        >
          {removal.action === 'delete' ? (
            <CampaignMapsChoice found={found} checked={withMaps} onChange={setWithMaps} />
          ) : null}
        </ConfirmDialog>
      ) : null}
    </>
  );
}
