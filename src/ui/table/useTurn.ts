import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { askEvery, isNoticeOf } from '../../application/table/noticeRules';
import type { AdvanceNext } from '../../application/table/TurnGateway';
import { IDLE_TURN, type TurnState, waitsForAi } from '../../application/table/TurnState';
import { jitterOf, next } from '../../application/table/turnDriver';
import { useLiveRefresh } from '../board/useLiveRefresh';
import { useRefreshWhileVisible } from '../board/useRefreshWhileVisible';
import { useServices } from '../services/ServicesProvider';

const REFRESH_MS = 5000;

export const TURN_ERROR = 'No se ha podido. Inténtalo otra vez.';

export type TurnView = {
  state: TurnState;
  /** False once the server has said that no model is wired here: the AI's steps are not asked for again. */
  aiAvailable: boolean;
  /** What went wrong with the last thing the person asked for, if anything. */
  error: string | null;
  /** True while a retry or the end of an answer is on its way. */
  busy: boolean;
  retry(): Promise<void>;
  endAnswer(): Promise<void>;
  /**
   * Asks for the next step at once, without the wait of a screen that only watches. For the screen whose person has just
   * done something that gives the AI its turn (approving a proposal, passing a turn): nobody else is told to hurry.
   */
  pushOn(): Promise<void>;
  /** Whether the combat waits for a person to say if it goes on, with no character of a player on its feet. */
  asking: boolean;
  /** Lets the AI play the combat on, until the table is with the players again. */
  goOn(): Promise<void>;
};

/**
 * The round of the table on this screen: where it stands, kept fresh by the notices of the table and
 * by asking now and then, and pushed on when it is this screen's turn to do so (see `turnDriver`).
 * It lives with the table, so that whoever has it open keeps the round going.
 */
export function useTurn(campaignId: string, userId: string, random = Math.random): TurnView {
  const { turn } = useServices();
  const [state, setState] = useState<TurnState>(IDLE_TURN);
  const [aiAvailable, setAiAvailable] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const stateRef = useRef(state);
  const available = useRef(true);
  const lastAnswer = useRef<AdvanceNext | null>(null);
  const [askedRound, setAskedRound] = useState<number | null>(null);
  const askedRef = useRef<number | null>(null);
  const onward = useRef(false);
  const running = useRef(false);
  const again = useRef(false);
  const alive = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [jitterMs] = useState(() => jitterOf(random()));

  const askAt = useCallback((round: number | null) => {
    askedRef.current = round;
    setAskedRound(round);
  }, []);

  const look = useCallback(async () => {
    const read = await turn.read(campaignId);
    if (!alive.current || !read.ok) return null;
    stateRef.current = read.value;
    setState(read.value);
    if (read.value.lastError === 'not_configured') {
      available.current = false;
      setAiAvailable(false);
    }
    return read.value;
  }, [turn, campaignId]);

  const drive = useCallback(
    async function drive(): Promise<void> {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      if (running.current) {
        // The step under way may take a minute: the screen is told where the round stands meanwhile.
        again.current = true;
        await look();
        return;
      }
      running.current = true;
      try {
        do {
          again.current = false;
          await step();
        } while (again.current && alive.current);
      } finally {
        running.current = false;
      }

      async function step(): Promise<void> {
        for (;;) {
          const current = await look();
          if (current === null || !available.current) return;
          if (!waitsForAi(current)) onward.current = false;
          else if (askedRef.current === current.round) return;
          const move = next(current, Date.now(), userId, lastAnswer.current, jitterMs);
          lastAnswer.current = null;
          if (move === 'idle') return;
          if (move !== 'advance-now') {
            timer.current = setTimeout(drive, move.waitMs);
            return;
          }
          const done = await turn.advance(campaignId, onward.current);
          if (done.ok && done.value.next === 'ask') {
            askAt(current.round);
            return;
          }
          if (!done.ok || done.value.ran === 'none') return;
          lastAnswer.current = done.value.next;
        }
      }
    },
    [turn, campaignId, userId, jitterMs, look, askAt],
  );

  useEffect(() => {
    alive.current = true;
    drive();
    return () => {
      alive.current = false;
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, [drive]);
  const link = useLiveRefresh(campaignId, isNoticeOf('turn'), drive);
  useRefreshWhileVisible(drive, askEvery(link, REFRESH_MS));

  const ask = async (run: () => Promise<{ ok: boolean }>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const done = await run();
    setBusy(false);
    if (!done.ok) setError(TURN_ERROR);
    else lastAnswer.current = 'run';
    await drive();
  };

  const pushOn = async () => {
    lastAnswer.current = 'run';
    await drive();
  };

  const goOn = async () => {
    onward.current = true;
    askAt(null);
    await pushOn();
  };

  return {
    state,
    aiAvailable,
    error,
    busy,
    retry: () => ask(() => turn.retry(campaignId)),
    endAnswer: () => ask(() => turn.endGmAnswer(campaignId, stateRef.current.round)),
    pushOn,
    asking: askedRound === state.round && waitsForAi(state),
    goOn,
  };
}
