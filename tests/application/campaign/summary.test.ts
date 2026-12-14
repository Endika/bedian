import { describe, expect, test } from 'vitest';
import {
  peopleLabel,
  roleLabel,
  roleLead,
  SANDBOX_LABEL,
  summaryPath,
  summaryTitle,
} from '../../../src/application/campaign/summary';

describe('summary text', () => {
  test('the role is said to the person', () => {
    expect(roleLabel('gm')).toBe('Diriges');
    expect(roleLabel('player')).toBe('Juegas');
    expect(roleLead('gm')).toBe('Diriges esta campaña.');
    expect(roleLead('player')).toBe('Juegas en esta campaña.');
  });

  test('people are counted in the singular for one', () => {
    expect(peopleLabel(1)).toBe('1 persona');
    expect(peopleLabel(2)).toBe('2 personas');
    expect(peopleLabel(0)).toBe('0 personas');
  });

  test('the sandbox is always the test table, a campaign keeps its title', () => {
    expect(SANDBOX_LABEL).toBe('Mesa de pruebas');
    expect(summaryTitle({ kind: 'sandbox', title: 'anything' })).toBe('Mesa de pruebas');
    expect(summaryTitle({ kind: 'campaign', title: 'La mina' })).toBe('La mina');
  });

  test('the sandbox opens at the table and a campaign at its own page', () => {
    expect(summaryPath({ kind: 'sandbox', id: 'x' })).toBe('/mesa');
    expect(summaryPath({ kind: 'campaign', id: 'x' })).toBe('/campanas/x');
  });
});
