import { describe, expect, test } from 'vitest';
import {
  MAX_PATH_STEPS,
  parseCreateBody,
  parseDoorBody,
  parseMoveBody,
  parseViewBody,
} from '../../../src/server/board/boardBody';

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
    });
  });

  test('drops what it does not know, in the body and in each step', () => {
    expect(
      parseMoveBody(move({ cost: 0, owner: 'x', path: [{ x: 1, y: 2, feet: 0 }] })),
    ).toStrictEqual({
      boardId: BOARD.toLowerCase(),
      tokenId: TOKEN.toLowerCase(),
      path: [{ x: 1, y: 2 }],
      version: 3,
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
