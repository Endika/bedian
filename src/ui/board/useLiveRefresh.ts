import { useEffect, useRef, useState } from 'preact/hooks';
import { createLiveRefresh } from '../../application/table/liveRefresh';
import type { TableLink, TableNotice } from '../../application/table/TableEvents';
import { useServices } from '../services/ServicesProvider';

/**
 * Calls `refresh` soon after the table says something that `matters` to this screen, once for every
 * burst of notices, and reads everything again when a lost connection comes back. Says how the
 * connection stands, so that the screen goes on asking at its own pace while it is down.
 */
export function useLiveRefresh(
  campaignId: string,
  matters: (notice: TableNotice) => boolean,
  refresh: () => void,
): TableLink {
  const { tableEvents } = useServices();
  const [link, setLink] = useState<TableLink>('down');
  const latest = useRef({ matters, refresh });
  latest.current = { matters, refresh };
  useEffect(() => {
    const live = createLiveRefresh({
      startTimer: (run, ms) => {
        const timer = setTimeout(run, ms);
        return () => clearTimeout(timer);
      },
      isHidden: () => document.hidden,
      matters: (notice) => latest.current.matters(notice),
      refresh: () => latest.current.refresh(),
    });
    const stop = tableEvents.watch(campaignId, live.notice, (now) => {
      live.link(now);
      setLink(now);
    });
    return () => {
      stop();
      live.stop();
    };
  }, [tableEvents, campaignId]);
  return link;
}
