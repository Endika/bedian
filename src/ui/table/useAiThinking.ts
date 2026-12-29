import { useEffect, useState } from 'preact/hooks';
import type { TurnState } from '../../application/table/TurnState';
import { aiThinking, type Waiting } from '../../application/table/turnBanner';

/** Longer than any answer takes; past it the AI is taken for gone. */
export const GIVE_UP_MS = 120_000;

export function useAiThinking(state: TurnState, aiRuns: boolean): Waiting | null {
  const thinking = aiThinking(state, aiRuns);
  const waits = thinking !== null;
  const [gaveUp, setGaveUp] = useState(false);
  // Each step of the AI is news, and the wait starts again.
  useEffect(() => {
    setGaveUp(false);
    if (!waits) return;
    const timer = setTimeout(() => setGaveUp(true), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [waits, state.updatedAt]);
  return gaveUp ? null : thinking;
}
