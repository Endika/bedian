import { describe, expect, test } from 'vitest';
import { MAX_ROUTE_POINTS } from '../../../src/domain/ambient/patrolRoute';
import { MAX_COPIES, MAX_PASTED_TOKENS } from '../../../src/domain/board/BoardToken';
import { MAX_FOG_CELLS } from '../../../src/domain/board/fog/brush';
import { MAX_ID_LENGTH } from '../../../src/domain/board/GridMap';
import {
  isCastToken,
  MAX_EDGE_CHANGES,
  MAX_PATH_STEPS,
  parseActivateBody,
  parseAmbientBody,
  parseBarsBody,
  parseBorderBody,
  parseCopyBody,
  parseCreateBody,
  parseDisguiseBody,
  parseDoorBody,
  parseEdgesBody,
  parseFogBody,
  parseGatherBody,
  parseGoToMapBody,
  parseMoveBody,
  parseNoticeDcBody,
  parsePatchBody,
  parsePlaceBody,
  parsePlaceManyBody,
  parseRemoveBody,
  parseRemoveCopiesBody,
  parseRouteBody,
  parseSearchBody,
  parseSecretActBody,
  parseSecretsBody,
  parseTransferBody,
  parseViewBody,
} from '../../../src/server/board/boardBody';
import { slipsThrough } from '../slipsThrough';

const sent = (n: number) => `A0000000-0000-4000-8000-00000000000${n}`;
const id = (n: number) => sent(n).toLowerCase();
const onBoard = { boardId: sent(1), version: 3 };
const board = { boardId: id(1), version: 3 };
const onToken = { ...onBoard, tokenId: sent(2) };
const token = { ...board, tokenId: id(2) };
const step = { x: 1, y: -2 };
const times = <T>(count: number, item: T): T[] => Array.from({ length: count }, () => item);

describe('the bodies that name a board, a token or a map', () => {
  test('are read with the ids in lower case and without what they do not know', () => {
    const extra = { ownerId: 'x' };
    expect(parseActivateBody({ boardId: sent(1), ...extra })).toStrictEqual({ boardId: id(1) });
    expect(parseGatherBody({ ...onBoard, ...extra })).toStrictEqual(board);
    expect(parseAmbientBody({ ...onBoard, ...extra })).toStrictEqual(board);
    expect(parseRemoveBody({ ...onToken, ...extra })).toStrictEqual(token);
    const map = { campaignId: sent(3), mapId: sent(4) };
    expect(parseGoToMapBody({ ...map, ...extra })).toStrictEqual({
      campaignId: id(3),
      mapId: id(4),
    });
    const search = { boardId: sent(1), tokenId: sent(2), requestKey: sent(5) };
    expect(parseSearchBody({ ...search, ...extra })).toStrictEqual({
      boardId: id(1),
      tokenId: id(2),
      requestKey: id(5),
    });
  });

  test('take a version from 1 to what the database holds', () => {
    const last = 2 ** 31 - 1;
    expect(parseGatherBody({ ...onBoard, version: last })?.version).toBe(last);
    expect(
      slipsThrough(parseGatherBody, onBoard, { version: [0, last + 1, '3', undefined] }),
    ).toStrictEqual([]);
  });

  test('name a board, a token or a map that may be none', () => {
    for (const none of [{}, { fromBoardId: null }]) {
      expect(parseTransferBody({ ...onBoard, ...none })).toStrictEqual({
        ...board,
        fromBoardId: null,
      });
    }
    expect(parseTransferBody({ ...onBoard, fromBoardId: sent(6) })?.fromBoardId).toBe(id(6));
    expect(parseRemoveCopiesBody(onBoard)).toStrictEqual({ ...board, tokenId: null });
    expect(parseRemoveCopiesBody(onToken)).toStrictEqual(token);
  });

  test('of a new board has a clean name', () => {
    const body = { campaignId: sent(3), mapId: sent(4), name: '  La cripta ' };
    expect(parseCreateBody(body)).toStrictEqual({
      campaignId: id(3),
      mapId: id(4),
      name: 'La cripta',
    });
    expect(slipsThrough(parseCreateBody, body, { name: [' ', 5, undefined] })).toStrictEqual([]);
  });
});

