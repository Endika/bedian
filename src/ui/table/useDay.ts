import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { askEvery, isNoticeOf } from '../../application/table/noticeRules';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { useRefreshWhileVisible } from '../board/useRefreshWhileVisible';
import { useServices } from '../services/ServicesProvider';

const REFRESH_MS = 10000;

/**
 * The day of the game of a table, read again when the table says it moved. It is null until it is read,
 * so a server that does not have days shows nothing.
 */
export function useDay(campaignId: string): { day: number | null; look: () => Promise<void> } {
  const { rest } = useServices();
  const [day, setDay] = useState<number | null>(null);
  const reads = useRef(0);
  const look = useCallback(async () => {
    reads.current += 1;
    const ticket = reads.current;
    const read = await rest.day(campaignId);
    if (!read.ok || ticket !== reads.current) return;
    setDay(read.value);
  }, [rest, campaignId]);
  useEffect(() => {
    look();
  }, [look]);
  const link = useLiveRefresh(campaignId, isNoticeOf('days'), look);
  useRefreshWhileVisible(look, askEvery(link, REFRESH_MS));
  return { day, look };
}
