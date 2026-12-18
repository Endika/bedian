import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Seat } from '../../application/campaign/CampaignSeats';
import { askEvery, isNoticeOf } from '../../application/table/noticeRules';
import { useServices } from '../services/ServicesProvider';
import { useLiveRefresh } from './useLiveRefresh';
import { useRefreshWhileVisible } from './useRefreshWhileVisible';

const NO_SEATS: readonly Seat[] = [];

/**
 * The seats of the table, for the game master only: the others have no use for them here. They are
 * asked for again every `everyMs` while the page is on screen, as the board is. A table
 * whose seats cannot be read is shown as having none, which leaves out the people to look from or to place.
 */
export function useSeats(
  campaignId: string,
  wanted: boolean,
  everyMs: number,
  /** Called when the table says the person is not at it: it was deleted, or they left or were taken off it. */
  onRemoved?: () => void,
): readonly Seat[] {
  const { seats } = useServices();
  const [known, setKnown] = useState(NO_SEATS);
  const removed = useRef(onRemoved);
  removed.current = onRemoved;
  const load = useCallback(async () => {
    const reply = await seats.list(campaignId);
    if (reply.ok) setKnown(reply.value);
    else if (reply.error === 'forbidden') removed.current?.();
  }, [seats, campaignId]);
  useEffect(() => {
    if (wanted) load();
  }, [load, wanted]);
  const refresh = () => wanted && load();
  const link = useLiveRefresh(campaignId, isNoticeOf('seats'), refresh);
  useRefreshWhileVisible(refresh, askEvery(link, everyMs));
  return known;
}
