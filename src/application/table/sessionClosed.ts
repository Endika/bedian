import type { GameEvent } from '../gamelog/GameEvent';

/** By the chat lines: nothing written since the last session ended. */
export function sessionClosed(events: readonly Pick<GameEvent, 'content'>[]): boolean {
  const last = events
    .map(({ content }) => content)
    .filter(({ kind }) => kind === 'session' || kind === 'message')
    .at(-1);
  return last?.kind === 'session' && last.step === 'end';
}
