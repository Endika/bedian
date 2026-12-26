import type { SpringTrap } from '../../server/board/ports';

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
