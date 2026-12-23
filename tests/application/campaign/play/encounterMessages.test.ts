import { describe, expect, test } from 'vitest';
import { encounterMessage } from '../../../../src/application/campaign/play/encounterMessages';
import type { WantedPiece } from '../../../../src/domain/board/encounter/placePieces';

const foe = (name: string, number = 1): WantedPiece => ({
  label: `${name} ${number}`,
  name,
  monsterId: name.toLowerCase(),
  category: 'medium',
});

describe('what is said of a prepared encounter', () => {
  test('counts the foes placed by name, hidden', () => {
    expect(encounterMessage([foe('Gul', 1), foe('Gul', 2), foe('Sombra')], [], [])).toBe(
      'Encuentro preparado: 2 × Gul y 1 × Sombra, ocultos.',
    );
  });

  test('lists three kinds with a comma and a "y"', () => {
    expect(encounterMessage([foe('Gul'), foe('Sombra'), foe('Ogro')], [], [])).toBe(
      'Encuentro preparado: 1 × Gul, 1 × Sombra y 1 × Ogro, ocultos.',
    );
  });
});
