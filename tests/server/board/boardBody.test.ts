import { describe, expect, test } from 'vitest';
import { MAX_COPIES, MAX_PASTED_TOKENS } from '../../../src/domain/board/BoardToken';
import { MAX_FOG_CELLS } from '../../../src/domain/board/fog/brush';
import {
  MAX_EDGE_CHANGES,
  MAX_PATH_STEPS,
  type NewToken,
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
  parsePlaceBody as parsePlaceBodyWith,
  parsePlaceManyBody as parsePlaceManyBodyWith,
  parseRemoveBody,
  parseRemoveCopiesBody,
  parseRouteBody,
  parseSearchBody,
  parseSecretActBody,
  parseSecretsBody,
  parseTransferBody,
  parseViewBody,
} from '../../../src/server/board/boardBody';

const SCRIPTS = new Set(['guardia-de-ronda', 'esqueleto-centinela']);
const parsePlaceBody = (body: unknown) => parsePlaceBodyWith(body, SCRIPTS);
const parsePlaceManyBody = (body: unknown) => parsePlaceManyBodyWith(body, SCRIPTS);

const BOARD = 'B0000000-0000-4000-8000-000000000001';
const TOKEN = 'A0000000-0000-4000-8000-000000000002';
const move = (overrides: Record<string, unknown> = {}) => ({
  boardId: BOARD,
  tokenId: TOKEN,
  path: [{ x: 1, y: 2 }],
  version: 3,
  ...overrides,
});

describe('parseMoveBody', () => {
  test('reads the known fields, with the ids in lower case', () => {
    expect(
      parseMoveBody(
        move({
          path: [
            { x: 1, y: 2 },
            { x: -3, y: 4 },
          ],
        }),
      ),
    ).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      tokenId: TOKEN.toLowerCase(),
      path: [
        { x: 1, y: 2 },
        { x: -3, y: 4 },
      ],
      version: 3,
      free: false,
    });
  });

  test('reads a free move only when it is sent as true', () => {
    expect(parseMoveBody(move({ free: true }))).toMatchObject({ free: true });
    expect(parseMoveBody(move({ free: 'true' }))).toMatchObject({ free: false });
    expect(parseMoveBody(move({ free: 1 }))).toMatchObject({ free: false });
  });

  test('drops what it does not know, in the body and in each step', () => {
    expect(
      parseMoveBody(move({ cost: 0, owner: 'x', path: [{ x: 1, y: 2, feet: 0 }] })),
    ).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      tokenId: TOKEN.toLowerCase(),
      path: [{ x: 1, y: 2 }],
      version: 3,
      free: false,
    });
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['text', 'move'],
    ['a board that is no uuid', move({ boardId: 'b1' })],
    ['a token that is no uuid', move({ tokenId: 5 })],
    ['no version', move({ version: undefined })],
    ['a version of 0', move({ version: 0 })],
    ['a version past 32 bits', move({ version: 2 ** 31 })],
    ['a version with decimals', move({ version: 1.5 })],
    ['a version as text', move({ version: '3' })],
    ['no path', move({ path: undefined })],
    ['a path that is no list', move({ path: { x: 1, y: 1 } })],
    ['an empty path', move({ path: [] })],
    [
      'a path past the limit',
      move({ path: Array.from({ length: MAX_PATH_STEPS + 1 }, () => ({ x: 1, y: 1 })) }),
    ],
    ['a step that is no object', move({ path: [1] })],
    ['a step that is null', move({ path: [null] })],
    ['a step that is a list', move({ path: [[1, 2]] })],
    ['a step without y', move({ path: [{ x: 1 }] })],
    ['a step without x', move({ path: [{ y: 1 }] })],
    ['a coordinate with decimals', move({ path: [{ x: 1.5, y: 1 }] })],
    ['a coordinate that is NaN', move({ path: [{ x: 1, y: Number.NaN }] })],
    ['a coordinate as text', move({ path: [{ x: '1', y: 1 }] })],
    ['a coordinate far outside', move({ path: [{ x: 10_001, y: 1 }] })],
    ['a coordinate far outside, below', move({ path: [{ x: 1, y: -10_001 }] })],
    ['one good step and one bad', move({ path: [{ x: 1, y: 1 }, { x: 1 }] })],
  ])('refuses %s', (_, body) => {
    expect(parseMoveBody(body)).toBeNull();
  });

  test('takes the limits themselves', () => {
    expect(parseMoveBody(move({ version: 1 }))?.version).toBe(1);
    expect(parseMoveBody(move({ version: 2 ** 31 - 1 }))?.version).toBe(2 ** 31 - 1);
    expect(parseMoveBody(move({ path: [{ x: 10_000, y: -10_000 }] }))?.path).toStrictEqual([
      { x: 10_000, y: -10_000 },
    ]);
    expect(
      parseMoveBody(move({ path: Array.from({ length: MAX_PATH_STEPS }, () => ({ x: 1, y: 1 })) }))
        ?.path,
    ).toHaveLength(200);
    expect(MAX_PATH_STEPS).toBe(200);
  });
});

describe('parseDoorBody', () => {
  const door = (overrides: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    edge: { axis: 'vertical', index: 12 },
    action: 'open',
    ...overrides,
  });

  test('reads the board, the edge and the action', () => {
    expect(
      parseDoorBody(door({ junk: 1, edge: { axis: 'horizontal', index: 0, junk: 1 } })),
    ).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      edge: { axis: 'horizontal', index: 0 },
      action: 'open',
    });
    expect(parseDoorBody(door({ action: 'close' }))?.action).toBe('close');
    expect(parseDoorBody(door({ action: 'reveal' }))?.action).toBe('reveal');
    expect(parseDoorBody(door({ action: 'reveal_open' }))?.action).toBe('reveal_open');
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['a board that is no uuid', door({ boardId: 'x' })],
    ['an action that is not one', door({ action: 'toggle' })],
    ['no action', door({ action: undefined })],
    ['no edge', door({ edge: undefined })],
    ['an edge that is null', door({ edge: null })],
    ['an edge that is a list', door({ edge: [] })],
    ['an axis that is not one', door({ edge: { axis: 'diagonal', index: 1 } })],
    ['an index with decimals', door({ edge: { axis: 'vertical', index: 1.5 } })],
    ['an index as text', door({ edge: { axis: 'vertical', index: '1' } })],
  ])('refuses %s', (_, body) => {
    expect(parseDoorBody(body)).toBeNull();
  });
});

