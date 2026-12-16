import { useEffect, useRef } from 'preact/hooks';
import type { TableNotice } from '../../application/table/TableEvents';
import { useServices } from '../services/ServicesProvider';

/** How long notices are gathered before the screen asks again: a burst of changes is one request. */
export const GATHER_MS = 150;

/**
 * Calls `refresh` soon after the table says something that `matters` to this screen, once for every
 * burst of notices. A notice is judged again when the time is up, so one the screen has caught up with
 * meanwhile asks for nothing. Nothing is heard in a hidden page, which refreshes when it is shown.
 */
export function useLiveRefresh(
  campaignId: string,
  matters: (notice: TableNotice) => boolean,
  refresh: () => void,
) {
  const { tableEvents } = useServices();
  const latest = useRef({ matters, refresh });
  latest.current = { matters, refresh };
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let heard: TableNotice | null = null;
    const stop = tableEvents.watch(campaignId, (notice) => {
      if (document.hidden || !latest.current.matters(notice)) return;
      heard = notice;
      if (timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        if (latest.current.matters(heard as TableNotice)) latest.current.refresh();
      }, GATHER_MS);
    });
    return () => {
      stop();
      if (timer !== null) clearTimeout(timer);
    };
  }, [tableEvents, campaignId]);
}
