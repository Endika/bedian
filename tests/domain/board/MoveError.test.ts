import { describe, expect, it } from 'vitest';
import { type MoveReason, moveError } from '../../../src/domain/board/MoveError';

describe('moveError', () => {
  it.each<[MoveReason, string]>([
    [
      'out_of_bounds',
      'Más allá del borde del mapa solo hay niebla y mala suerte: quédate dentro del tablero.',
    ],
    [
      'not_adjacent',
      'Aquí no hay conjuro de teletransporte: los pasos se dan de casilla en casilla.',
    ],
    [
      'blocked_by_wall',
      'Ahí hay piedra maciza: no se puede pasar por un muro, una ventana ni una puerta cerrada.',
    ],
    [
      'corner_cut',
      'Las esquinas no se cortan: rodea el obstáculo como haría toda persona aventurera con cabeza.',
    ],
    [
      'impassable_terrain',
      'Ni con botas de siete leguas: ese terreno es intransitable, busca otro camino.',
    ],
    ['blocked_by_creature', 'Una criatura hostil te cierra el paso: por ahí no se pasa sin pelea.'],
    [
      'occupied',
      'Esa casilla ya está ocupada: no caben dos en el mismo sitio, ni con un conjuro de reducir.',
    ],
    [
      'too_far',
      'Se te acaba el aliento antes de llegar: no te alcanza el movimiento para ir tan lejos.',
    ],
  ])('says %s in role-playing Spanish', (reason, message) => {
    expect(moveError(reason, 3)).toEqual({ reason, step: 3, message });
  });
});
