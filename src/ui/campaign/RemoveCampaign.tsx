import { useState } from 'preact/hooks';
import type { CampaignSummary } from '../../application/campaign/CampaignAccess';
import { removalOf, removeCampaign } from '../../application/campaign/removal';
import { ConfirmDialog } from '../pages/characters/ConfirmDialog';
import { useServices } from '../services/ServicesProvider';
import '../pages/characters/sheet/sheet.css';
import '../auth/forms.css';

/**
 * The control that takes a campaign off the person's shelf, with its question: the gm deletes it for
 * everyone, a player only leaves it. Says nothing for the quick game, which is not removed from here.
 */
export function RemoveCampaign({
  campaign,
  onRemoved,
}: {
  readonly campaign: Pick<CampaignSummary, 'id' | 'kind' | 'role' | 'title'>;
  /** Called with what to tell the person once the campaign is gone from their side. */
  readonly onRemoved: (done: string) => void;
}) {
  const { campaigns } = useServices();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const removal = removalOf(campaign);
  if (!removal) return null;

  const confirm = async () => {
    setBusy(true);
    const result = await removeCampaign(campaigns, removal.action, campaign.id);
    setBusy(false);
    if (result.ok) onRemoved(removal.done);
    else setError(result.message);
  };

  return (
    <>
      <button
        type="button"
        class="button button-quiet"
        onClick={() => {
          setError(null);
          setAsking(true);
        }}
      >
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
        />
      ) : null}
    </>
  );
}
