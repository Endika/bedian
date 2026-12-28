import type { CampaignMaps } from '../../application/campaign/campaignMaps';
import {
  CAMPAIGN_MAPS_UNKNOWN_MESSAGE,
  CHECKING_CAMPAIGN_MAPS_MESSAGE,
  deleteMapsLabel,
  sharedMapMessage,
} from '../../application/campaign/campaignMaps';
import '../maps/maps.css';

export type FoundMaps = CampaignMaps | 'checking' | 'unknown';

type Props = { found: FoundMaps; checked: boolean; onChange(checked: boolean): void };

export function CampaignMapsChoice({ found, checked, onChange }: Props) {
  if (found === 'checking') return <p role="status">{CHECKING_CAMPAIGN_MAPS_MESSAGE}</p>;
  if (found === 'unknown') return <p role="status">{CAMPAIGN_MAPS_UNKNOWN_MESSAGE}</p>;
  return (
    <>
      {found.own.length === 0 ? null : (
        <label class="check-inline">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => onChange(event.currentTarget.checked)}
          />
          {deleteMapsLabel(found)}
        </label>
      )}
      {found.shared.map((map) => (
        <p key={map.id}>{sharedMapMessage(map)}</p>
      ))}
    </>
  );
}