describe('the body of a move', () => {
  const move = { ...onToken, path: [step] };

  test('is a path within what a board may be, free only when it is said as true', () => {
    expect(parseMoveBody(move)).toStrictEqual({ ...token, path: [step], free: false });
    expect(parseMoveBody({ ...move, free: true })?.free).toBe(true);
    expect(parseMoveBody({ ...move, free: 'true' })?.free).toBe(false);
    const far = { x: 10_000, y: -10_000 };
    expect(parseMoveBody({ ...move, path: times(MAX_PATH_STEPS, far) })).not.toBeNull();
    expect(
      slipsThrough(parseMoveBody, move, {
        path: [
          [],
          times(MAX_PATH_STEPS + 1, step),
          [{ x: 10_001, y: 0 }],
          [{ x: 0, y: -10_001 }],
          [{ x: 1 }],
          [{ y: 1 }],
        ],
      }),
    ).toStrictEqual([]);
  });

  test('of a patrol asks for its route, sets it or takes it away', () => {
    const ids = { boardId: sent(1), tokenId: sent(2) };
    const read = { boardId: id(1), tokenId: id(2) };
    expect(parseRouteBody(ids)).toStrictEqual({ ...read, route: undefined });
    expect(parseRouteBody({ ...ids, route: null })).toStrictEqual({ ...read, route: null });
    expect(parseRouteBody({ ...ids, route: [] })?.route).toStrictEqual([]);
    const route = times(MAX_ROUTE_POINTS, step);
    expect(parseRouteBody({ ...ids, route })).toStrictEqual({ ...read, route });
    expect(slipsThrough(parseRouteBody, ids, { route: [[...route, step], 'x'] })).toStrictEqual([]);
  });
});

describe('who a board is looked at as', () => {
  test('is the group, the game master or a member, under the name each request gives it', () => {
    for (const [said, viewer] of [
      ['party', 'party'],
      ['gm', 'gm'],
      [sent(7), id(7)],
    ]) {
      const read = { boardId: id(1), viewer };
      expect(parseViewBody({ boardId: sent(1), as: said })).toStrictEqual(read);
      expect(parseSecretsBody({ boardId: sent(1), viewer: said })).toStrictEqual(read);
    }
    expect(parseViewBody({ boardId: sent(1), as: 'everyone' })).toBeNull();
    expect(parseSecretsBody({ boardId: sent(1), viewer: undefined })).toBeNull();
  });
});

describe('the edges, the doors and the secrets', () => {
  const edge = { axis: 'horizontal', index: 4 };

  test('a door is told what to do', () => {
    const door = { boardId: sent(1), edge, action: 'open' };
    expect(parseDoorBody(door)).toStrictEqual({ boardId: id(1), edge, action: 'open' });
    for (const action of ['close', 'reveal', 'reveal_open']) {
      expect(parseDoorBody({ ...door, action })?.action).toBe(action);
    }
    expect(
      slipsThrough(parseDoorBody, door, {
        action: ['break'],
        edge: [{ axis: 'diagonal', index: 1 }, { axis: 'vertical', index: 1.5 }, null],
      }),
    ).toStrictEqual([]);
  });

  test('an edge becomes a wall, a window, a door in a state or nothing, each edge once', () => {
    const edges = [
      { edge, kind: 'none' },
      { edge: { ...edge, axis: 'vertical' }, kind: 'wall' },
      { edge: { ...edge, index: 5 }, kind: 'window' },
      { edge: { ...edge, index: 6 }, kind: 'door', state: 'closed' },
      { edge: { ...edge, index: 7 }, kind: 'secretDoor', state: 'locked' },
      { edge: { ...edge, index: 8 }, kind: 'door', state: 'open' },
    ];
    expect(parseEdgesBody({ ...onBoard, edges })).toStrictEqual({
      ...board,
      changes: edges.map(({ edge: address, ...to }) => ({ edge: address, to })),
    });
    expect(parseEdgesBody({ ...onBoard, edges: edges.slice(0, 1) })).not.toBeNull();
    const many = Array.from({ length: MAX_EDGE_CHANGES + 1 }, (_, index) => ({
      edge: { ...edge, index },
      kind: 'wall',
    }));
    expect(parseEdgesBody({ ...onBoard, edges: many.slice(1) })).not.toBeNull();
    expect(
      slipsThrough(
        parseEdgesBody,
        { ...onBoard, edges },
        {
          edges: [
            [],
            many,
            [edges[0], edges[0]],
            [{ edge, kind: 'wall', state: 'open' }],
            [{ edge, kind: 'door' }],
            [{ edge, kind: 'moat' }],
          ],
        },
      ),
    ).toStrictEqual([]);
  });

  test('the fog is covered or revealed on cells sent as pairs', () => {
    const fog = { ...onBoard, cells: [[1, -2]], mode: 'cover' };
    expect(parseFogBody(fog)).toStrictEqual({ ...board, cells: [step], mode: 'cover' });
    expect(parseFogBody({ ...fog, mode: 'reveal' })?.mode).toBe('reveal');
    expect(parseFogBody({ ...fog, cells: times(MAX_FOG_CELLS, [1, 1]) })).not.toBeNull();
    expect(
      slipsThrough(parseFogBody, fog, {
        mode: ['hide'],
        cells: [[], times(MAX_FOG_CELLS + 1, [1, 1]), [[1]], [[1, 2, 3]], [step]],
      }),
    ).toStrictEqual([]);
  });

  test('a zone that hides something is acted on by its id', () => {
    const act = { boardId: sent(1), zoneId: 'z'.repeat(MAX_ID_LENGTH), action: 'rearm' };
    expect(parseSecretActBody(act)).toStrictEqual({ ...act, boardId: id(1) });
    expect(parseSecretActBody({ ...act, zoneId: 'z' })?.zoneId).toBe('z');
    for (const action of ['disarm', 'found', 'finish']) {
      expect(parseSecretActBody({ ...act, action })?.action).toBe(action);
    }
    expect(
      slipsThrough(parseSecretActBody, act, {
        zoneId: ['', `${act.zoneId}z`, 5],
        action: ['open'],
      }),
    ).toStrictEqual([]);
  });
});

