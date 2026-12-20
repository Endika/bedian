import { describe, expect, test } from 'vitest';
import { buildMapFromPlan } from '../../../../src/application/board/generated/buildMap';
import { CLUE_ZONE_KINDS, type Edge } from '../../../../src/domain/board/GridMap';
import type { RoomPlan } from '../../../../src/domain/board/plan/RoomPlan';
import { projectMapForPlayers } from '../../../../src/server/board/playerView';
import { PLAN } from '../../../domain/board/plan/planFixtures';

describe('a map with traps and secrets', () => {
  const plan: RoomPlan = {
    ...PLAN,
    doors: [
      { from: 'r1', to: 'r2', state: 'open' },
      { from: 'r2', to: 'r3', state: 'locked', secret: true },
    ],
    secrets: [
      { room: 'r3', kind: 'trap', trap: 'falling-net', text: 'Un hilo', dc: 12 },
      { room: 'r1', kind: 'secret', text: 'Una palanca', dc: 15 },
    ],
  };
  let next = 0;
  const map = buildMapFromPlan(plan, () => `id-${++next}`);

  test('has them, so that the projection below has something to hide', () => {
    expect(map.zones.filter((zone) => CLUE_ZONE_KINDS.includes(zone.kind))).toHaveLength(3);
    const edges: Edge[] = [...map.edges.horizontal, ...map.edges.vertical];
    expect(edges.filter((edge) => edge.kind === 'secretDoor')).toHaveLength(1);
  });

  test('shows the players no zone and no secret door', () => {
    const shown = projectMapForPlayers(map);
    expect(shown.zones).toStrictEqual([]);
    const edges: Edge[] = [...shown.edges.horizontal, ...shown.edges.vertical];
    expect(edges.some((edge) => edge.kind === 'secretDoor')).toBe(false);
    const text = JSON.stringify(shown);
    for (const word of ['Un hilo', 'Una palanca', 'falling', 'Secreto', 'Puerta secreta']) {
      expect(text).not.toContain(word);
    }
  });
});
