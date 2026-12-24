import { useEffect, useState } from 'preact/hooks';
import type { CampaignRole } from '../../../application/campaign/CampaignAccess';
import { campaignErrorMessage } from '../../../application/campaign/messages';
import { type BarColors, DEFAULT_BAR_COLORS } from '../../../domain/campaign/barColors';
import { DEFAULT_DISTANCE_UNIT, type DistanceUnit } from '../../../domain/campaign/distanceUnit';
import type { GmMode } from '../../../domain/campaign/tableSettings';
import { useServices } from '../../services/ServicesProvider';

type Known = {
  /** Null, as the mode and who directs, until the settings are read. */
  role: CampaignRole | null;
  gmMode: GmMode | null;
  gmId: string | null;
  distanceUnit: DistanceUnit;
  barColors: BarColors;
  allowPhysicalDice: boolean;
};

const UNREAD: Known = {
  role: null,
  gmMode: null,
  gmId: null,
  distanceUnit: DEFAULT_DISTANCE_UNIT,
  barColors: DEFAULT_BAR_COLORS,
  allowPhysicalDice: false,
};

/** The settings of the table and the part of whoever looks in it, with the switch of the physical dice. */
export function useTableSettings(campaignId: string) {
  const { campaigns } = useServices();
  const [known, setKnown] = useState(UNREAD);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    campaigns.getSettings(campaignId).then((result) => {
      if (cancelled) return;
      if (result.ok) setKnown(result.value);
      else setError(campaignErrorMessage(result.error));
    });
    return () => {
      cancelled = true;
    };
  }, [campaigns, campaignId]);

  const togglePhysical = async (allowed: boolean) => {
    if (saving) return;
    setError(null);
    setSaving(true);
    const result = await campaigns.setPhysicalDice(campaignId, allowed);
    setSaving(false);
    if (result.ok) {
      const { allowPhysicalDice } = result.value;
      setKnown((now) => ({ ...now, allowPhysicalDice }));
    } else setError(campaignErrorMessage(result.error));
  };

  return { ...known, error, saving, togglePhysical };
}
