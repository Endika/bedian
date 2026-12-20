import { describe, expect, test, vi } from 'vitest';
import type { BoardFailure, BoardGateway } from '../../../../src/application/board/BoardGateway';
import { boardFailureMessage } from '../../../../src/application/board/boardMessages';
import { sendPaste } from '../../../../src/application/board/table/pasteActions';
import type { PasteSpot } from '../../../../src/domain/board/pastePlan';

const spot = (
  label: string,
  x: number,
  y: number,
  moved = false,
  monsterId: string | null = null,
): PasteSpot => ({
  token: {
    label,
    side: 'party',
    category: 'medium',
    ambientScript: null,
    monsterId,
    speedFeet: 25,
    hidden: false,
    noticeDc: null,
    ownerId: 'u1',
    characterId: null,
    dx: 0,
    dy: 0,
  },
  at: { x, y },
  moved,
});
const wolf = spot('Bran', 3, 2, true, 'wolf');
const spots = [spot('Aldara', 1, 2), { ...wolf, token: { ...wolf.token, noticeDc: 14 } }];
const ok = <T>(value: T) => ({ ok: true as const, value });
const placed = (version: number) => ok({ version, tokenIds: ['n1', 'n2'], tokens: [] });
const removed = (version: number) => ok({ version, tokens: [] });
const failure = (error: BoardFailure['error']): BoardFailure =>
  ({ ok: false, error }) as BoardFailure;
const gateway = (parts: Partial<BoardGateway>) => parts as BoardGateway;
const cut = (boardId: string) => ({ boardId, tokenIds: ['t1', 't2'] });

describe('pasting a character', () => {
  test('asks for the character and the cell, so the sheet gives the size, the speed and the senses again', async () => {
    const placeMany = vi.fn(async () => placed(9));
    const made = { ...spot('Aldara', 4, 5).token, characterId: 'c1' };
    await sendPaste(
      gateway({ placeMany }),
      'b2',
      8,
      [{ token: made, at: { x: 4, y: 5 }, moved: false }, spot('Orco', 1, 1)],
      null,
    );
    expect(placeMany).toHaveBeenCalledWith(
      expect.objectContaining({
        tokens: [
          { characterId: 'c1', x: 4, y: 5 },
          expect.objectContaining({ label: 'Orco', x: 1, y: 1 }),
        ],
      }),
    );
  });
});

describe('pasting a copy', () => {
  test('sends the formation in one request with the version on screen, and says how many came', async () => {
    const placeMany = vi.fn(async () => placed(9));
    const outcome = await sendPaste(gateway({ placeMany }), 'b2', 8, spots, null);
    expect(placeMany).toHaveBeenCalledTimes(1);
    expect(placeMany).toHaveBeenCalledWith({
      boardId: 'b2',
      version: 8,
      ignoring: [],
      tokens: [
        {
          label: 'Aldara',
          side: 'party',
          category: 'medium',
          ambientScript: null,
          monsterId: null,
          x: 1,
          y: 2,
          speedFeet: 25,
          hidden: false,
          noticeDc: null,
          ownerId: 'u1',
        },
        {
          label: 'Bran',
          side: 'party',
          category: 'medium',
          ambientScript: null,
          monsterId: 'wolf',
          x: 3,
          y: 2,
          speedFeet: 25,
          hidden: false,
          noticeDc: 14,
          ownerId: 'u1',
        },
      ],
    });
    expect(outcome).toStrictEqual({
      message:
        'Pegadas 2 fichas. Una no cabía donde tocaba y se ha puesto en la casilla libre más cercana.',
      reload: true,
      version: 9,
      pasted: true,
    });
  });

  test.each([
    ['stale_version', true],
    ['token_not_found', true],
    ['cell_occupied', false],
    ['board_full', false],
  ] as const)('a refusal %s says why and pastes nothing', async (error, reload) => {
    const outcome = await sendPaste(
      gateway({ placeMany: async () => failure(error) }),
      'b2',
      8,
      spots,
      null,
    );
    expect(outcome).toStrictEqual({
      message: boardFailureMessage(failure(error)),
      reload,
      pasted: false,
    });
  });
});

