import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Seat } from '../../application/campaign/CampaignSeats';
import { askEvery, isNoticeOf } from '../../application/table/noticeRules';
import { useServices } from '../services/ServicesProvider';
import { useLiveRefresh } from './useLiveRefresh';
import { useRefreshWhileVisible } from './useRefreshWhileVisible';

const NO_SEATS: readonly Seat[] = [];

/** `answered` once the table has replied, with seats or without. */
export type SeatList = { seats: readonly Seat[]; answered: boolean };

/** For the game master only. A table whose seats cannot be read is shown as having none. */
export function useSeatList(
  campaignId: string,
  wanted: boolean,
  everyMs: number,
  /** The person is no longer at the table: it was deleted, or they left or were removed. */
  onRemoved?: () => void,
): SeatList {
  const { seats } = useServices();
  const [known, setKnown] = useState(NO_SEATS);
  const [answered, setAnswered] = useState(false);
  const removed = useRef(onRemoved);
  removed.current = onRemoved;
  const load = useCallback(async () => {
    const reply = await seats.list(campaignId);
    setAnswered(true);
    if (reply.ok) setKnown(reply.value);
    else if (reply.error === 'forbidden') removed.current?.();
  }, [seats, campaignId]);
  useEffect(() => {
    if (wanted) load();
  }, [load, wanted]);
  const refresh = () => wanted && load();
  const link = useLiveRefresh(campaignId, isNoticeOf('seats'), refresh);
  useRefreshWhileVisible(refresh, askEvery(link, everyMs));
  return { seats: known, answered };
}

export function useSeats(
  campaignId: string,
  wanted: boolean,
  everyMs: number,
  onRemoved?: () => void,
): readonly Seat[] {
  return useSeatList(campaignId, wanted, everyMs, onRemoved).seats;
}