describe('parseEdgesBody', () => {
  const change = (overrides: Record<string, unknown> = {}) => ({
    edge: { axis: 'vertical', index: 12 },
    kind: 'wall',
    ...overrides,
  });
  const edges = (...changes: unknown[]) => ({ boardId: BOARD, version: 4, edges: changes });

  test('reads the board, the version and each edge with what it becomes, and nothing else', () => {
    expect(
      parseEdgesBody({
        ...edges(
          change({ junk: 1, edge: { axis: 'horizontal', index: 0, junk: 1 }, kind: 'none' }),
          change({ kind: 'window' }),
          change({ edge: { axis: 'vertical', index: 13 }, kind: 'door', state: 'locked' }),
          change({ edge: { axis: 'vertical', index: 14 }, kind: 'secretDoor', state: 'open' }),
        ),
        junk: 1,
      }),
    ).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      version: 4,
      changes: [
        { edge: { axis: 'horizontal', index: 0 }, to: { kind: 'none' } },
        { edge: { axis: 'vertical', index: 12 }, to: { kind: 'window' } },
        { edge: { axis: 'vertical', index: 13 }, to: { kind: 'door', state: 'locked' } },
        { edge: { axis: 'vertical', index: 14 }, to: { kind: 'secretDoor', state: 'open' } },
      ],
    });
  });

  test('takes every door state', () => {
    for (const state of ['closed', 'open', 'locked']) {
      expect(parseEdgesBody(edges(change({ kind: 'door', state })))?.changes[0]?.to).toStrictEqual({
        kind: 'door',
        state,
      });
    }
  });

  test('takes from one change up to the most', () => {
    const many = (count: number) =>
      edges(
        ...Array.from({ length: count }, (_, index) =>
          change({ edge: { axis: 'vertical', index } }),
        ),
      );
    expect(parseEdgesBody(many(1))?.changes).toHaveLength(1);
    expect(parseEdgesBody(many(MAX_EDGE_CHANGES))?.changes).toHaveLength(MAX_EDGE_CHANGES);
    expect(parseEdgesBody(many(MAX_EDGE_CHANGES + 1))).toBeNull();
    expect(parseEdgesBody(many(0))).toBeNull();
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['a board that is no uuid', { ...edges(change()), boardId: 'x' }],
    ['no version', { ...edges(change()), version: undefined }],
    ['a version of zero', { ...edges(change()), version: 0 }],
    ['no edges', { boardId: BOARD, version: 4 }],
    ['edges that are not a list', { boardId: BOARD, version: 4, edges: change() }],
    ['a change that is null', edges(null)],
    ['a change that is a list', edges([])],
    ['no address', edges(change({ edge: undefined }))],
    ['an axis that is not one', edges(change({ edge: { axis: 'diagonal', index: 1 } }))],
    ['an index with decimals', edges(change({ edge: { axis: 'vertical', index: 1.5 } }))],
    ['no kind', edges(change({ kind: undefined }))],
    ['a kind that is not one', edges(change({ kind: 'pit' }))],
    ['a door without a state', edges(change({ kind: 'door' }))],
    ['a secret door without a state', edges(change({ kind: 'secretDoor' }))],
    ['a door with a state that is not one', edges(change({ kind: 'door', state: 'ajar' }))],
    ['a wall with a state', edges(change({ kind: 'wall', state: 'open' }))],
    ['nothing with a state', edges(change({ kind: 'none', state: 'closed' }))],
    ['a window with a state', edges(change({ kind: 'window', state: 'closed' }))],
    ['a good change and a bad one', edges(change(), change({ kind: 'pit' }))],
    ['the same edge twice', edges(change(), change({ kind: 'window' }))],
  ])('refuses %s', (_, body) => {
    expect(parseEdgesBody(body)).toBeNull();
  });

  test('the same index on the other axis is another edge', () => {
    expect(
      parseEdgesBody(edges(change(), change({ edge: { axis: 'horizontal', index: 12 } })))?.changes,
    ).toHaveLength(2);
  });
});

describe('parseFogBody', () => {
  const fog = (overrides: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    version: 4,
    cells: [
      [1, 2],
      [3, 4],
    ],
    mode: 'cover',
    ...overrides,
  });

  test('reads the board, the version, the cells as pairs and the mode, and nothing else', () => {
    expect(parseFogBody(fog({ junk: 1 }))).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      version: 4,
      cells: [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ],
      mode: 'cover',
    });
    expect(parseFogBody(fog({ mode: 'reveal' }))?.mode).toBe('reveal');
  });

  test('takes as many cells as the limit and not one more', () => {
    const cells = (count: number) => Array.from({ length: count }, () => [0, 0]);
    expect(parseFogBody(fog({ cells: cells(1) }))?.cells).toHaveLength(1);
    expect(parseFogBody(fog({ cells: cells(MAX_FOG_CELLS) }))?.cells).toHaveLength(MAX_FOG_CELLS);
    expect(parseFogBody(fog({ cells: cells(MAX_FOG_CELLS + 1) }))).toBeNull();
    expect(MAX_FOG_CELLS).toBe(1800);
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['a board that is no uuid', fog({ boardId: 'x' })],
    ['no version', fog({ version: undefined })],
    ['a version of zero', fog({ version: 0 })],
    ['a mode that is not one', fog({ mode: 'paint' })],
    ['no mode', fog({ mode: undefined })],
    ['no cells', fog({ cells: undefined })],
    ['cells that are not a list', fog({ cells: 'a' })],
    ['an empty list of cells', fog({ cells: [] })],
    ['a cell that is not a pair', fog({ cells: [{ x: 1, y: 2 }] })],
    ['a cell with three numbers', fog({ cells: [[1, 2, 3]] })],
    ['a cell with one number', fog({ cells: [[1]] })],
    ['a cell with a decimal', fog({ cells: [[1.5, 2]] })],
    ['a cell with text', fog({ cells: [['1', 2]] })],
    ['a cell with the second number missing', fog({ cells: [[1, undefined]] })],
    ['a cell too far away', fog({ cells: [[10_001, 0]] })],
  ])('refuses %s', (_, body) => {
    expect(parseFogBody(body)).toBeNull();
  });
});

