import { describe, expect, test } from 'vitest';
import type { BoardGateway } from '../../../src/application/board/BoardGateway';
import {
  goToPlace,
  WENT_TO_BOARD_MESSAGE,
  WENT_TO_NEW_BOARD_MESSAGE,
} from '../../../src/application/board/goToPlace';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeBoard } from '../../fakes/fakeBoard';
import { board } from '../../server/board/boardFixtures';

const CAMPAIGN = board().campaignId;
const MAP = 'e0000000-0000-4000-8000-000000000001';

function start() {
  const fake = createFakeBoard(board());
  fake.store.setRole('gm', 'gm');
  fake.library.add('gm', MAP, openMap(8, 8));
  return fake;
}

describe('going to a place', () => {
  test('makes the board the first time and tells it', async () => {
    const outcome = await goToPlace(start().as('gm'), CAMPAIGN, MAP);
    expect(outcome).toStrictEqual({
      ok: true,
      boardId: expect.any(String),
      created: true,
      message: WENT_TO_NEW_BOARD_MESSAGE,
    });
  });

  test('goes back to it the next time and tells it', async () => {
    const gateway = start().as('gm');
    const first = await goToPlace(gateway, CAMPAIGN, MAP);
    expect(await goToPlace(gateway, CAMPAIGN, MAP)).toStrictEqual({
      ok: true,
      boardId: first.ok && first.boardId,
      created: false,
      message: WENT_TO_BOARD_MESSAGE,
    });
  });

  test.each([
    ['map_not_found', 'Ese mapa ya no está en tu biblioteca: elige otro.'],
    [
      'too_many_boards',
      'La mesa ya tiene todos los tableros que admite: quita alguno antes de llevar otro.',
    ],
  ] as const)('says in Spanish why not on %s', async (error, message) => {
    const gateway = { goToMap: async () => ({ ok: false, error }) } as unknown as BoardGateway;
    expect(await goToPlace(gateway, CAMPAIGN, MAP)).toStrictEqual({ ok: false, message });
  });
});
