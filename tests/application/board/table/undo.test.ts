import { describe, expect, test } from 'vitest';
import type { ViewAnswer } from '../../../../src/application/board/BoardGateway';
import { planUndo } from '../../../../src/application/board/table/undo';
import { srdMovement } from '../../../../src/domain/mechanics/srd/srdMovement';
import { openMap } from '../../../domain/board/moveFixtures';
import { boardToken } from '../../../server/board/boardFixtures';

const orc = (x: number, y: number, over = {}) =>
  boardToken({ id: 'orc', side: 'foe', ownerId: null, x, y, label: 'Orco', ...over });

function view(tokens = [orc(3, 1)], width = 8): ViewAnswer {
  return {
    version: 9,
    viewer: 'gm',
    map: { ...openMap(width, 8), fog: false },
    fog: { explored: [] } as never,
    tokens,
    viewers: [],
  };
}

const last = { tokenId: 'orc', from: { x: 1, y: 1 }, version: 8 };

describe('walking a token back', () => {
  test('is the route to the cell it left, against the version after its move', () => {
    expect(planUndo(view(), last, srdMovement)).toStrictEqual({
      ok: true,
      token: orc(3, 1),
      path: [
        { x: 2, y: 1 },
        { x: 1, y: 1 },
      ],
      version: 8,
    });
  });

  test('is refused for a token that is gone', () => {
    expect(planUndo(view([]), last, srdMovement)).toStrictEqual({
      ok: false,
      message: 'Esa ficha ya no está sobre el tablero: recargando la mesa.',
    });
  });

  test('is refused for a token that is gone, even with others on the board', () => {
    const elf = boardToken({ id: 'elf', side: 'party', x: 3, y: 1, label: 'Elfa' });
    expect(planUndo(view([elf]), last, srdMovement)).toStrictEqual({
      ok: false,
      message: 'Esa ficha ya no está sobre el tablero: recargando la mesa.',
    });
  });

  test('is refused when the token is back where it was', () => {
    expect(planUndo(view([orc(1, 1)]), last, srdMovement)).toStrictEqual({
      ok: false,
      message: 'Esa ficha ya está en la casilla de la que salió.',
    });
  });

  test('is refused when something holds the cell, saying there is no way', () => {
    const blocker = boardToken({ id: 'other', x: 1, y: 1, label: 'Otra' });
    expect(planUndo(view([orc(3, 1), blocker]), last, srdMovement)).toStrictEqual({
      ok: false,
      message: 'No hay camino hasta ahí.',
    });
  });

  test('is refused when it costs more than the token has, saying it is too far', () => {
    const slow = orc(3, 1, { speedFeet: 5 });
    expect(planUndo(view([slow]), last, srdMovement)).toStrictEqual({
      ok: false,
      message:
        'Se te acaba el aliento antes de llegar: no te alcanza el movimiento para ir tan lejos.',
    });
  });
});