describe('parseSecretActBody', () => {
  test.each(['rearm', 'disarm', 'found', 'finish'])(
    'reads %s with the board in lowercase',
    (action) => {
      expect(parseSecretActBody({ boardId: BOARD, zoneId: 'losa', action, junk: 1 })).toStrictEqual(
        {
          boardId: BOARD.toLowerCase(),
          zoneId: 'losa',
          action,
        },
      );
    },
  );

  test.each([
    ['no body', null],
    ['an action it does not know', { boardId: BOARD, zoneId: 'losa', action: 'dance' }],
    ['a board that is not an id', { boardId: 'x', zoneId: 'losa', action: 'rearm' }],
    ['a zone that is not text', { boardId: BOARD, zoneId: 7, action: 'rearm' }],
    ['a zone that is not there', { boardId: BOARD, action: 'rearm' }],
    [
      'a zone that is a list with a name in it',
      { boardId: BOARD, zoneId: ['losa'], action: 'rearm' },
    ],
    ['a zone with no name', { boardId: BOARD, zoneId: '', action: 'rearm' }],
    ['a zone with too long a name', { boardId: BOARD, zoneId: 'a'.repeat(65), action: 'rearm' }],
  ])('refuses %s', (_, body) => {
    expect(parseSecretActBody(body)).toBeNull();
  });

  test('reads a zone of the longest name', () => {
    expect(
      parseSecretActBody({ boardId: BOARD, zoneId: 'a'.repeat(64), action: 'rearm' }),
    ).not.toBeNull();
    expect(parseSecretActBody({ boardId: BOARD, zoneId: 'a', action: 'rearm' })).not.toBeNull();
  });
});

describe('parseSecretsBody', () => {
  const PLAYER = 'D0000000-0000-4000-8000-000000000009';

  test('reads the viewer from `viewer`, as `board/view-as` reads it from `as`', () => {
    for (const viewer of ['gm', 'party']) {
      expect(parseSecretsBody({ boardId: BOARD, viewer, junk: 1 })).toStrictEqual({
        boardId: BOARD.toLowerCase(),
        viewer,
      });
    }
    expect(parseSecretsBody({ boardId: BOARD, viewer: PLAYER })).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      viewer: PLAYER.toLowerCase(),
    });
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['a body without a viewer', { boardId: BOARD }],
    ['the field of the view', { boardId: BOARD, as: 'party' }],
    ['a viewer that is nobody', { boardId: BOARD, viewer: 'everyone' }],
    ['a board that is no id', { boardId: 'x', viewer: 'party' }],
  ])('refuses %s', (_, body) => {
    expect(parseSecretsBody(body)).toBeNull();
  });
});

describe('parseViewBody', () => {
  const PLAYER = 'D0000000-0000-4000-8000-000000000009';

  test('reads the view of the game master', () => {
    expect(parseViewBody({ boardId: BOARD, as: 'gm' })).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      viewer: 'gm',
    });
  });

  test('reads the party view with the board in lower case', () => {
    expect(parseViewBody({ boardId: BOARD, as: 'party', junk: 1 })).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      viewer: 'party',
    });
  });

  test('reads the view of a member with its id in lower case', () => {
    expect(parseViewBody({ boardId: BOARD, as: PLAYER })).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      viewer: PLAYER.toLowerCase(),
    });
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['a board that is no uuid', { boardId: 'x', as: 'party' }],
    ['no board', { as: 'party' }],
    ['no viewer', { boardId: BOARD }],
    ['a viewer that is no uuid nor the party', { boardId: BOARD, as: 'everyone' }],
    ['a viewer that is an object', { boardId: BOARD, as: { userId: PLAYER } }],
  ])('refuses %s', (_, body) => {
    expect(parseViewBody(body)).toBeNull();
  });
});

describe('parseCreateBody', () => {
  const CAMPAIGN = 'C0000000-0000-4000-8000-000000000001';
  const MAP = 'E0000000-0000-4000-8000-000000000002';
  const create = (overrides: Record<string, unknown> = {}) => ({
    campaignId: CAMPAIGN,
    mapId: MAP,
    name: '  Sala del trono ',
    ...overrides,
  });

  test('reads the known fields, with the ids in lower case and the name trimmed', () => {
    expect(parseCreateBody({ ...create(), junk: 1, boardId: BOARD })).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      mapId: MAP.toLowerCase(),
      name: 'Sala del trono',
    });
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['a campaign that is no uuid', create({ campaignId: 'x' })],
    ['no campaign', create({ campaignId: undefined })],
    ['a map that is no uuid', create({ mapId: 'x' })],
    ['no map', create({ mapId: undefined })],
    ['no name', create({ name: undefined })],
    ['a name that is a number', create({ name: 7 })],
    ['a name of spaces', create({ name: '   ' })],
    ['a name of sixty-one characters', create({ name: 'x'.repeat(61) })],
    ['a name with a line break', create({ name: 'a\nb' })],
  ])('refuses %s', (_, body) => {
    expect(parseCreateBody(body)).toBeNull();
  });
});

const OWNER = 'D0000000-0000-4000-8000-000000000003';

/** The token of a place body that is a made-up one, as most tests of it are. */
const ordinary = (body: ReturnType<typeof parsePlaceBody>) => body?.token as NewToken;

