import { useEffect, useState } from 'preact/hooks';
import type { TurnState } from '../../application/table/TurnState';
import { aiThinking } from '../../application/table/turnBanner';

/** Longer than any answer takes; past it the AI is taken for gone. */
export const GIVE_UP_MS = 120_000;

/** What the table waits for while the AI answers (`aiThinking`), until so long goes by without news that nobody should wait any more. */
export function useAiThinking(state: TurnState, aiRuns: boolean): string | null {
  const thinking = aiThinking(state, aiRuns);
  const [gaveUp, setGaveUp] = useState(false);
  // Each step of the AI is news, and the wait starts again.
  useEffect(() => {
    setGaveUp(false);
    if (thinking === null) return;
    const timer = setTimeout(() => setGaveUp(true), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [thinking, state.updatedAt]);
  return gaveUp ? null : thinking;
}
