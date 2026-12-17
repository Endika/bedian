import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import {
  appendChronicle,
  type ChronicleEntry,
  chronicleOf,
  turnNotice,
} from '../../application/campaign/companionTable/chronicle';
import { companionTurnMessage } from '../../application/campaign/companionTable/companionMessages';
import {
  playRound,
  type TableCompanion,
} from '../../application/campaign/companionTable/companionRound';
import { useServices } from '../services/ServicesProvider';

type Inputs = {
  campaignId: string;
  /** The board the group plays on; none while the game master has not taken the group to one. */
  boardId: string | null;
};

/** How long the notices of the turns that finished stay on screen after the last one. */
export const NOTICE_MS = 8000;

/**
 * The turns of the AI companions at the table, given by hand by the game master: the round of the
 * table plays them on its own (see `useTurn`). A turn asked for while another is under way is
 * dropped. It lives above the board that is shown, so that browsing another board does not touch a
 * turn.
 */
export function useCompanionTurns({ campaignId, boardId }: Inputs) {
  const { gm } = useServices();
  const running = useRef(false);
  const [thinking, setThinking] = useState<string | null>(null);
  const [log, setLog] = useState<readonly ChronicleEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [notices, setNotices] = useState<readonly string[]>([]);
  const [finished, setFinished] = useState(0);

  const play = useCallback(
    async (who: readonly TableCompanion[]) => {
      if (running.current || boardId === null || who.length === 0) return;
      running.current = true;
      setError(null);
      setNote('');
      setNotices([]);
      const end = await playRound(gm, { campaignId, boardId }, who, {
        stopped: () => false,
        started: ({ name }) => {
          setThinking(name);
          setNote(`${name} está pensando su turno…`);
        },
        played: ({ name }, answer) => {
          setLog((now) => appendChronicle(now, chronicleOf(name, answer)));
          setNotices((now) => [...now, turnNotice(name, answer)]);
          setFinished((count) => count + 1);
        },
      });
      running.current = false;
      setThinking(null);
      setNote('');
      if (end.kind === 'failed') {
        setError(
          `${end.companion.name} no ha podido jugar. ${companionTurnMessage(end.error, end.companion.name, end.scope)}`,
        );
        setFinished((count) => count + 1);
      }
    },
    [gm, campaignId, boardId],
  );

  useEffect(() => {
    if (notices.length === 0) return;
    const timer = setTimeout(() => setNotices([]), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notices]);

  return {
    log,
    error,
    note,
    notices,
    finished,
    thinking,
    play,
    dismissError: () => setError(null),
  };
}
