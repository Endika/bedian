// Generated from src/infrastructure/supabase/trapRows.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SpringTrap } from '../../server/board/ports.ts';

/** A trap that goes off, as the database function that writes it with the move reads it. */
export const toTrapJson = ({ zoneId, count, rearms, effectKey, lineKey, lines }: SpringTrap) => ({
  zone_id: zoneId,
  count,
  rearms,
  effect_key: effectKey,
  line_key: lineKey,
  events: lines.map(({ actor, text }) => ({
    actor_kind: actor.kind,
    actor_user_id: actor.kind === 'person' ? actor.userId : null,
    actor_seat_id: actor.kind === 'companion' ? actor.seatId : null,
    kind: 'narration',
    visibility: 'all',
    body: { text },
  })),
});