describe('pasting a cut', () => {
  test('on the same board does not count the tokens it takes away as in the way, and on another it names none', async () => {
    const placeMany = vi.fn(async () => placed(9));
    await sendPaste(
      gateway({ placeMany, remove: vi.fn(async () => removed(10)) }),
      'b1',
      8,
      spots,
      cut('b1'),
    );
    expect(placeMany).toHaveBeenCalledWith(expect.objectContaining({ ignoring: ['t1', 't2'] }));
    const other = vi.fn(async () => placed(9));
    await sendPaste(
      gateway({
        placeMany: other,
        viewAs: vi.fn(async () => ok({ version: 40 } as never)),
        remove: vi.fn(async () => removed(41)),
      }),
      'b2',
      8,
      spots,
      cut('b1'),
    );
    expect(other).toHaveBeenCalledWith(expect.objectContaining({ ignoring: [] }));
  });

  test('looks the version up again and tries once more a token whose removal found the board changed', async () => {
    const viewAs = vi
      .fn()
      .mockResolvedValueOnce(ok({ version: 40 } as never))
      .mockResolvedValueOnce(ok({ version: 50 } as never));
    const remove = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: 'stale_version' })
      .mockResolvedValueOnce(removed(51))
      .mockResolvedValueOnce(removed(52));
    const outcome = await sendPaste(
      gateway({ placeMany: vi.fn(async () => placed(9)), viewAs, remove }),
      'b2',
      8,
      spots,
      cut('b1'),
    );
    expect(remove).toHaveBeenNthCalledWith(1, { boardId: 'b1', tokenId: 't1', version: 40 });
    expect(remove).toHaveBeenNthCalledWith(2, { boardId: 'b1', tokenId: 't1', version: 50 });
    expect(remove).toHaveBeenNthCalledWith(3, { boardId: 'b1', tokenId: 't2', version: 51 });
    expect(outcome.message).toMatch(/Se han quitado del tablero de origen\.$/);
  });

  test('gives up on a token that is stale again after the second look, and says how far it got', async () => {
    const remove = vi.fn().mockResolvedValue({ ok: false, error: 'stale_version' });
    const outcome = await sendPaste(
      gateway({
        placeMany: vi.fn(async () => placed(9)),
        viewAs: vi.fn(async () => ok({ version: 40 } as never)),
        remove,
      }),
      'b2',
      8,
      spots,
      cut('b1'),
    );
    expect(remove).toHaveBeenCalledTimes(2);
    expect(outcome.message).toMatch(/\(0 de 2\)/);
  });

  test('gives up when the second look at the board fails', async () => {
    const viewAs = vi
      .fn()
      .mockResolvedValueOnce(ok({ version: 40 } as never))
      .mockResolvedValueOnce({ ok: false, error: 'network' });
    const remove = vi.fn().mockResolvedValue({ ok: false, error: 'stale_version' });
    const outcome = await sendPaste(
      gateway({ placeMany: vi.fn(async () => placed(9)), viewAs, remove }),
      'b2',
      8,
      spots,
      cut('b1'),
    );
    expect(remove).toHaveBeenCalledTimes(1);
    expect(outcome.message).toMatch(/\(0 de 2\)/);
  });

  test('on another board takes the tokens off their board after the paste, one by one, from its own version', async () => {
    const order: string[] = [];
    const placeMany = vi.fn(async () => {
      order.push('place');
      return placed(9);
    });
    const viewAs = vi.fn(async () => {
      order.push('view');
      return ok({ version: 40 } as never);
    });
    const remove = vi.fn(async (request: { tokenId: string }) => {
      order.push(`remove ${request.tokenId}`);
      return removed(request.tokenId === 't1' ? 41 : 42);
    });
    const outcome = await sendPaste(
      gateway({ placeMany, viewAs, remove }),
      'b2',
      8,
      spots,
      cut('b1'),
    );
    expect(order).toStrictEqual(['place', 'view', 'remove t1', 'remove t2']);
    expect(viewAs).toHaveBeenCalledWith({ boardId: 'b1', viewer: 'gm' });
    expect(remove).toHaveBeenNthCalledWith(1, { boardId: 'b1', tokenId: 't1', version: 40 });
    expect(remove).toHaveBeenNthCalledWith(2, { boardId: 'b1', tokenId: 't2', version: 41 });
    expect(outcome).toStrictEqual({
      message:
        'Pegadas 2 fichas. Una no cabía donde tocaba y se ha puesto en la casilla libre más cercana. Se han quitado del tablero de origen.',
      reload: true,
      version: 9,
      pasted: true,
    });
  });

  test('on the same board goes on from the version the paste gave, and answers the last one', async () => {
    const remove = vi.fn(async (request: { tokenId: string }) =>
      removed(request.tokenId === 't1' ? 11 : 12),
    );
    const viewAs = vi.fn();
    const outcome = await sendPaste(
      gateway({ placeMany: async () => placed(10), remove, viewAs }),
      'b1',
      8,
      [spot('Aldara', 1, 2)],
      cut('b1'),
    );
    expect(viewAs).not.toHaveBeenCalled();
    expect(remove).toHaveBeenNthCalledWith(1, { boardId: 'b1', tokenId: 't1', version: 10 });
    expect(remove).toHaveBeenNthCalledWith(2, { boardId: 'b1', tokenId: 't2', version: 11 });
    expect(outcome).toMatchObject({ reload: true, version: 12, pasted: true });
    expect(outcome.message).toBe('Pegada 1 ficha. Se han quitado del tablero de origen.');
  });

  test('takes nothing off when the paste fails', async () => {
    const remove = vi.fn();
    const viewAs = vi.fn();
    const outcome = await sendPaste(
      gateway({ placeMany: async () => failure('cell_occupied'), remove, viewAs }),
      'b2',
      8,
      spots,
      cut('b1'),
    );
    expect(remove).not.toHaveBeenCalled();
    expect(viewAs).not.toHaveBeenCalled();
    expect(outcome.pasted).toBe(false);
  });

  test('tells how far it got when a removal fails, and the paste stays', async () => {
    const remove = vi.fn(async (request: { tokenId: string }) =>
      request.tokenId === 't1' ? removed(41) : failure('stale_version'),
    );
    const outcome = await sendPaste(
      gateway({
        placeMany: async () => placed(9),
        viewAs: async () => ok({ version: 40 } as never),
        remove,
      }),
      'b2',
      8,
      [spot('Aldara', 1, 2)],
      cut('b1'),
    );
    expect(outcome).toStrictEqual({
      message: `Pegada 1 ficha. No se han podido quitar todas del tablero de origen (1 de 2): quita las que sobran a mano. ${boardFailureMessage(failure('stale_version'))}`,
      reload: true,
      version: 9,
      pasted: true,
    });
  });

  test('a token that is already gone from the board of origin is as good as taken off', async () => {
    const remove = vi.fn(async (request: { tokenId: string }) =>
      request.tokenId === 't1' ? failure('token_not_found') : removed(41),
    );
    const outcome = await sendPaste(
      gateway({
        placeMany: async () => placed(9),
        viewAs: async () => ok({ version: 40 } as never),
        remove,
      }),
      'b2',
      8,
      [spot('Aldara', 1, 2)],
      cut('b1'),
    );
    expect(remove).toHaveBeenNthCalledWith(2, { boardId: 'b1', tokenId: 't2', version: 40 });
    expect(outcome.message).toBe('Pegada 1 ficha. Se han quitado del tablero de origen.');
  });

  test('tells it when the board of origin cannot even be read, and the paste stays', async () => {
    const remove = vi.fn();
    const outcome = await sendPaste(
      gateway({ placeMany: async () => placed(9), viewAs: async () => failure('network'), remove }),
      'b2',
      8,
      [spot('Aldara', 1, 2)],
      cut('b1'),
    );
    expect(remove).not.toHaveBeenCalled();
    expect(outcome).toStrictEqual({
      message: `Pegada 1 ficha. No se han podido quitar todas del tablero de origen (0 de 2): quita las que sobran a mano. ${boardFailureMessage(failure('network'))}`,
      reload: true,
      version: 9,
      pasted: true,
    });
  });

  test('on the same board the version after a failed removal is the last one the server gave', async () => {
    const remove = vi.fn(async (request: { tokenId: string }) =>
      request.tokenId === 't1' ? removed(11) : failure('unknown'),
    );
    const outcome = await sendPaste(
      gateway({ placeMany: async () => placed(10), remove }),
      'b1',
      8,
      [spot('Aldara', 1, 2)],
      cut('b1'),
    );
    expect(outcome.version).toBe(11);
  });
});