describe('parsePlaceBody', () => {
  const token = (overrides: Record<string, unknown> = {}) => ({
    label: ' Orco ',
    side: 'foe',
    category: 'large',
    x: 3,
    y: 4,
    speedFeet: 40,
    hidden: true,
    ...overrides,
  });
  const place = (overrides: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    version: 3,
    token: token(overrides),
    ...extra,
  });

  test('reads the token and the version, with the label trimmed, the board in lower case and no owner', () => {
    expect(parsePlaceBody(place())).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      version: 3,
      token: {
        label: 'Orco',
        side: 'foe',
        category: 'large',
        ambientScript: null,
        monsterId: null,
        x: 3,
        y: 4,
        speedFeet: 40,
        hidden: true,
        noticeDc: null,
        ownerId: null,
        hpCurrent: null,
        hpMax: null,
      },
    });
  });

  test('reads a token made from a character, with only the character and the cell', () => {
    const CHARACTER = 'C0000000-0000-4000-8000-000000000003';
    const cast = { boardId: BOARD, version: 3, token: { characterId: CHARACTER, x: 3, y: 4 } };
    expect(
      parsePlaceBody({ ...cast, token: { ...cast.token, label: 'Orco', side: 'foe' } }),
    ).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      version: 3,
      token: { characterId: CHARACTER.toLowerCase(), x: 3, y: 4 },
    });
    expect(parsePlaceBody({ ...cast, token: { ...cast.token, characterId: 'c1' } })).toBeNull();
    expect(parsePlaceBody({ ...cast, token: { ...cast.token, x: 1.5 } })).toBeNull();
    expect(parsePlaceBody({ ...cast, token: { characterId: CHARACTER, x: 3 } })).toBeNull();
  });

  test('drops what it does not know, as a size, an id or a light', () => {
    expect(
      parsePlaceBody(place({ size: 4, id: 'x', light: {}, visibleToParty: true }, { junk: 1 })),
    ).toStrictEqual(parsePlaceBody(place()));
  });

  test('reads the owner of a token of the party, in lower case, and takes none as none', () => {
    const party = { side: 'party', hidden: false };
    expect(ordinary(parsePlaceBody(place({ ...party, ownerId: OWNER }))).ownerId).toBe(
      OWNER.toLowerCase(),
    );
    expect(ordinary(parsePlaceBody(place({ ...party, ownerId: null }))).ownerId).toBeNull();
    expect(ordinary(parsePlaceBody(place(party))).ownerId).toBeNull();
  });

  test('reads the script of a background character, and takes none as none', () => {
    const ambient = { side: 'ambient', hidden: false };
    expect(
      ordinary(parsePlaceBody(place({ ...ambient, ambientScript: 'guardia-de-ronda' })))
        .ambientScript,
    ).toBe('guardia-de-ronda');
    expect(
      ordinary(parsePlaceBody(place({ ...ambient, ambientScript: null }))).ambientScript,
    ).toBeNull();
    expect(ordinary(parsePlaceBody(place(ambient))).ambientScript).toBeNull();
  });

  test('reads how hard a token is to notice, and takes none as none', () => {
    expect(ordinary(parsePlaceBody(place({ noticeDc: 30 }))).noticeDc).toBe(30);
    expect(ordinary(parsePlaceBody(place({ hidden: false, noticeDc: 1 }))).noticeDc).toBe(1);
    expect(ordinary(parsePlaceBody(place({ noticeDc: null }))).noticeDc).toBeNull();
    expect(ordinary(parsePlaceBody(place())).noticeDc).toBeNull();
  });

  test.each([0, 31, 12.5, '12'])('refuses %j as how hard a token is to notice', (noticeDc) => {
    expect(parsePlaceBody(place({ noticeDc }))).toBeNull();
  });

  test('refuses a token of the party that is hard to notice, which is never hidden', () => {
    const party = { side: 'party', hidden: false };
    expect(parsePlaceBody(place({ ...party, noticeDc: 12 }))).toBeNull();
    expect(parsePlaceBody(place({ ...party, noticeDc: null }))).not.toBeNull();
  });

  test('reads the creature of a token of the bestiary, and takes none as none', () => {
    expect(ordinary(parsePlaceBody(place({ monsterId: 'giant-spider' }))).monsterId).toBe(
      'giant-spider',
    );
    expect(ordinary(parsePlaceBody(place({ monsterId: null }))).monsterId).toBeNull();
    expect(ordinary(parsePlaceBody(place())).monsterId).toBeNull();
  });

  test('reads the hit points of a token, and takes none as none', () => {
    expect(ordinary(parsePlaceBody(place({ hp: { current: 7, max: 11 } })))).toMatchObject({
      hpCurrent: 7,
      hpMax: 11,
    });
    expect(ordinary(parsePlaceBody(place({ hp: null })))).toMatchObject({
      hpCurrent: null,
      hpMax: null,
    });
    expect(ordinary(parsePlaceBody(place({ hp: { current: -9999, max: 9999 } })))).toMatchObject({
      hpCurrent: -9999,
      hpMax: 9999,
    });
  });

  test.each([
    ['hit points that are not an object', { hp: 5 }],
    ['hit points with no current value', { hp: { max: 5 } }],
    ['hit points with no maximum', { hp: { current: 5 } }],
    ['a maximum of zero', { hp: { current: 0, max: 0 } }],
    ['a maximum of ten thousand', { hp: { current: 1, max: 10000 } }],
    ['more than the maximum', { hp: { current: 6, max: 5 } }],
    ['less than minus 9999', { hp: { current: -10000, max: 5 } }],
    ['a value that is not whole', { hp: { current: 1.5, max: 5 } }],
  ])('refuses %s', (_, over) => {
    expect(parsePlaceBody(place(over))).toBeNull();
  });

  test.each([
    ['a creature that is no text', { monsterId: 7 }],
    ['a creature with capitals and spaces', { monsterId: 'Giant Spider' }],
    ['an empty creature', { monsterId: '' }],
    ['a creature of sixty-one characters', { monsterId: 'a'.repeat(61) }],
  ])('refuses %s', (_, over) => {
    expect(parsePlaceBody(place(over))).toBeNull();
  });

  test.each([
    ['a script the library does not know', { side: 'ambient', ambientScript: 'no-existe' }],
    ['a script as a number', { side: 'ambient', ambientScript: 7 }],
    [
      'a script on a token of the party',
      { side: 'party', hidden: false, ambientScript: 'guardia-de-ronda' },
    ],
    ['a script on a foe', { side: 'foe', ambientScript: 'guardia-de-ronda' }],
  ])('refuses %s', (_, over) => {
    expect(parsePlaceBody(place(over))).toBeNull();
  });

  test.each(['party', 'foe', 'neutral', 'ambient'])('takes the side %s', (side) => {
    expect(ordinary(parsePlaceBody(place({ side, hidden: false }))).side).toBe(side);
  });

  test.each(['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'])(
    'takes the category %s',
    (category) => {
      expect(ordinary(parsePlaceBody(place({ category }))).category).toBe(category);
    },
  );

  test('takes the limits themselves', () => {
    expect(ordinary(parsePlaceBody(place({ speedFeet: 0 }))).speedFeet).toBe(0);
    expect(ordinary(parsePlaceBody(place({ speedFeet: 1000 }))).speedFeet).toBe(1000);
    expect(ordinary(parsePlaceBody(place({ x: -10_000, y: 10_000 })))).toMatchObject({
      x: -10_000,
      y: 10_000,
    });
    expect(ordinary(parsePlaceBody(place({ hidden: false }))).hidden).toBe(false);
    expect(parsePlaceBody({ ...place(), version: 2 ** 31 - 1 })?.version).toBe(2 ** 31 - 1);
    expect(parsePlaceBody({ ...place(), version: 1 })?.version).toBe(1);
  });

  test.each([
    ['null', null],
    ['text', 'place'],
    ['a list', []],
    ['a board that is no uuid', { ...place(), boardId: 'b1' }],
    ['no version', { ...place(), version: undefined }],
    ['a version of 0', { ...place(), version: 0 }],
    ['a version past 32 bits', { ...place(), version: 2 ** 31 }],
    ['a version with decimals', { ...place(), version: 1.5 }],
    ['no token', { boardId: BOARD, version: 3 }],
    ['a token that is a list', { boardId: BOARD, version: 3, token: [] }],
    ['a token that is null', { boardId: BOARD, version: 3, token: null }],
    ['no label', place({ label: undefined })],
    ['a label that is no text', place({ label: 5 })],
    ['a blank label', place({ label: '   ' })],
    ['a label of forty-one characters', place({ label: 'x'.repeat(41) })],
    ['a label with a line break', place({ label: 'Or\nco' })],
    ['a side that is unknown', place({ side: 'enemy' })],
    ['no side', place({ side: undefined })],
    ['a category that is unknown', place({ category: 'colossal' })],
    ['no category', place({ category: undefined })],
    ['a size instead of a category', place({ category: 2 })],
    ['no x', place({ x: undefined })],
    ['an x with decimals', place({ x: 1.5 })],
    ['an x as text', place({ x: '1' })],
    ['an x far outside', place({ x: 10_001 })],
    ['a y far outside, below', place({ y: -10_001 })],
    ['a y that is NaN', place({ y: Number.NaN })],
    ['no speed', place({ speedFeet: undefined })],
    ['a negative speed', place({ speedFeet: -5 })],
    ['a speed past the limit', place({ speedFeet: 1001 })],
    ['a speed with decimals', place({ speedFeet: 30.5 })],
    ['a speed as text', place({ speedFeet: '30' })],
    ['no hidden flag', place({ hidden: undefined })],
    ['a hidden flag as text', place({ hidden: 'true' })],
    ['an owner that is no uuid', place({ side: 'party', hidden: false, ownerId: 'u1' })],
    ['an owner that is a number', place({ side: 'party', hidden: false, ownerId: 5 })],
    ['an owner of a token that is not of the party', place({ side: 'foe', ownerId: OWNER })],
    ['a token of the party that is hidden', place({ side: 'party', hidden: true })],
  ])('refuses %s', (_, body) => {
    expect(parsePlaceBody(body)).toBeNull();
  });
});