describe('a token to place', () => {
  const scripts = new Set(['guardia-de-ronda']);
  const parse = (body: unknown) => parsePlaceBody(body, scripts);
  const orc = {
    label: ' Orco ',
    side: 'foe',
    category: 'medium',
    x: 1,
    y: -2,
    speedFeet: 30,
    hidden: true,
  };
  const place = (over: object = {}) => parse({ ...onBoard, token: { ...orc, ...over } });
  const read = {
    ...orc,
    label: 'Orco',
    ambientScript: null,
    monsterId: null,
    noticeDc: null,
    ownerId: null,
    hpCurrent: null,
    hpMax: null,
  };

  test('is read with none of what it does not say', () => {
    expect(place({ size: 2, id: 'x' })).toStrictEqual({ ...board, token: read });
    const nothing = { ambientScript: null, monsterId: null, noticeDc: null, ownerId: null };
    expect(place({ ...nothing, hp: null })).toStrictEqual({ ...board, token: read });
  });

  test('is read with what it says, each thing for the sides that may have it', () => {
    expect(
      place({ monsterId: 'orc', noticeDc: 12, hp: { current: 3, max: 15 } })?.token,
    ).toStrictEqual({ ...read, monsterId: 'orc', noticeDc: 12, hpCurrent: 3, hpMax: 15 });
    const hero = { side: 'party', hidden: false };
    expect(place({ ...hero, ownerId: sent(8) })?.token).toMatchObject({ ownerId: id(8) });
    const guard = { side: 'ambient', ambientScript: 'guardia-de-ronda' };
    expect(place(guard)?.token).toMatchObject(guard);
    const allowed = [{ ...hero, hidden: true }, { ...hero, noticeDc: 12 }, { ownerId: sent(8) }];
    const scripted = [
      { ...guard, side: 'foe' },
      { ...guard, ambientScript: 'nadie' },
    ];
    expect([...allowed, ...scripted].filter((over) => place(over) !== null)).toStrictEqual([]);
  });

  test('has fields within their limits', () => {
    expect(place({ speedFeet: 0 })).not.toBeNull();
    expect(place({ speedFeet: 1000 })).not.toBeNull();
    expect(
      slipsThrough((token) => parse({ ...onBoard, token }), orc, {
        label: [' ', 5],
        side: ['enemy'],
        category: ['colossal'],
        x: [10_001, undefined],
        y: [-10_001, undefined],
        speedFeet: [-1, 1001],
        hidden: ['true', undefined],
        monsterId: ['Giant Spider'],
        noticeDc: [0],
        hp: [5, { current: 6, max: 5 }, { max: 5 }],
      }),
    ).toStrictEqual([]);
    expect(parse(onBoard)).toBeNull();
  });

  test('may be made from a character, of which only the cell is read', () => {
    const cast = { characterId: sent(9), x: 1, y: -2 };
    const placed = parse({ ...onBoard, token: { ...cast, label: 'x' } });
    expect(placed?.token).toStrictEqual({ ...cast, characterId: id(9) });
    expect(placed && isCastToken(placed.token)).toBe(true);
    expect(isCastToken(read as never)).toBe(false);
    expect(
      slipsThrough((token) => parse({ ...onBoard, token }), cast, {
        characterId: ['x', null],
        x: [1.5],
        y: [undefined],
      }),
    ).toStrictEqual([]);
  });

  test('may be one of several, placed all or none', () => {
    const many = (over: object) =>
      parsePlaceManyBody({ ...onBoard, tokens: [orc], ...over }, scripts);
    expect(many({})).toStrictEqual({ ...board, tokens: [read], ignoring: [] });
    expect(many({ ignoring: [] })?.ignoring).toStrictEqual([]);
    expect(many({ ignoring: [sent(2)] })?.ignoring).toStrictEqual([id(2)]);
    const most = {
      tokens: times(MAX_PASTED_TOKENS, orc),
      ignoring: times(MAX_PASTED_TOKENS, sent(2)),
    };
    expect(many(most)).not.toBeNull();
    for (const over of [
      { tokens: [] },
      { tokens: [...most.tokens, orc] },
      { tokens: [orc, { ...orc, x: 'a' }] },
      { ignoring: [...most.ignoring, sent(2)] },
      { ignoring: ['x'] },
    ]) {
      expect(many(over)).toBeNull();
    }
  });
});

