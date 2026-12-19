import { describe, expect, test } from 'vitest';
import { attackResultText } from '../../../src/application/combat/attackResult';
import type { AttackOutcome } from '../../../src/application/combat/CombatGateway';

const names = { attack: 'Espada larga', target: 'Orco' };
const swing = (changes: Partial<AttackOutcome> = {}): AttackOutcome => ({
  total: 17,
  natural: 12,
  outcome: 'hit',
  against: null,
  damage: null,
  fell: null,
  ...changes,
});

describe('what the person is told of their attack', () => {
  test('a hit says the damage', () => {
    expect(attackResultText(swing({ damage: 6 }), names)).toBe(
      'Espada larga contra Orco: 17. Impacta. 6 de daño.',
    );
  });

  test('a hit with no damage told says only that it hits', () => {
    expect(attackResultText(swing(), names)).toBe('Espada larga contra Orco: 17. Impacta.');
  });

  test('a critical hit says so', () => {
    expect(attackResultText(swing({ outcome: 'crit', damage: 12 }), names)).toBe(
      'Espada larga contra Orco: 17. ¡Crítico! 12 de daño.',
    );
    expect(attackResultText(swing({ outcome: 'crit' }), names)).toBe(
      'Espada larga contra Orco: 17. ¡Crítico!',
    );
  });

  test('a miss says so, whatever damage is there', () => {
    expect(attackResultText(swing({ outcome: 'miss', total: 9, damage: 4 }), names)).toBe(
      'Espada larga contra Orco: 9. Falla.',
    );
  });

  test('what could not be judged is not a miss', () => {
    const text = attackResultText(swing({ outcome: null }), names);
    expect(text).toBe('Espada larga contra Orco: 17. Sin resultado que contar.');
    expect(text).not.toContain('Falla');
  });

  test('the armour class is said only when the server told it', () => {
    expect(attackResultText(swing({ against: 15, damage: 6 }), names)).toBe(
      'Espada larga contra Orco: 17 contra CA 15. Impacta. 6 de daño.',
    );
    expect(attackResultText(swing(), names)).not.toContain('CA');
  });

  test('says what became of the target', () => {
    const fell = (fall: AttackOutcome['fell']) =>
      attackResultText(swing({ damage: 6, fell: fall }), names);
    expect(fell('down')).toBe('Espada larga contra Orco: 17. Impacta. 6 de daño. Orco cae.');
    expect(fell('dying')).toContain('Orco queda inconsciente.');
    expect(fell('dead')).toContain('Orco muere.');
  });

  test('an attack the server did not tell sends to the chat', () => {
    expect(attackResultText(null, names)).toBe(
      'Espada larga contra Orco: hecho. El resultado está en el chat.',
    );
  });
});