describe('parseCopyBody', () => {
  const copy = (overrides: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    tokenId: TOKEN,
    version: 3,
    count: 2,
    ...overrides,
  });

  test('reads the known fields, with the ids in lower case', () => {
    expect(parseCopyBody(copy({ junk: 1 }))).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      tokenId: TOKEN.toLowerCase(),
      version: 3,
      count: 2,
    });
  });

  test('takes from one copy to the most there are', () => {
    expect(parseCopyBody(copy({ count: 1 }))?.count).toBe(1);
    expect(parseCopyBody(copy({ count: MAX_COPIES }))?.count).toBe(MAX_COPIES);
  });

  test.each([
    ['no count', copy({ count: undefined })],
    ['a count of 0', copy({ count: 0 })],
    ['one over the most', copy({ count: MAX_COPIES + 1 })],
    ['a count with a fraction', copy({ count: 1.5 })],
    ['a count that is text', copy({ count: '2' })],
    ['a token that is no uuid', copy({ tokenId: 'x' })],
    ['null', null],
  ])('refuses %s', (_name, body) => {
    expect(parseCopyBody(body)).toBeNull();
  });
});

describe('parseRemoveCopiesBody', () => {
  const body = (overrides: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    version: 3,
    ...overrides,
  });

  test('without a token it is every copy of the board', () => {
    expect(parseRemoveCopiesBody(body())).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      version: 3,
      tokenId: null,
    });
    expect(parseRemoveCopiesBody(body({ tokenId: null }))?.tokenId).toBeNull();
  });

  test('with a token it is the copies of that one, in lower case', () => {
    expect(parseRemoveCopiesBody(body({ tokenId: TOKEN }))?.tokenId).toBe(TOKEN.toLowerCase());
  });

  test.each([
    ['a token that is no uuid', body({ tokenId: 5 })],
    ['a board that is no uuid', body({ boardId: 'b' })],
    ['no version', body({ version: undefined })],
    ['a list', []],
    ['null', null],
  ])('refuses %s', (_name, value) => {
    expect(parseRemoveCopiesBody(value)).toBeNull();
  });
});

describe('parseDisguiseBody', () => {
  const disguise = (overrides: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    tokenId: TOKEN,
    version: 3,
    label: '  La posadera ',
    side: 'neutral',
    ...overrides,
  });

  test('reads the token and the cover, with the name trimmed and the ids in lower case', () => {
    expect(parseDisguiseBody(disguise({ junk: 1 }))).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      tokenId: TOKEN.toLowerCase(),
      version: 3,
      cover: { label: 'La posadera', side: 'neutral', portrait: null },
    });
    expect(parseDisguiseBody(disguise({ side: 'foe' }))?.cover.side).toBe('foe');
  });

  test.each(['gente-tabernera', 'elfo-f-magico', 'creature:goblin-warrior', null])(
    'takes %s as the portrait it shows',
    (portrait) => {
      expect(parseDisguiseBody(disguise({ portrait }))?.cover.portrait).toBe(portrait);
    },
  );

  test.each([
    ['the party as a side', disguise({ side: 'party' })],
    ['scenery as a side', disguise({ side: 'ambient' })],
    ['no side', disguise({ side: undefined })],
    ['a portrait that is not in stock', disguise({ portrait: '../secreto' })],
    ['a portrait that is no text', disguise({ portrait: 3 })],
    ['no name', disguise({ label: undefined })],
    ['an empty name', disguise({ label: '   ' })],
    ['a name that is no text', disguise({ label: 4 })],
    ['a name with control characters', disguise({ label: 'a\u0007b' })],
    ['a name too long', disguise({ label: 'a'.repeat(41) })],
    ['a token that is no uuid', disguise({ tokenId: 'x' })],
    ['null', null],
  ])('refuses %s', (_name, body) => {
    expect(parseDisguiseBody(body)).toBeNull();
  });
});

describe('parseBarsBody', () => {
  const bar = { name: 'Magia', current: 1, max: 3, extra: 0, shown: true };
  const bars = (overrides: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    tokenId: TOKEN,
    version: 3,
    bars: [bar, null, null],
    ...overrides,
  });

  test('reads the token, the version and the three places, with the ids in lower case', () => {
    expect(parseBarsBody(bars({ junk: 1 }))).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      tokenId: TOKEN.toLowerCase(),
      version: 3,
      bars: [bar, null, null],
    });
  });

  test.each([
    ['no token', { tokenId: undefined }],
    ['no bars', { bars: undefined }],
    ['bars that are no list', { bars: {} }],
    ['two places', { bars: [bar, null] }],
    ['a bar with a key more', { bars: [{ ...bar, color: 'red' }, null, null] }],
    ['a bar with spaces around its name', { bars: [{ ...bar, name: ' Magia' }, null, null] }],
  ])('refuses %s', (_name, overrides) => {
    expect(parseBarsBody(bars(overrides))).toBeNull();
  });

  test('refuses what is no object', () => {
    expect(parseBarsBody(null)).toBeNull();
  });
});

