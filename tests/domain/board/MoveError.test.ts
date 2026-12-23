import { describe, expect, it } from 'vitest';
import { type MoveReason, moveError } from '../../../src/domain/board/MoveError';

describe('moveError', () => {
  it.each<[MoveReason, string]>([
    [
      'out_of_bounds',
      'Más allá del borde del mapa solo hay niebla y mala suerte: quédate dentro del tablero.',
    ],
  ])('says %s in role-playing Spanish', (reason, message) => {
    expect(moveError(reason, 3)).toEqual({ reason, step: 3, message });
  });
});
