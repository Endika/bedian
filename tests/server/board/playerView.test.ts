import { describe, expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import { emptyFog } from '../../../src/domain/board/fog/FogMemory';
import type { Edge, GridMap, Light } from '../../../src/domain/board/GridMap';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import {
  lightsOfExplored,
  projectMapForPlayers,
  tokensFor,
  viewersOf,
} from '../../../src/server/board/playerView';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { boardToken } from './boardFixtures';

const A = { x: 1, y: 1 };
const B = { x: 2, y: 1 };

const LIGHT = {
  id: 'l',
  x: 1,
  y: 1,
  brightFeet: 10,
  dimFeet: 0,
  color: '#ffcc66',
  flicker: 'none' as const,
  tokenId: null,
};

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

  test('whether the grid is shown is as the map has it', () => {
    expect(projectMapForPlayers({ ...openMap(5, 5), gridShown: false }).gridShown).toBe(false);
    expect(projectMapForPlayers(openMap(5, 5)).gridShown).toBe(true);
  });

  test('whether the walls are shown is as the map has it', () => {
    expect(projectMapForPlayers({ ...openMap(5, 5), wallsShown: false }).wallsShown).toBe(false);
    expect(projectMapForPlayers(openMap(5, 5)).wallsShown).toBe(true);
  });

  test('the diagonal walls are as the map has them', () => {
    const map = openMap(5, 5);
    const diagonals = map.diagonals.map((_, index) => (index === 6 ? 'backslash' : 'none'));
    expect(projectMapForPlayers({ ...map, diagonals }).diagonals).toStrictEqual(diagonals);
  });

  test('the props are as the map has them, and a map without props has no key', () => {
    const map = openMap(5, 5);
    const props = [{ id: 'p1', propId: 'column', x: 2, y: 2, rotation: 0 as const }];
    expect(projectMapForPlayers({ ...map, props }).props).toStrictEqual(props);
    expect(projectMapForPlayers(map)).not.toHaveProperty('props');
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

  test('a clue goes with its zone, so it never reaches the map of a player', () => {
    const clue = { text: 'Un siseo tras el muro', sense: 'sound' as const, feet: 15 };
    const zone = { id: 'z', name: 'Z', dc: 12, skillId: null, cells: [1], clue };
    const map = {
      ...openMap(5, 5),
      zones: [
        { ...zone, kind: 'trap' as const },
        { ...zone, id: 'y', kind: 'secret' as const },
      ],
    };
    const text = JSON.stringify(projectMapForPlayers(map));
    expect(text).not.toContain('siseo');
    expect(text).not.toContain('clue');
  });

  test('no light goes, fixed or carried: they are served by what the party has explored', () => {
    const map = { ...openMap(5, 5), lights: [LIGHT, { ...LIGHT, id: 'm', tokenId: 'orc' }] };
    expect(projectMapForPlayers(map).lights).toEqual([]);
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
    const all = tokensFor('gm', tokens, null);
    expect(all).toEqual(tokens);
    expect(all).not.toBe(tokens);
  });

  test('a player gets the ones that are shown to players, in order', () => {
    expect(tokensFor('player', tokens, null).map((token) => token.id)).toEqual(['party', 'seen']);
  });

  test('a player gets the townsfolk in sight and the scenery, and not the townsfolk out of sight or hidden', () => {
    const folk = (id: string, patch: Partial<BoardToken>) =>
      boardToken({ id, side: 'ambient', ambientScript: 'guard', ...patch });
    const ambient = [
      folk('near', { visibleToParty: true }),
      folk('far', { visibleToParty: false }),
      folk('hidden', { visibleToParty: true, hidden: true }),
      folk('urn', { ambientScript: null }),
    ];
    expect(tokensFor('player', ambient, null).map((token) => token.id)).toEqual(['near', 'urn']);
    expect(tokensFor('gm', ambient, null)).toHaveLength(4);
  });

  test('a player is not told which token is a copy, and the game master is', () => {
    const copy = boardToken({ id: 'copy', side: 'foe', visibleToParty: true, copyOf: 'seen' });
    const shown = tokensFor('player', [...tokens, copy], null);
    expect(shown.map((token) => token.copyOf)).toEqual([null, null, null]);
    expect(shown.find((token) => token.id === 'copy')).toEqual({ ...copy, copyOf: null });
    expect(tokensFor('gm', [copy], null)[0]?.copyOf).toBe('seen');
  });

  test('a player gets the numbers of the party and only the state of a foe, and the game master gets the numbers of all', () => {
    const mixed = [
      boardToken({ id: 'ally', side: 'party', hpCurrent: 4, hpMax: 9 }),
      boardToken({ id: 'orc', side: 'foe', visibleToParty: true, hpCurrent: 4, hpMax: 9 }),
    ];
    expect(tokensFor('player', mixed, null)).toMatchObject([
      { id: 'ally', hpCurrent: 4, hpMax: 9, hpState: null },
      { id: 'orc', hpCurrent: null, hpMax: null, hpState: 'bloodied' },
    ]);
    expect(tokensFor('gm', mixed, null)).toMatchObject([
      { id: 'ally', hpCurrent: 4, hpMax: 9, hpState: null },
      { id: 'orc', hpCurrent: 4, hpMax: 9, hpState: null },
    ]);
  });

  test('a player gets all the bars of the token they carry and only the shown bars of the others', () => {
    const own = { name: 'Fuerza', current: 4, max: 10, extra: 0, shown: false };
    const shown = { name: 'Magia', current: 1, max: 3, extra: 0, shown: true };
    const hidden = { name: 'Furia', current: 2, max: 3, extra: 0, shown: false };
    const party = [
      boardToken({ id: 'a', ownerId: 'ana', bars: [own, shown, null] }),
      boardToken({ id: 'b', ownerId: 'ben', bars: [hidden, shown, null] }),
    ];
    expect(tokensFor('player', party, 'ana').map((token) => token.bars)).toEqual([
      [own, shown, null],
      [null, shown, null],
    ]);
    expect(tokensFor('player', party, null).map((token) => token.bars)).toEqual([
      [null, shown, null],
      [null, shown, null],
    ]);
    expect(tokensFor('gm', party, null).map((token) => token.bars)).toEqual([
      [own, shown, null],
      [hidden, shown, null],
    ]);
  });

  test('a player gets them in order of id, whatever order they were placed in', () => {
    const placed = ['c', 'a', 'b'].map((id) => boardToken({ id, side: 'party' }));
    expect(tokensFor('player', placed, null).map((token) => token.id)).toEqual(['a', 'b', 'c']);
    expect(placed.map((token) => token.id)).toEqual(['c', 'a', 'b']);
    expect(tokensFor('gm', placed, null).map((token) => token.id)).toEqual(['c', 'a', 'b']);
  });

  test('tokens with the same id keep the order they came in', () => {
    const twins = [
      boardToken({ id: 'a', label: 'first', side: 'party' }),
      boardToken({ id: 'a', label: 'second', side: 'party' }),
    ];
    expect(tokensFor('player', twins, null).map((token) => token.label)).toEqual([
      'first',
      'second',
    ]);
  });

  test('a player gets none when none is shown', () => {
    expect(tokensFor('player', [boardToken({ side: 'foe' })], null)).toEqual([]);
  });
});

describe('viewersOf', () => {
  test('are the tokens of the party that are no copy, in order of id', () => {
    const tokens = [
      boardToken({ id: 'c', side: 'party' }),
      boardToken({ id: 'twin', side: 'party', copyOf: 'a' }),
      boardToken({ id: 'foe', side: 'foe', visibleToParty: true }),
      boardToken({ id: 'a', side: 'party' }),
      boardToken({ id: 'b', side: 'party', ownerId: null }),
    ];
    expect(viewersOf(tokens)).toEqual(['a', 'b', 'c']);
  });

  test('are none when nobody of the party looks', () => {
    expect(viewersOf([boardToken({ id: 'twin', side: 'party', copyOf: 'a' })])).toEqual([]);
  });
});

describe('lightsOfExplored', () => {
  const exploring = (...cells: number[]) => {
    const fog = emptyFog(5, 1);
    const bits = Uint8Array.from(fog.bits);
    for (const cell of cells) bits[0] = (bits[0] as number) | (1 << cell);
    return { ...fog, bits };
  };
  const strip = (lights: Light[]): GridMap => ({ ...openMap(5, 1), lights });
  const idsOf = (map: GridMap, ...cells: number[]) =>
    lightsOfExplored(map, exploring(...cells), srdVision).map((light) => light.id);

  test('keeps a light that shines on an explored cell, wherever it stands', () => {
    const map = strip([{ ...LIGHT, x: 0, y: 0, brightFeet: 10 }]);
    expect(idsOf(map, 2)).toEqual(['l']);
    expect(idsOf(map, 3)).toEqual([]);
  });

  test('drops a light that a token carries, though it shines on an explored cell', () => {
    const carrier = {
      id: 'carrier',
      x: 0,
      y: 0,
      size: 1,
      category: 'medium' as const,
      label: 'C',
      kind: 'monster' as const,
      side: 'foe' as const,
      hidden: false,
      monsterId: null,
      ownerId: null,
    };
    const map = { ...strip([{ ...LIGHT, x: 0, y: 0, tokenId: 'carrier' }]), tokens: [carrier] };
    expect(idsOf(map, 0, 1)).toEqual([]);
    expect(
      idsOf({ ...map, lights: [{ ...(map.lights[0] as Light), tokenId: null }] }, 0, 1),
    ).toEqual(['l']);
  });

  test('drops a light that shines only on cells never explored', () => {
    expect(idsOf(strip([{ ...LIGHT, x: 4, y: 0 }]), 0)).toEqual([]);
    expect(idsOf(strip([{ ...LIGHT, x: 4, y: 0 }]))).toEqual([]);
  });

  test('judges each light on its own', () => {
    const near = { ...LIGHT, id: 'near', x: 0, y: 0, brightFeet: 5 };
    const far = { ...LIGHT, id: 'far', x: 4, y: 0, brightFeet: 5 };
    expect(idsOf(strip([near, far]), 4)).toEqual(['far']);
    expect(idsOf(strip([near, far]), 0, 4)).toEqual(['near', 'far']);
  });

  test('does not let a wall pass the light to a cell beyond it', () => {
    const walled = withEdge(
      strip([{ ...LIGHT, x: 0, y: 0, brightFeet: 20 }]),
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { kind: 'wall' },
    );
    expect(idsOf(walled, 3)).toEqual([]);
    expect(idsOf(walled, 1)).toEqual(['l']);
  });

  test('leaves out a light a token carries', () => {
    expect(idsOf(strip([{ ...LIGHT, tokenId: 'orc' }]), 1)).toEqual([]);
  });

  test('does not take the ambient light for the light of the lamp', () => {
    const map = {
      ...strip([{ ...LIGHT, x: 0, y: 0, brightFeet: 5 }]),
      ambientLight: 'bright' as const,
    };
    expect(idsOf(map, 3)).toEqual([]);
    expect(idsOf(map, 1)).toEqual(['l']);
  });
});