describe('parseBorderBody', () => {
  const border = (overrides: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    tokenId: TOKEN,
    version: 3,
    color: '#12ab9f',
    ...overrides,
  });

  test('reads the token, the version and the colour, with the ids in lower case', () => {
    expect(parseBorderBody(border({ junk: 1 }))).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      tokenId: TOKEN.toLowerCase(),
      version: 3,
      color: '#12ab9f',
    });
  });

  test('reads null as the colour of the side', () => {
    expect(parseBorderBody(border({ color: null }))).toMatchObject({ color: null });
  });

  test.each([
    ['no token', { tokenId: undefined }],
    ['no colour', { color: undefined }],
    ['a colour in capitals', { color: '#12AB9F' }],
    ['a name', { color: 'red' }],
    ['a short colour', { color: '#1ab' }],
    ['a colour that is no text', { color: 1 }],
  ])('refuses %s', (_name, overrides) => {
    expect(parseBorderBody(border(overrides))).toBeNull();
  });

  test('refuses what is no object', () => {
    expect(parseBorderBody(null)).toBeNull();
  });
});

describe('parseNoticeDcBody', () => {
  const noticeDc = (overrides: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    tokenId: TOKEN,
    version: 3,
    dc: 14,
    ...overrides,
  });

  test('reads the token, the version and the difficulty, with the ids in lower case', () => {
    expect(parseNoticeDcBody(noticeDc({ junk: 1 }))).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      tokenId: TOKEN.toLowerCase(),
      version: 3,
      dc: 14,
    });
  });

  test.each([1, 30, null, 'stealth'])('reads %s as the difficulty', (dc) => {
    expect(parseNoticeDcBody(noticeDc({ dc }))).toMatchObject({ dc });
  });

  test.each([
    ['no token', { tokenId: undefined }],
    ['no difficulty', { dc: undefined }],
    ['0', { dc: 0 }],
    ['31', { dc: 31 }],
    ['a fraction', { dc: 12.5 }],
    ['text that is a number', { dc: '12' }],
    ['another word', { dc: 'sigilo' }],
  ])('refuses %s', (_name, overrides) => {
    expect(parseNoticeDcBody(noticeDc(overrides))).toBeNull();
  });

  test('refuses what is no object', () => {
    expect(parseNoticeDcBody(null)).toBeNull();
  });
});

describe('parseAmbientBody', () => {
  const ambient = (overrides: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    version: 3,
    ...overrides,
  });

  test('reads the known fields, with the id in lower case', () => {
    expect(parseAmbientBody(ambient({ junk: 1 }))).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      version: 3,
    });
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['a board that is no uuid', ambient({ boardId: 'b1' })],
    ['no version', ambient({ version: undefined })],
    ['a version of 0', ambient({ version: 0 })],
  ])('refuses %s', (_, body) => {
    expect(parseAmbientBody(body)).toBeNull();
  });
});

describe('parseRouteBody', () => {
  const ids = { boardId: BOARD.toLowerCase(), tokenId: TOKEN.toLowerCase() };
  const ask = (overrides: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    tokenId: TOKEN,
    ...overrides,
  });

  test('a request with no route reads it', () => {
    expect(parseRouteBody(ask({ junk: 1 }))).toStrictEqual({ ...ids, route: undefined });
  });

  test('null takes the route away', () => {
    expect(parseRouteBody(ask({ route: null }))).toStrictEqual({ ...ids, route: null });
  });

  test('a list of cells sets it, in order, with nothing else of what is sent along', () => {
    const route = [
      { x: 3, y: 4, junk: 1 },
      { x: 0, y: 0 },
    ];
    expect(parseRouteBody(ask({ route }))).toStrictEqual({
      ...ids,
      route: [
        { x: 3, y: 4 },
        { x: 0, y: 0 },
      ],
    });
    expect(parseRouteBody(ask({ route: [] }))?.route).toStrictEqual([]);
  });

  test('twenty cells are the most', () => {
    const cells = (count: number) => Array.from({ length: count }, () => ({ x: 1, y: 1 }));
    expect(parseRouteBody(ask({ route: cells(20) }))?.route).toHaveLength(20);
    expect(parseRouteBody(ask({ route: cells(21) }))).toBeNull();
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['a board that is no uuid', ask({ boardId: 'b1' })],
    ['a token that is no uuid', ask({ tokenId: 5 })],
    ['a route that is no list', ask({ route: { x: 1, y: 1 } })],
    ['a cell that is no cell', ask({ route: [{ x: 1 }] })],
    ['a cell with no number', ask({ route: [{ x: 'a', y: 1 }] })],
  ])('refuses %s', (_, body) => {
    expect(parseRouteBody(body)).toBeNull();
  });
});

describe('parseRemoveBody', () => {
  const remove = (overrides: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    tokenId: TOKEN,
    version: 3,
    ...overrides,
  });

  test('reads the known fields, with the ids in lower case', () => {
    expect(parseRemoveBody(remove({ junk: 1 }))).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      tokenId: TOKEN.toLowerCase(),
      version: 3,
    });
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['a board that is no uuid', remove({ boardId: 'b1' })],
    ['a token that is no uuid', remove({ tokenId: 5 })],
    ['no version', remove({ version: undefined })],
    ['a version of 0', remove({ version: 0 })],
    ['a version past 32 bits', remove({ version: 2 ** 31 })],
  ])('refuses %s', (_, body) => {
    expect(parseRemoveBody(body)).toBeNull();
  });

  test('takes the limits of the version', () => {
    expect(parseRemoveBody(remove({ version: 1 }))?.version).toBe(1);
    expect(parseRemoveBody(remove({ version: 2 ** 31 - 1 }))?.version).toBe(2 ** 31 - 1);
  });
});

