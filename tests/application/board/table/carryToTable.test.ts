import { describe, expect, test, vi } from 'vitest';
import type { BoardGateway } from '../../../../src/application/board/BoardGateway';
import { boardFailureMessage } from '../../../../src/application/board/boardMessages';
import {
  BOARD_NAME_MESSAGE,
  type CampaignOption,
  campaignsToCarryTo,
  carryToTable,
  proposedBoardName,
  tablePath,
} from '../../../../src/application/board/table/carryToTable';
import type { CampaignSummary } from '../../../../src/application/campaign/CampaignAccess';

const summary = (over: Partial<CampaignSummary>): CampaignSummary => ({
  id: 'c1',
  title: 'La mina',
  kind: 'campaign',
  role: 'gm',
  memberCount: 2,
  createdAt: '2026-12-01T10:00:00.000Z',
  ...over,
});

const option = (): CampaignOption => ({
  id: 'c1',
  title: 'La mina',
  tablePath: '/campanas/c1/mesa',
});

function setup(reply: Awaited<ReturnType<BoardGateway['create']>>) {
  const create = vi.fn(async () => reply);
  const setItem = vi.fn();
  return { board: { create } as unknown as BoardGateway, create, setItem, storage: { setItem } };
}

describe('the table path of a campaign', () => {
  test('the test table has its own page and a campaign opens under its id', () => {
    expect(tablePath({ kind: 'sandbox', id: 's1' })).toBe('/mesa');
    expect(tablePath({ kind: 'campaign', id: 'c9' })).toBe('/campanas/c9/mesa');
  });
});

describe('the campaigns to carry a map to', () => {
  test('keeps only those the person runs, the sandbox under its fixed name', () => {
    const listed = campaignsToCarryTo([
      summary({ id: 'a', title: 'Mía' }),
      summary({ id: 'b', title: 'Ajena', role: 'player' }),
      summary({ id: 's', title: 'x', kind: 'sandbox' }),
    ]);
    expect(listed).toEqual([
      { id: 'a', title: 'Mía', tablePath: '/campanas/a/mesa' },
      { id: 's', title: 'Mesa de pruebas', tablePath: '/mesa' },
    ]);
  });

  test('is empty when the person only plays', () => {
    expect(campaignsToCarryTo([summary({ role: 'player' })])).toEqual([]);
  });
});

describe('the proposed name', () => {
  test('is the name of the map', () => {
    expect(proposedBoardName('Cripta')).toBe('Cripta');
  });

  test('is cut to sixty characters, counting code points', () => {
    const name = `${'🐉'.repeat(59)}ab`;
    expect(proposedBoardName(name)).toBe(`${'🐉'.repeat(59)}a`);
  });

  test('is empty when nothing usable is left', () => {
    expect(proposedBoardName(`${' '.repeat(60)}x`)).toBe('');
  });
});

describe('carrying a map to the table', () => {
  test('asks for a campaign when none is chosen and calls nothing', async () => {
    const { board, create } = setup({ ok: true, value: { boardId: 'b1', version: 1 } });
    const result = await carryToTable(board, null, { campaign: undefined, mapId: 'm', name: 'x' });
    expect(result).toEqual({
      ok: false,
      field: 'campaign',
      message: 'Elige la campaña a cuya mesa lo llevas.',
    });
    expect(create).not.toHaveBeenCalled();
  });

  test('refuses a name the server would refuse and calls nothing', async () => {
    const { board, create } = setup({ ok: true, value: { boardId: 'b1', version: 1 } });
    const result = await carryToTable(board, null, { campaign: option(), mapId: 'm', name: '  ' });
    expect(result).toEqual({ ok: false, field: 'name', message: BOARD_NAME_MESSAGE });
    expect(create).not.toHaveBeenCalled();
  });

  test('creates the board with the trimmed name, remembers it and gives the table to open', async () => {
    const { board, create, setItem, storage } = setup({
      ok: true,
      value: { boardId: 'b7', version: 1 },
    });
    const result = await carryToTable(board, storage, {
      campaign: option(),
      mapId: 'm1',
      name: '  Cripta ',
    });
    expect(result).toEqual({ ok: true, path: '/campanas/c1/mesa' });
    expect(create).toHaveBeenCalledWith({ campaignId: 'c1', mapId: 'm1', name: 'Cripta' });
    expect(setItem).toHaveBeenCalledWith('bedian.table.board.v1.c1', 'b7');
  });

  test('tells a refusal of the server and remembers nothing', async () => {
    const failure = { ok: false, error: 'map_too_crowded' } as const;
    const { board, setItem, storage } = setup(failure);
    const result = await carryToTable(board, storage, {
      campaign: option(),
      mapId: 'm1',
      name: 'Cripta',
    });
    expect(result).toEqual({ ok: false, field: null, message: boardFailureMessage(failure) });
    expect(setItem).not.toHaveBeenCalled();
  });
});
