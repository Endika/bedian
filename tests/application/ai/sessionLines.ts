import type { SessionLine } from '../../../src/application/ai/sessionTranscript';
import type {
  EventContent,
  EventVisibility,
  GameActor,
} from '../../../src/application/gamelog/GameEvent';

export const ID = '10000000-0000-4000-8000-000000000001';
export const COMBAT = '20000000-0000-4000-8000-000000000002';
export const TWIN = '30000000-0000-4000-8000-000000000003';

const PERSON: GameActor = { kind: 'person', userId: 'user-1' };

/** A line of a session: who said it is the name of their character, never the account. */
export function line(
  seq: number,
  content: EventContent,
  options: {
    visibility?: EventVisibility;
    actor?: GameActor;
    author?: string | null;
    runsTable?: boolean;
  } = {},
): SessionLine {
  return {
    event: {
      seq,
      actor: options.actor ?? PERSON,
      visibility: options.visibility ?? 'all',
      createdAt: '2027-01-01T00:00:00Z',
      content,
    },
    author: options.author === undefined ? 'Aldara' : options.author,
    runsTable: options.runsTable ?? false,
  };
}
