import { useEffect, useState } from 'preact/hooks';
import { campaignErrorMessage } from '../../application/campaign/messages';
import { SRD_MECHANICS_ID } from '../../domain/mechanics/mechanicsIds';
import { useServices } from '../services/ServicesProvider';

type Sandbox = { campaignId: string | null; error: string | null };

/** Opens the person's own test table, which the table and its settings pages share. */
export function useSandbox(): Sandbox {
  const { campaigns } = useServices();
  const [sandbox, setSandbox] = useState<Sandbox>({ campaignId: null, error: null });

  useEffect(() => {
    let cancelled = false;
    campaigns.ensureSandbox(SRD_MECHANICS_ID).then((result) => {
      if (cancelled) return;
      setSandbox(
        result.ok
          ? { campaignId: result.value.id, error: null }
          : { campaignId: null, error: campaignErrorMessage(result.error) },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [campaigns]);

  return sandbox;
}
