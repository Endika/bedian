// Generated from src/server/gamelog/rollEvents.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RollEvents, RollRow } from '../dice/ports.ts';
import type { EventActor, GameEventStore, NewGameEvent } from './ports.ts';

/** After this the roll is answered without waiting for the record. */
export const WRITE_TIMEOUT_MS = 2000;

const base = (roll: RollRow, userId: string, actor: EventActor | undefined) => ({
  campaignId: roll.campaign_id,
  actor: actor ?? ({ kind: 'person', userId } as const),
  visibility: 'all' as const,
  audienceUserId: null,
});

/** A failed event never fails the roll, which is already stored. */
export function createRollEvents(store: GameEventStore, actor?: EventActor): RollEvents {
  const write = async (event: NewGameEvent): Promise<void> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const slow = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, WRITE_TIMEOUT_MS);
    });
    try {
      await Promise.race([store.append(event).then(() => undefined), slow]);
    } catch {
      // The roll is safe in its own table; the record can miss a line, never the roll.
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    rolled: (roll) =>
      write({
        ...base(roll, roll.actor_id, actor),
        kind: 'roll',
        body:
          roll.total === null
            ? {
                roll_id: roll.id,
                spec: roll.spec,
                purpose: roll.purpose,
                sealed: true,
                hidden: roll.visibility === 'self' ? 'self' : 'gm',
              }
            : {
                roll_id: roll.id,
                spec: roll.spec,
                purpose: roll.purpose,
                sealed: false,
                total: roll.total,
                success: roll.success,
              },
        requestKey: roll.request_key,
      }),

    async revealed(roll, userId) {
      if (roll.total === null) return;
      await write({
        ...base(roll, userId, actor),
        kind: 'roll_revealed',
        body: { roll_id: roll.id, total: roll.total, success: roll.success },
        requestKey: null,
      });
    },
  };
}
