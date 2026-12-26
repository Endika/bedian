import type { GameEvent } from './GameEvent';

export const storyBegun = (events: readonly GameEvent[]): boolean =>
  events.some(({ content }) =>
    content.kind === 'message'
      ? content.style !== 'ooc'
      : content.kind === 'narration' || content.kind === 'speech',
  );
