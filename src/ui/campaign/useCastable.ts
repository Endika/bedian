import { useEffect, useState } from 'preact/hooks';
import type {
  CampaignSeats,
  Castable,
  Seat,
  SeatError,
} from '../../application/campaign/CampaignSeats';

export type CastableState =
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly error: SeatError }
  | { readonly status: 'ready'; readonly castable: readonly Castable[] };

/**
 * What the gm may cast in each seat, asked for again whenever the seats are, since who sits where
 * decides it. The old answer stays on screen until the new one arrives, so the controls do not blink.
 */
export function useCastable(
  api: CampaignSeats,
  campaignId: string,
  wanted: boolean,
  seats: readonly Seat[],
): { state: CastableState; retry: () => void } {
  const [state, setState] = useState<CastableState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!wanted) return;
    let current = true;
    api.listCastable(campaignId).then(
      (result) => {
        if (current) {
          setState(
            result.ok
              ? { status: 'ready', castable: result.value }
              : { status: 'failed', error: result.error },
          );
        }
      },
      () => {
        if (current) setState({ status: 'failed', error: 'unknown' });
      },
    );
    return () => {
      current = false;
    };
  }, [api, campaignId, wanted, seats, attempt]);

  return { state, retry: () => setAttempt((count) => count + 1) };
}
