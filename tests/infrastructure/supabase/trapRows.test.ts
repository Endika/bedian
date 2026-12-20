import { describe, expect, test } from 'vitest';
import { toTrapJson } from '../../../src/infrastructure/supabase/trapRows';

describe('a trap that goes off, for the database', () => {
  test('carries the zone, how often, the keys and its lines as events of everybody', () => {
    expect(
      toTrapJson({
        zoneId: 'losa',
        count: 2,
        rearms: true,
        effectKey: 'e',
        lineKey: 'l',
        lines: [
          { actor: { kind: 'ai_gm' }, text: 'Uno' },
          { actor: { kind: 'person', userId: 'u1' }, text: 'Dos' },
          { actor: { kind: 'companion', seatId: 's1' }, text: 'Tres' },
        ],
      }),
    ).toStrictEqual({
      zone_id: 'losa',
      count: 2,
      rearms: true,
      effect_key: 'e',
      line_key: 'l',
      events: [
        {
          actor_kind: 'ai_gm',
          actor_user_id: null,
          actor_seat_id: null,
          kind: 'narration',
          visibility: 'all',
          body: { text: 'Uno' },
        },
        {
          actor_kind: 'person',
          actor_user_id: 'u1',
          actor_seat_id: null,
          kind: 'narration',
          visibility: 'all',
          body: { text: 'Dos' },
        },
        {
          actor_kind: 'companion',
          actor_user_id: null,
          actor_seat_id: 's1',
          kind: 'narration',
          visibility: 'all',
          body: { text: 'Tres' },
        },
      ],
    });
  });
});
