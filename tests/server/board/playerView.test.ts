import { describe, expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import type { Edge } from '../../../src/domain/board/GridMap';
import { projectMapForPlayers, tokensFor } from '../../../src/server/board/playerView';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { boardToken } from './boardFixtures';

const A = { x: 1, y: 1 };
const B = { x: 2, y: 1 };

describe('projectMapForPlayers', () => {
  test('an undiscovered secret door is a wall, whatever its state', () => {
    for (const state of ['closed', 'open', 'locked'] as const) {
      const map = withEdge(openMap(5, 5), A, B, { kind: 'secretDoor', state });
      const seen = projectMapForPlayers(map);
      expect(seen.edges.vertical.filter((edge) => edge.kind !== 'none')).toEqual([
        { kind: 'wall' },
      ]);
    }
  });

  test('a secret door on a horizontal edge is a wall too', () => {
    const map = withEdge(openMap(5, 5), A, { x: 1, y: 2 }, { kind: 'secretDoor', state: 'open' });
    expect(
      projectMapForPlayers(map).edges.horizontal.filter((edge) => edge.kind !== 'none'),
    ).toEqual([{ kind: 'wall' }]);
  });

  test('every other edge is as it was', () => {
    const edges: Edge[] = [
      { kind: 'none' },
      { kind: 'wall' },
      { kind: 'window' },
      { kind: 'door', state: 'closed' },
      { kind: 'door', state: 'open' },
      { kind: 'door', state: 'locked' },
    ];
    const base = openMap(5, 5);
    const map = {
      ...base,
      edges: { horizontal: edges, vertical: [...edges].reverse() },
    };
    const seen = projectMapForPlayers(map);
    expect(seen.edges.horizontal).toEqual(edges);
    expect(seen.edges.vertical).toEqual([...edges].reverse());
  });

  test('the zones of every kind are left out', () => {
    const zone = { id: 'z', name: 'Z', dc: null, skillId: null, cells: [1] };
    const map = {
      ...openMap(5, 5),
      zones: [
        { ...zone, kind: 'trap' as const },
        { ...zone, kind: 'secret' as const },
        { ...zone, kind: 'trigger' as const },
        { ...zone, kind: 'area' as const },
      ],
    };
    expect(projectMapForPlayers(map).zones).toEqual([]);
  });

  test('a fixed light stays and a light carried by a token goes', () => {
    const light = {
      id: 'l',
      x: 1,
      y: 1,
      brightFeet: 20,
      dimFeet: 20,
      color: '#ffcc66',
      flicker: 'none' as const,
      tokenId: null,
    };
    const map = { ...openMap(5, 5), lights: [light, { ...light, id: 'm', tokenId: 'orc' }] };
    expect(projectMapForPlayers(map).lights).toEqual([light]);
  });

  test('the tokens of the map are left out', () => {
    const map = openMap(5, 5, [
      {
        id: 'a',
        x: 0,
        y: 0,
        size: 1,
        category: 'medium',
        label: 'A',
        kind: 'monster',
        side: 'foe',
        hidden: true,
        monsterId: null,
        ownerId: null,
      },
    ]);
    expect(projectMapForPlayers(map).tokens).toEqual([]);
  });

  test('size, grid, terrain and fog are kept, and the original is not touched', () => {
    const map = withEdge(openMap(5, 4), A, B, { kind: 'secretDoor', state: 'closed' });
    const before = structuredClone(map);
    const seen = projectMapForPlayers(map);
    expect([seen.width, seen.height, seen.cellFeet, seen.fog]).toEqual([5, 4, 5, true]);
    expect(seen.grid).toEqual(map.grid);
    expect(seen.terrain).toEqual(map.terrain);
    expect(map).toEqual(before);
  });
});

describe('tokensFor', () => {
  const tokens: BoardToken[] = [
    boardToken({ id: 'party', side: 'party' }),
    boardToken({ id: 'foe', side: 'foe' }),
    boardToken({ id: 'seen', side: 'foe', visibleToParty: true }),
  ];

  test('the game master gets every token, in a copy', () => {
    const all = tokensFor('gm', tokens);
    expect(all).toEqual(tokens);
    expect(all).not.toBe(tokens);
  });

  test('a player gets the ones that are shown to players, in order', () => {
    expect(tokensFor('player', tokens).map((token) => token.id)).toEqual(['party', 'seen']);
  });

  test('a player gets none when none is shown', () => {
    expect(tokensFor('player', [boardToken({ side: 'foe' })])).toEqual([]);
  });
});
