import { describe, expect, test, vi } from 'vitest';
import type {
  BoardFailure,
  BoardGateway,
  BoardResult,
  GatheredParty,
  TransferredGroup,
  ViewAnswer,
} from '../../../../src/application/board/BoardGateway';
import { boardErrorMessage } from '../../../../src/application/board/boardMessages';
import type { DossierRepository } from '../../../../src/application/campaign/dossier/DossierRepository';
import {
  type BringOutcome,
  bringGroupToBoard,
  bringGroupToMap,
  noteScene,
} from '../../../../src/application/campaign/play/bringGroup';
import {
  groupArrivedMessage,
  groupStayedMessage,
  NO_GROUP_MESSAGE,
  SCENE_NOT_NOTED_MESSAGE,
} from '../../../../src/application/campaign/play/playMessages';

const FROM = 'board-from';
const CAMPAIGN = 'c1';
const SCENE = 's1';
const MAP = 'm1';
const TO = 'board-to';

const fail = (error: BoardFailure['error'] = 'network'): BoardFailure =>
  ({ ok: false, error }) as BoardFailure;

type Script = {
  activated?: BoardResult<{ boardId: string }>;
  went?: BoardResult<{ boardId: string; created: boolean }>;
  view?: BoardResult<Pick<ViewAnswer, 'version'>>;
  listed?: BoardResult<readonly { id: string; active: boolean }[]>;
  transferred?: BoardResult<TransferredGroup>;
  gathered?: BoardResult<GatheredParty>;
  noted?: Awaited<ReturnType<DossierRepository['setCurrentScene']>>;
};

function setup(script: Script = {}) {
  const board = {
    activate: vi.fn(async () => script.activated ?? { ok: true, value: { boardId: TO } }),
    goToMap: vi.fn(async () => script.went ?? { ok: true, value: { boardId: TO, created: true } }),
    listBoards: vi.fn(
      async () =>
        script.listed ?? {
          ok: true,
          value: [
            { id: FROM, active: true },
            { id: TO, active: false },
          ],
        },
    ),
    viewAs: vi.fn(async () => script.view ?? { ok: true, value: { version: 7 } }),
    transfer: vi.fn(
      async () =>
        script.transferred ?? {
          ok: true,
          value: { fromBoardId: 'board-from', moved: 3, elsewhere: 0, version: 8 },
        },
    ),
    gather: vi.fn(async () => script.gathered ?? { ok: true, value: { placed: 4, version: 8 } }),
  };
  const dossiers = {
    setCurrentScene: vi.fn(async () => script.noted ?? { ok: true, value: null }),
  };
  const gateway = board as unknown as BoardGateway;
  const repository = dossiers as unknown as DossierRepository;
  return {
    board,
    dossiers,
    toMap: (companionIds?: string[]) => bringGroupToMap(gateway, CAMPAIGN, MAP, companionIds),
    toBoard: () => bringGroupToBoard(gateway, CAMPAIGN, TO),
    note: (
      sceneId: string | null = SCENE,
      outcome: BringOutcome = { ok: true, message: 'Hecho.' },
    ) => noteScene(repository, CAMPAIGN, sceneId, outcome),
  };
}

describe('taking the table to a map', () => {
  test('goes to the map, reads the version of its board as the game master and transfers the group', async () => {
    const { board, toMap } = setup();
    expect(await toMap()).toStrictEqual({
      ok: true,
      message: groupArrivedMessage(3),
      arrival: { boardId: TO, created: true },
    });
    expect(board.goToMap).toHaveBeenCalledWith(CAMPAIGN, MAP);
    expect(board.viewAs).toHaveBeenCalledWith({ boardId: TO, viewer: 'gm' });
    expect(board.transfer).toHaveBeenCalledWith(TO, 7, FROM, undefined);
  });

  test('takes along the people of the story who go with the group', async () => {
    const { board, toMap } = setup();
    await toMap(['mara']);
    expect(board.transfer).toHaveBeenCalledWith(TO, 7, FROM, ['mara']);
  });

  test('is on the board but leaves the group where it was when the version cannot be read', async () => {
    const { board, toMap } = setup({ view: fail('network') });
    expect(await toMap()).toStrictEqual({
      ok: true,
      message: groupStayedMessage(boardErrorMessage('network')),
      arrival: { boardId: TO, created: true },
    });
    expect(board.transfer).not.toHaveBeenCalled();
  });

  test('tells there was no group to bring when nobody is in the cast', async () => {
    const { toMap } = setup({ transferred: fail('no_party'), gathered: fail('nobody_to_gather') });
    expect(await toMap()).toStrictEqual({
      ok: true,
      message: NO_GROUP_MESSAGE,
      arrival: { boardId: TO, created: true },
    });
  });

  test('says why the cast could not be brought when gathering fails', async () => {
    const { toMap } = setup({ transferred: fail('no_party'), gathered: fail('no_room') });
    expect(await toMap()).toStrictEqual({
      ok: true,
      message: groupStayedMessage(boardErrorMessage('no_room')),
      arrival: { boardId: TO, created: true },
    });
  });

  test.each(['board_full'] as const)('says why the group could not cross on %s', async (error) => {
    const { board, toMap } = setup({ transferred: fail(error) });
    expect(await toMap()).toStrictEqual({
      ok: true,
      message: groupStayedMessage(boardErrorMessage(error)),
      arrival: { boardId: TO, created: true },
    });
    expect(board.gather).not.toHaveBeenCalled();
  });
});