describe('a change to a token', () => {
  const changes = {
    hidden: false,
    side: 'neutral',
    label: 'Orco',
    ownerId: id(8),
    hp: { hpCurrent: 3, hpMax: 15 },
    conditions: ['prone', 'poisoned'],
    exhaustion: 2,
  };
  const untouched = Object.fromEntries(Object.keys(changes).map((field) => [field, undefined]));

  test('is read whole or one thing at a time, and changes something', () => {
    const body = {
      ...onToken,
      ...changes,
      label: ' Orco ',
      ownerId: sent(8),
      hp: { current: 3, max: 15 },
      x: 4,
    };
    expect(parsePatchBody(body)).toStrictEqual({ ...token, ...changes });
    for (const field of Object.keys(changes) as (keyof typeof changes)[]) {
      expect(parsePatchBody({ ...onToken, [field]: body[field] })).toStrictEqual({
        ...token,
        ...untouched,
        [field]: changes[field],
      });
    }
    expect(parsePatchBody({ ...onToken, x: 4 })).toBeNull();
  });

  test('may take away the owner and the hit points', () => {
    expect(parsePatchBody({ ...onToken, ownerId: null, hp: null })).toStrictEqual({
      ...token,
      ...untouched,
      ownerId: null,
      hp: { hpCurrent: null, hpMax: null },
    });
  });

  test('is refused for one thing that is wrong', () => {
    expect(
      slipsThrough(
        parsePatchBody,
        { ...onToken, exhaustion: 1 },
        {
          hidden: ['true', null],
          side: ['enemy', null],
          label: [' ', null],
          ownerId: ['x'],
          hp: [5, { current: 6, max: 5 }],
          conditions: [['prone', 'prone'], ['Prone'], 'prone', null],
          exhaustion: [-1, 7, null],
        },
      ),
    ).toStrictEqual([]);
  });

  test('may be a cover, its bars, its border, how hard it is to notice or its copies', () => {
    const portrait = 'gente-tabernera';
    const disguise = (body: unknown) => parseDisguiseBody(body, new Set([portrait]));
    expect(disguise({ ...onToken, label: ' Mendigo ', side: 'neutral' })).toStrictEqual({
      ...token,
      cover: { label: 'Mendigo', side: 'neutral', portrait: null },
    });
    const cover = { ...onToken, label: 'Ana', side: 'foe', portrait };
    expect(disguise(cover)?.cover).toStrictEqual({ label: 'Ana', side: 'foe', portrait });
    const bars = [{ name: 'Magia', current: 1, max: 2, extra: 0, shown: true }, null, null];
    expect(parseBarsBody({ ...onToken, bars })).toStrictEqual({ ...token, bars });
    for (const color of ['#aabbcc', null]) {
      expect(parseBorderBody({ ...onToken, color })).toStrictEqual({ ...token, color });
    }
    for (const dc of [12, 'stealth', null]) {
      expect(parseNoticeDcBody({ ...onToken, dc })).toStrictEqual({ ...token, dc });
    }
    for (const count of [1, MAX_COPIES]) {
      expect(parseCopyBody({ ...onToken, count })).toStrictEqual({ ...token, count });
    }
    expect([
      slipsThrough(disguise, cover, {
        label: [' '],
        side: ['party', 'ambient'],
        portrait: ['nadie', 5],
      }),
      slipsThrough(parseBarsBody, { ...onToken, bars }, { bars: [[null], null, undefined] }),
      slipsThrough(parseBorderBody, { ...onToken, color: null }, { color: ['red', undefined] }),
      slipsThrough(parseNoticeDcBody, { ...onToken, dc: null }, { dc: [0, 'luck', undefined] }),
      slipsThrough(parseCopyBody, { ...onToken, count: 1 }, { count: [0, MAX_COPIES + 1] }),
    ]).toStrictEqual([[], [], [], [], []]);
  });
});
