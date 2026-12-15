import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import {
  appendChronicle,
  type ChronicleEntry,
  chronicleOf,
} from '../../application/campaign/companionTable/chronicle';
import { companionTurnMessage } from '../../application/campaign/companionTable/companionMessages';
import {
  playRound,
  type TableCompanion,
} from '../../application/campaign/companionTable/companionRound';
import { useServices } from '../services/ServicesProvider';

type Inputs = {
  campaignId: string;
  boardId: string;
  companions: readonly TableCompanion[];
  /** Whether a turn of a person sets the companions going. */
  auto: boolean;
  /** Goes up by one each time a person finishes a turn. */
  turn: number;
};

const STOPPED = 'Has parado los turnos que faltaban. El que ya estaba en marcha termina.';

/**
 * The turns of the AI companions at the table. A round plays each companion once, one after the
 * other, and only starts when a person finishes a turn (if the table lets the companions play on
 * their own) or when the game master asks for it: a turn that comes while a round is under way is
 * dropped, so the companions never answer each other in a loop.
 */
export function useCompanionTurns({ campaignId, boardId, companions, auto, turn }: Inputs) {
  const { gm } = useServices();
  const running = useRef(false);
  const stopAsked = useRef(false);
  const seenTurn = useRef(turn);
  const [thinking, setThinking] = useState<string | null>(null);
  const [log, setLog] = useState<readonly ChronicleEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const play = useCallback(
    async (who: readonly TableCompanion[]) => {
      if (running.current || who.length === 0) return;
      running.current = true;
      stopAsked.current = false;
      setError(null);
      setNote('');
      const end = await playRound(gm, { campaignId, boardId }, who, {
        stopped: () => stopAsked.current,
        started: ({ name }) => {
          setThinking(name);
          setNote(`${name} está pensando su turno…`);
        },
        played: ({ name }, answer) =>
          setLog((now) => appendChronicle(now, chronicleOf(name, answer))),
      });
      running.current = false;
      setThinking(null);
      if (end.kind === 'failed') {
        setNote('');
        setError(
          `${end.companion.name} no ha podido jugar. ${companionTurnMessage(end.error, end.companion.name)}`,
        );
      } else {
        setNote(end.kind === 'stopped' ? STOPPED : '');
      }
    },
    [gm, campaignId, boardId],
  );

  useEffect(() => {
    if (turn === seenTurn.current) return;
    seenTurn.current = turn;
    if (auto) play(companions);
  }, [turn, auto, play, companions]);

  return {
    log,
    error,
    note,
    thinking,
    play,
    stop: () => {
      stopAsked.current = true;
    },
  };
}