describe('taking the table to a board of the campaign', () => {
  test('activates it, reads its version as the game master and transfers the group', async () => {
    const { board, toBoard } = setup();
    expect(await toBoard()).toStrictEqual({ ok: true, message: groupArrivedMessage(3) });
    expect(board.activate).toHaveBeenCalledWith(TO);
    expect(board.transfer).toHaveBeenCalledWith(TO, 7, FROM, undefined);
  });

  test('does not name the board of origin when it cannot be told, or is the board it goes to', async () => {
    const unlisted = setup({ listed: fail() });
    await unlisted.toBoard();
    expect(unlisted.board.transfer).toHaveBeenCalledWith(TO, 7, undefined, undefined);
    const same = setup({ listed: { ok: true, value: [{ id: TO, active: true }] } });
    await same.toBoard();
    expect(same.board.transfer).toHaveBeenCalledWith(TO, 7, undefined, undefined);
  });

  test('brings the cast onto the activated board when no board holds a party', async () => {
    const { board, toBoard } = setup({ transferred: fail('no_party') });
    expect(await toBoard()).toStrictEqual({ ok: true, message: groupArrivedMessage(4) });
    expect(board.gather).toHaveBeenCalledWith(TO, 7);
  });

  test('does nothing more when the board cannot be activated', async () => {
    const { board, toBoard } = setup({ activated: fail('board_not_found') });
    expect(await toBoard()).toStrictEqual({
      ok: false,
      message: boardErrorMessage('board_not_found'),
    });
    expect(board.transfer).not.toHaveBeenCalled();
  });
});

describe('noting the scene of the group', () => {
  test('notes the scene once the table has gone', async () => {
    const { dossiers, note } = setup();
    expect(await note()).toStrictEqual({ ok: true, message: 'Hecho.', noted: true });
    expect(dossiers.setCurrentScene).toHaveBeenCalledWith(CAMPAIGN, SCENE);
  });

  test('notes nothing when the table did not go', async () => {
    const { dossiers, note } = setup();
    expect(await note(SCENE, { ok: false, message: 'No.' })).toStrictEqual({
      ok: false,
      message: 'No.',
      noted: false,
    });
    expect(dossiers.setCurrentScene).not.toHaveBeenCalled();
  });

  test('says so when the scene could not be noted, without undoing the trip', async () => {
    const { note } = setup({ noted: { ok: false, error: 'unknown' } as never });
    expect(await note()).toStrictEqual({
      ok: true,
      message: `Hecho. ${SCENE_NOT_NOTED_MESSAGE}`,
      noted: false,
    });
  });
});

describe('the messages', () => {
  test('say how many tokens crossed, in the singular and the plural', () => {
    expect(groupArrivedMessage(1)).toBe(
      'La mesa está en la escena y el grupo ha llegado con ella (1 ficha).',
    );
    expect(groupArrivedMessage(4)).toBe(
      'La mesa está en la escena y el grupo ha llegado con ella (4 fichas).',
    );
    expect(groupArrivedMessage(2, 1)).toContain('quedan fichas del grupo en otro tablero');
    expect(groupArrivedMessage(2, 3)).toContain('en otros 3 tableros');
  });

  test('tell what kept the group from crossing', () => {
    expect(groupStayedMessage('Motivo.')).toBe(
      'La mesa ya está en la escena, pero el grupo no ha podido cruzar. Motivo.',
    );
  });
});