describe('parsePatchBody', () => {
  const patch = (overrides: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    tokenId: TOKEN,
    version: 3,
    ...overrides,
  });
  const target = () => ({
    boardId: BOARD.toLowerCase(),
    tokenId: TOKEN.toLowerCase(),
    version: 3,
    conditions: undefined,
    exhaustion: undefined,
  });

  test('reads the conditions and the exhaustion, each alone or with the rest', () => {
    const only = {
      hidden: undefined,
      side: undefined,
      label: undefined,
      ownerId: undefined,
      hp: undefined,
    };
    expect(parsePatchBody(patch({ conditions: ['prone', 'blinded'] }))).toStrictEqual({
      ...target(),
      ...only,
      conditions: ['prone', 'blinded'],
    });
    expect(parsePatchBody(patch({ conditions: [] }))).toStrictEqual({
      ...target(),
      ...only,
      conditions: [],
    });
    expect(parsePatchBody(patch({ exhaustion: 0 }))).toStrictEqual({
      ...target(),
      ...only,
      exhaustion: 0,
    });
    expect(parsePatchBody(patch({ exhaustion: 6, label: 'Orco' }))).toStrictEqual({
      ...target(),
      ...only,
      label: 'Orco',
      exhaustion: 6,
    });
  });

  test.each([
    ['a repeated condition', { conditions: ['prone', 'prone'] }],
    ['a condition that is no slug', { conditions: ['Prone'] }],
    ['a list that is no list', { conditions: 'prone' }],
    ['null conditions', { conditions: null }],
    ['sixteen conditions', { conditions: Array.from({ length: 16 }, (_, i) => `c${i}`) }],
    ['a level that is too high', { exhaustion: 7 }],
    ['a level below none', { exhaustion: -1 }],
    ['a level with decimals', { exhaustion: 1.5 }],
    ['a level that is text', { exhaustion: '2' }],
    ['a null level', { exhaustion: null }],
  ])('refuses %s', (_name, change) => {
    expect(parsePatchBody(patch({ label: 'Orco', ...change }))).toBeNull();
  });

  test('reads each change alone, and what is left out stays undefined', () => {
    expect(parsePatchBody(patch({ hidden: false }))).toStrictEqual({
      ...target(),
      hidden: false,
      side: undefined,
      label: undefined,
      ownerId: undefined,
      hp: undefined,
    });
    expect(parsePatchBody(patch({ side: 'neutral' }))).toStrictEqual({
      ...target(),
      hidden: undefined,
      side: 'neutral',
      label: undefined,
      ownerId: undefined,
      hp: undefined,
    });
    expect(parsePatchBody(patch({ label: ' Sombra ' }))).toStrictEqual({
      ...target(),
      hidden: undefined,
      side: undefined,
      label: 'Sombra',
      ownerId: undefined,
      hp: undefined,
    });
  });

  test('reads all four together and drops the rest', () => {
    expect(
      parsePatchBody(
        patch({ hidden: true, side: 'foe', label: 'Orco', ownerId: OWNER, x: 4, speedFeet: 5 }),
      ),
    ).toStrictEqual({
      ...target(),
      hidden: true,
      side: 'foe',
      label: 'Orco',
      ownerId: OWNER.toLowerCase(),
      hp: undefined,
    });
  });

  test('reads an owner alone, in lower case, and null as taking the owner away', () => {
    expect(parsePatchBody(patch({ ownerId: OWNER }))).toStrictEqual({
      ...target(),
      hidden: undefined,
      side: undefined,
      label: undefined,
      ownerId: OWNER.toLowerCase(),
      hp: undefined,
    });
    expect(parsePatchBody(patch({ ownerId: null }))?.ownerId).toBeNull();
    expect(parsePatchBody(patch({ label: 'x' }))?.ownerId).toBeUndefined();
  });

  test('reads the hit points alone, and null as taking them away', () => {
    expect(parsePatchBody(patch({ hp: { current: -3, max: 12 } }))).toStrictEqual({
      ...target(),
      hidden: undefined,
      side: undefined,
      label: undefined,
      ownerId: undefined,
      hp: { hpCurrent: -3, hpMax: 12 },
    });
    expect(parsePatchBody(patch({ hp: null }))?.hp).toStrictEqual({ hpCurrent: null, hpMax: null });
    expect(parsePatchBody(patch({ label: 'x' }))?.hp).toBeUndefined();
  });

  test('accepts the limits of the hit points and no more', () => {
    expect(parsePatchBody(patch({ hp: { current: -9999, max: 9999 } }))?.hp).toStrictEqual({
      hpCurrent: -9999,
      hpMax: 9999,
    });
    expect(parsePatchBody(patch({ hp: { current: 1, max: 1 } }))?.hp).toStrictEqual({
      hpCurrent: 1,
      hpMax: 1,
    });
    expect(parsePatchBody(patch({ hp: { current: 0, max: 10000 } }))).toBeNull();
    expect(parsePatchBody(patch({ hp: { current: -10000, max: 5 } }))).toBeNull();
  });

  test.each([
    ['null', null],
    ['a token that is no uuid', patch({ tokenId: 'x', hidden: true })],
    ['no version', patch({ version: undefined, hidden: true })],
    ['nothing to change', patch()],
    ['nothing to change but what it must not', patch({ x: 3, speedFeet: 5 })],
    ['an owner that is no uuid', patch({ ownerId: 'u1' })],
    ['an owner that is a number', patch({ ownerId: 5 })],
    ['a good change beside a bad owner', patch({ hidden: true, ownerId: 'u1' })],
    ['a hidden flag as text', patch({ hidden: 'true' })],
    ['a hidden flag of null', patch({ hidden: null })],
    ['a side that is unknown', patch({ side: 'enemy' })],
    ['a side of null', patch({ side: null })],
    ['a label that is no text', patch({ label: 5 })],
    ['a blank label', patch({ label: ' ' })],
    ['a label of forty-one characters', patch({ label: 'x'.repeat(41) })],
    ['one good change and one bad', patch({ hidden: true, side: 'enemy' })],
    ['a good change beside a bad label', patch({ hidden: true, label: '' })],
    ['hit points that are not an object', patch({ hp: 5 })],
    ['hit points with no maximum', patch({ hp: { current: 3 } })],
    ['hit points with no current value', patch({ hp: { max: 3 } })],
    ['a maximum of zero', patch({ hp: { current: 0, max: 0 } })],
    ['a maximum that is not whole', patch({ hp: { current: 1, max: 2.5 } })],
    ['more hit points than the maximum', patch({ hp: { current: 4, max: 3 } })],
    ['a good change beside bad hit points', patch({ hidden: true, hp: { current: 4, max: 3 } })],
  ])('refuses %s', (_, body) => {
    expect(parsePatchBody(body)).toBeNull();
  });
});

