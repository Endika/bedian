import { useEffect, useState } from 'preact/hooks';
import type { CampaignSeats, Seat, SeatError } from '../../application/campaign/CampaignSeats';

export type SeatsState =
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly error: SeatError }
  | { readonly status: 'ready'; readonly seats: readonly Seat[] };

/** The seats of a table. Reloading keeps showing the old ones until the new ones arrive, so the page does not jump. */
export function useSeats(
  api: CampaignSeats,
  campaignId: string,
  /** Changes when the seats were changed from outside this hook, so they are read again. */
  changed = 0,
): { state: SeatsState; reload: () => Promise<void> } {
  const [state, setState] = useState<SeatsState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    api.list(campaignId).then(
      (result) => {
        if (current) {
          setState(
            result.ok
              ? { status: 'ready', seats: result.value }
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
  }, [api, campaignId, attempt, changed]);

  return {
    state,
    reload: async () => {
      setState((before) => (before.status === 'ready' ? before : { status: 'loading' }));
      setAttempt((count) => count + 1);
    },
  };
}
