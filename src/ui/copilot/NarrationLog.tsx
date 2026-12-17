import { useCallback, useEffect, useState } from 'preact/hooks';
import { THINKING_MESSAGE } from '../../application/ai/copilotMessages';
import { notInRecord } from '../../application/ai/narrationRecord';
import type { PublishedNarration } from '../../application/ai/proposals';
import { speakerOf } from '../../application/ai/proposalText';
import type { GameEvent } from '../../application/gamelog/GameEvent';
import { isNoticeOf } from '../../application/table/noticeRules';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { useRefreshWhileVisible } from '../board/useRefreshWhileVisible';
import { useServices } from '../services/ServicesProvider';
import './copilot.css';

const REFRESH_MS = 5000;

type Props = {
  campaignId: string;
  /** The gm sees the proposal itself, so only the others are told that the narrator is thinking. */
  isGm: boolean;
  /** The record of the table, whose narrations are not shown twice. */
  recorded: readonly GameEvent[];
};

/** What the gm has published to the table, and for the players a note while a proposal is waiting. */
export function NarrationLog({ campaignId, isGm, recorded }: Props) {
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

  const shown = notInRecord(narrations, recorded);
  const showThinking = thinking && !isGm;
  if (shown.length === 0 && !showThinking) return null;
  return (
    <section class="section narration-log" aria-labelledby="narration-title">
      <h2 id="narration-title">Lo que cuenta el máster</h2>
      <p class="narration-thinking" role="status">
        {showThinking ? THINKING_MESSAGE : ''}
      </p>
      <div role="log" aria-live="polite" aria-relevant="additions" aria-label="Narración">
        <ol class="narration-list">
          {shown.map((narration) => (
            <li key={narration.id}>
              {narration.blocks.map((block, index) => (
                <p key={index}>
                  {block.kind === 'speech' ? (
                    <>
                      <strong>{speakerOf(block, narration.names)}:</strong> «{block.text}»
                    </>
                  ) : (
                    block.text
                  )}
                </p>
              ))}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
