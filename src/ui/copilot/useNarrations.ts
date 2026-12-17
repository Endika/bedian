import { useCallback, useEffect, useState } from 'preact/hooks';
import { notInRecord } from '../../application/ai/narrationRecord';
import type { PublishedNarration } from '../../application/ai/proposals';
import type { GameEvent } from '../../application/gamelog/GameEvent';
import { isNoticeOf } from '../../application/table/noticeRules';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { useRefreshWhileVisible } from '../board/useRefreshWhileVisible';
import { useServices } from '../services/ServicesProvider';

const REFRESH_MS = 5000;

export type Narrations = {
  /** What the gm published that the record does not tell. */
  waiting: readonly PublishedNarration[];
  /** Whether a proposal is being thought of. */
  thinking: boolean;
};

/** What the gm has published to the table that the record does not hold, and whether a proposal is on its way. */
export function useNarrations(campaignId: string, recorded: readonly GameEvent[]): Narrations {
  const { copilot } = useServices();
  const [narrations, setNarrations] = useState<readonly PublishedNarration[]>([]);
  const [thinking, setThinking] = useState(false);

  const load = useCallback(async () => {
    const [published, waiting] = await Promise.all([
      copilot.narrations(campaignId),
      copilot.waiting(campaignId),
    ]);
    if (published.ok) setNarrations(published.value);
    if (waiting.ok) setThinking(waiting.value);
  }, [copilot, campaignId]);

  useEffect(() => {
    load();
  }, [load]);
  // The proposal that is being thought of is not a notice, so this keeps its own pace.
  useLiveRefresh(campaignId, isNoticeOf('narrations'), load);
  useRefreshWhileVisible(load, REFRESH_MS);

  return { waiting: notInRecord(narrations, recorded), thinking };
}