describe('parsePlaceManyBody', () => {
  const token = (overrides: Record<string, unknown> = {}) => ({
    label: ' Orco ',
    side: 'foe',
    category: 'large',
    x: 3,
    y: 4,
    speedFeet: 40,
    hidden: true,
    ...overrides,
  });
  const many = (tokens: unknown, extra: Record<string, unknown> = {}) => ({
    boardId: BOARD,
    version: 3,
    tokens,
    ...extra,
  });

  test('reads every token as a single place does, with the board in lower case', () => {
    expect(
      parsePlaceManyBody(many([token(), token({ side: 'party', hidden: false, ownerId: OWNER })])),
    ).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      version: 3,
      tokens: [
        {
          label: 'Orco',
          side: 'foe',
          category: 'large',
          ambientScript: null,
          monsterId: null,
          x: 3,
          y: 4,
          speedFeet: 40,
          hidden: true,
          noticeDc: null,
          ownerId: null,
          hpCurrent: null,
          hpMax: null,
        },
        {
          label: 'Orco',
          side: 'party',
          category: 'large',
          ambientScript: null,
          monsterId: null,
          x: 3,
          y: 4,
          speedFeet: 40,
          hidden: false,
          noticeDc: null,
          ownerId: OWNER.toLowerCase(),
          hpCurrent: null,
          hpMax: null,
        },
      ],
      ignoring: [],
    });
  });

  test('refuses them all when one carries a script it should not', () => {
    const guard = token({ side: 'ambient', ambientScript: 'guardia-de-ronda' });
    const parsed = parsePlaceManyBody(many([guard, token()]));
    expect((parsed?.tokens[0] as NewToken | undefined)?.ambientScript).toBe('guardia-de-ronda');
    expect(
      parsePlaceManyBody(many([guard, token({ ambientScript: 'guardia-de-ronda' })])),
    ).toBeNull();
    expect(parsePlaceManyBody(many([guard, { ...guard, ambientScript: 'no-existe' }]))).toBeNull();
    expect(parsePlaceManyBody(many([token({ monsterId: 'wolf' })]))?.tokens[0]).toMatchObject({
      monsterId: 'wolf',
    });
    expect(parsePlaceManyBody(many([token(), token({ monsterId: 'Wolf' })]))).toBeNull();
  });

  test('reads the tokens a cut takes away, in lower case, and no more than a paste holds', () => {
    expect(parsePlaceManyBody(many([token()], { ignoring: [TOKEN] }))?.ignoring).toStrictEqual([
      TOKEN.toLowerCase(),
    ]);
    const most = Array.from({ length: MAX_PASTED_TOKENS }, () => TOKEN);
    expect(parsePlaceManyBody(many([token()], { ignoring: most }))?.ignoring).toHaveLength(
      MAX_PASTED_TOKENS,
    );
    expect(parsePlaceManyBody(many([token()], { ignoring: [...most, TOKEN] }))).toBeNull();
    expect(parsePlaceManyBody(many([token()], { ignoring: ['t1'] }))).toBeNull();
    expect(parsePlaceManyBody(many([token()], { ignoring: TOKEN }))).toBeNull();
  });

  test('takes from one token to the most a paste holds', () => {
    expect(parsePlaceManyBody(many([token()]))?.tokens).toHaveLength(1);
    const most = Array.from({ length: MAX_PASTED_TOKENS }, () => token());
    expect(parsePlaceManyBody(many(most))?.tokens).toHaveLength(MAX_PASTED_TOKENS);
    expect(parsePlaceManyBody(many([...most, token()]))).toBeNull();
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['a board that is no uuid', many([token()], { boardId: 'b1' })],
    ['no version', many([token()], { version: 0 })],
    ['no tokens', { boardId: BOARD, version: 3 }],
    ['tokens that are no list', many(token())],
    ['an empty list', many([])],
    ['a token that is not valid among good ones', many([token(), token({ label: ' ' })])],
    ['a token of the party that is hidden', many([token({ side: 'party', hidden: true })])],
  ])('refuses %s', (_name, body) => {
    expect(parsePlaceManyBody(body)).toBeNull();
  });
});

describe('parseActivateBody', () => {
  test('reads the board, in lower case, and nothing else', () => {
    expect(parseActivateBody({ boardId: BOARD, version: 3 })).toStrictEqual({
      boardId: BOARD.toLowerCase(),
    });
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['text', 'b'],
    ['no board', {}],
    ['a board that is no uuid', { boardId: 'b1' }],
  ])('refuses %s', (_name, body) => {
    expect(parseActivateBody(body)).toBeNull();
  });
});

describe('parseTransferBody', () => {
  test('reads the boards in lower case and the version, and nothing else', () => {
    expect(
      parseTransferBody({ boardId: BOARD, version: 3, fromBoardId: TOKEN, extra: 1 }),
    ).toStrictEqual({ boardId: BOARD.toLowerCase(), version: 3, fromBoardId: TOKEN.toLowerCase() });
  });

  test.each([[undefined], [null]])('reads no board the group is on when it is %s', (from) => {
    expect(parseTransferBody({ boardId: BOARD, version: 3, fromBoardId: from })).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      version: 3,
      fromBoardId: null,
    });
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['no board', { version: 3 }],
    ['a board that is no uuid', { boardId: 'b1', version: 3 }],
    ['no version', { boardId: BOARD }],
    ['a version of zero', { boardId: BOARD, version: 0 }],
    ['a version that is no whole number', { boardId: BOARD, version: 1.5 }],
    ['a board the group is on that is no uuid', { boardId: BOARD, version: 3, fromBoardId: 'x' }],
  ])('refuses %s', (_name, body) => {
    expect(parseTransferBody(body)).toBeNull();
  });
});

describe('parseGatherBody', () => {
  test('reads the board in lower case and the version, and nothing else', () => {
    expect(parseGatherBody({ boardId: BOARD, version: 3, fromBoardId: TOKEN })).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      version: 3,
    });
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['no board', { version: 3 }],
    ['a board that is no uuid', { boardId: 'b1', version: 3 }],
    ['no version', { boardId: BOARD }],
    ['a version of zero', { boardId: BOARD, version: 0 }],
  ])('refuses %s', (_name, body) => {
    expect(parseGatherBody(body)).toBeNull();
  });
});

describe('parseGoToMapBody', () => {
  const CAMPAIGN = 'C0000000-0000-4000-8000-000000000001';
  const MAP = 'E0000000-0000-4000-8000-000000000001';

  test('reads the campaign and the map, in lower case, and nothing else', () => {
    expect(parseGoToMapBody({ campaignId: CAMPAIGN, mapId: MAP, name: 'x' })).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      mapId: MAP.toLowerCase(),
    });
  });

  test.each([
    ['null', null],
    ['a list', []],
    ['text', 'b'],
    ['no campaign', { mapId: MAP }],
    ['no map', { campaignId: CAMPAIGN }],
    ['a campaign that is no uuid', { campaignId: 'c1', mapId: MAP }],
    ['a map that is no uuid', { campaignId: CAMPAIGN, mapId: 'm1' }],
  ])('refuses %s', (_name, body) => {
    expect(parseGoToMapBody(body)).toBeNull();
  });
});

describe('parseSearchBody', () => {
  const ID = 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA';
  const body = { boardId: ID, tokenId: ID, requestKey: ID };

  test('reads the board, the token and the key, lowercased and nothing else', () => {
    const lower = ID.toLowerCase();
    expect(parseSearchBody({ ...body, junk: 1 })).toStrictEqual({
      boardId: lower,
      tokenId: lower,
      requestKey: lower,
    });
  });

  test.each(['boardId', 'tokenId', 'requestKey'])('refuses a body with no valid %s', (field) => {
    expect(parseSearchBody({ ...body, [field]: 'nope' })).toBeNull();
    expect(parseSearchBody({ ...body, [field]: undefined })).toBeNull();
  });

  test('refuses what is not an object', () => {
    expect(parseSearchBody(null)).toBeNull();
    expect(parseSearchBody('x')).toBeNull();
  });
});
