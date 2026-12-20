import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { HitDiceView } from '../../application/rest/RestGateway';
import { askEvery, isNoticeOf } from '../../application/table/noticeRules';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { useRefreshWhileVisible } from '../board/useRefreshWhileVisible';
import { useServices } from '../services/ServicesProvider';

const REFRESH_MS = 10000;

/**
 * The hit dice of a character of a table, read again when the table says its days or its rests moved. It is null
 * until they are read, and for whoever may not see them or a server that does not have them.
 */
export function useHitDice(
  campaignId: string,
  characterId: string,
): { view: HitDiceView | null; look: () => Promise<void> } {
  const { rest } = useServices();
  const [view, setView] = useState<HitDiceView | null>(null);
  const reads = useRef(0);
  const look = useCallback(async () => {
    reads.current += 1;
    const ticket = reads.current;
    const read = await rest.hitDice(campaignId, characterId);
    if (!read.ok || ticket !== reads.current) return;
    setView(read.value);
  }, [rest, campaignId, characterId]);
  useEffect(() => {
    look();
  }, [look]);
  const link = useLiveRefresh(campaignId, isNoticeOf('days'), look);
  useRefreshWhileVisible(look, askEvery(link, REFRESH_MS));
  return { view, look };
}
