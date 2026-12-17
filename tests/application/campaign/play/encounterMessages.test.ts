import { describe, expect, test } from 'vitest';
import { encounterMessage } from '../../../../src/application/campaign/play/encounterMessages';
import type { WantedFoe } from '../../../../src/domain/board/encounter/placeFoes';

const foe = (name: string, number = 1): WantedFoe => ({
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

  test('names a single kind with no "y"', () => {
    expect(encounterMessage([foe('Gul')], [], [])).toBe('Encuentro preparado: 1 × Gul, ocultos.');
  });

  test('lists three kinds with a comma and a "y"', () => {
    expect(encounterMessage([foe('Gul'), foe('Sombra'), foe('Ogro')], [], [])).toBe(
      'Encuentro preparado: 1 × Gul, 1 × Sombra y 1 × Ogro, ocultos.',
    );
  });

  test('says what did not fit, after what did', () => {
    expect(encounterMessage([foe('Gul')], [foe('Sombra', 2)], [])).toBe(
      'Encuentro preparado: 1 × Gul, ocultos. No caben todos: faltan 1 × Sombra.',
    );
  });

  test('says only that nothing fits when nothing was placed', () => {
    expect(encounterMessage([], [foe('Gul'), foe('Gul', 2)], [])).toBe(
      'No caben todos: faltan 2 × Gul.',
    );
  });

  test('says which creatures the bestiary does not have', () => {
    expect(
      encounterMessage(
        [foe('Gul')],
        [],
        [
          { monsterId: 'fantasma', count: 2 },
          { monsterId: 'ente', count: 1 },
        ],
      ),
    ).toBe(
      'Encuentro preparado: 1 × Gul, ocultos. No están en el bestiario: 2 × fantasma y 1 × ente.',
    );
  });

  test('says nothing when there is nothing to say', () => {
    expect(encounterMessage([], [], [])).toBe('');
  });
});
