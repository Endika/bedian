import { describe, expect, test } from 'vitest';
import { previewText } from '../../../../src/application/board/table/previewText';

describe('the label of a route being carried', () => {
  test('says what a walk costs', () => {
    expect(previewText({ kind: 'go', path: [], cost: 10 }, 'ft')).toBe('10 pies');
    expect(previewText({ kind: 'go', path: [], cost: 10 }, 'm')).toBe('3 m');
  });

  test('says nothing of a free move, a drop in place or no route', () => {
    expect(previewText({ kind: 'go', path: [], cost: 0, free: true }, 'ft')).toBeNull();
    expect(previewText({ kind: 'stay' }, 'ft')).toBeNull();
    expect(previewText({ kind: 'blocked' }, 'ft')).toBeNull();
  });

  test('says in words that a walk provokes an attack of opportunity, and of whom', () => {
    expect(previewText({ kind: 'go', path: [], cost: 10, provokes: ['Goblin'] }, 'ft')).toBe(
      '10 pies: provoca un ataque de oportunidad de Goblin',
    );
    expect(previewText({ kind: 'go', path: [], cost: 10, provokes: ['Goblin', 'Orco'] }, 'm')).toBe(
      '3 m: provoca un ataque de oportunidad de Goblin, Orco',
    );
  });

  test('says that a route does not reach', () => {
    expect(previewText({ kind: 'far', path: [], cost: 40 }, 'ft')).toBe('40 pies: no te llega');
  });

  test('says what is left of the turn when it does not reach', () => {
    expect(previewText({ kind: 'far', path: [], cost: 40, left: 15 }, 'ft')).toBe(
      '40 pies: no te llega, te quedan 15 pies',
    );
    expect(previewText({ kind: 'far', path: [], cost: 40, left: 0 }, 'm')).toBe(
      '12 m: no te llega, te quedan 0 m',
    );
  });

  test('says that a prone creature has to stand up', () => {
    expect(previewText({ kind: 'prone' }, 'ft')).toBe('Derribado: levántate primero');
  });
});
