import { expect, test } from 'vitest';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { type Side, wayOutBy } from '../../../src/domain/board/passages';
import type { LoadedBoard, Transfer } from '../../../src/server/board/ports';
import { createTransferHandler } from '../../../src/server/board/transferHandler';
import { openMap } from '../../domain/board/moveFixtures';
import { boardToken, visionFor } from './boardFixtures';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const id = (n: number) => `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PLAZA = id(0);
const WAYS: readonly [Side, string][] = [
  ['top', id(1)],
  ['right', id(2)],
  ['bottom', id(3)],
  ['left', id(4)],
];

const placeOf = (size: number): GridMap => ({
  ...openMap(size, size),
  fog: false,
  zones: [
    {
      id: 'area',
      kind: 'area',
      name: 'Lugar',
      dc: null,
      skillId: null,
      cells: Array.from({ length: size * size }, (_, cell) => cell),
    },
  ],
});

/** Every board of the campaign, as the transfers leave them. */
function campaign() {
  const boards = new Map<string, LoadedBoard>();
  const add = (boardId: string, map: GridMap, tokens: LoadedBoard['tokens'] = []) =>
    boards.set(boardId, {
      id: boardId,
      campaignId: CAMPAIGN,
      profileId: 'srd-5.2',
      version: 1,
      active: false,
      map,
      tokens,
    });
  add(PLAZA, placeOf(21), [
    boardToken({ id: 'aldara', x: 10, y: 10, ownerId: 'u1', characterId: 'ch1' }),
    boardToken({ id: 'bran', x: 11, y: 10, ownerId: 'u2', characterId: 'ch2' }),
  ]);
  for (const [, boardId] of WAYS) add(boardId, placeOf(15));
  const at = (boardId: string) => boards.get(boardId) as LoadedBoard;
  const holding = () => [...boards.values()].filter(({ tokens }) => tokens.length > 0);

  const transfer = createTransferHandler({
    store: {
      load: async (boardId: string) => boards.get(boardId) ?? null,
      transferTokens: async ({ from, to, moves }: Transfer) => {
        const gone = at(from.boardId).tokens;
        const arrived = moves.map((move) => ({
          ...gone.find((one) => one.id === move.id),
          ...move,
        }));
        const stay = gone.filter((one) => !moves.some((move) => move.id === one.id));
        add(from.boardId, from.whole as GridMap, stay);
        add(
          to.boardId,
          to.whole as GridMap,
          [...at(to.boardId).tokens, ...arrived] as LoadedBoard['tokens'],
        );
        return { ok: true as const, fromVersion: 1, toVersion: 1 };
      },
    } as never,
    roles: { roleOf: async () => 'gm' },
    parties: { holdingParty: async () => holding().map((board) => board.id) },
    visionFor,
    newId: () => 'new',
  });
  const lead = () => {
    const [board] = holding() as [LoadedBoard];
    const { x, y } = board.tokens.find((one) => one.id === 'aldara') as { x: number; y: number };
    return { board, at: { x, y } };
  };
  const leaveBy = (side: Side, boardId: string) => {
    const { board, at: cell } = lead();
    const out = wayOutBy(board.map, cell, side, board.tokens) ?? cell;
    const tokens = board.tokens.map((one) => (one.id === 'aldara' ? { ...one, ...out } : one));
    boards.set(board.id, { ...board, tokens });
    return transfer('gm', { boardId, version: 1 }).then((reply) => {
      expect(reply).toMatchObject({ ok: true, moved: 2 });
      return out;
    });
  };
  return { lead, leaveBy, stayers: () => holding().length };
}

const OPPOSITE = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const;

test('a plaza of four ways is entered again by the one the party left by, however often', async () => {
  const { lead, leaveBy, stayers } = campaign();
  const outs = new Map<Side, { x: number; y: number }>();
  for (const [side, boardId] of [...WAYS, ...WAYS]) {
    const out = await leaveBy(side, boardId);
    expect(lead().board.id).toBe(boardId);
    await leaveBy(OPPOSITE[side], PLAZA);
    const { board, at } = lead();
    expect(board.id).toBe(PLAZA);
    const door = outs.get(side) ?? out;
    outs.set(side, door);
    expect(Math.max(Math.abs(at.x - door.x), Math.abs(at.y - door.y)), side).toBeLessThanOrEqual(2);
    expect(stayers()).toBe(1);
  }
  expect(Object.fromEntries(outs)).toMatchObject({
    top: { y: 0 },
    right: { x: 20 },
    bottom: { y: 20 },
    left: { x: 0 },
  });
});
