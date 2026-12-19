import { describe, expect, test } from 'vitest';
import type { SecretsAnswer } from '../../../../src/application/board/BoardGateway';
import { foundNotice, foundSummary } from '../../../../src/application/board/secrets/foundNotice';
import type { ZoneKind } from '../../../../src/domain/board/GridMap';

const found = (...zones: [string, ZoneKind, number[]?][]): SecretsAnswer => ({
  version: 3,
  viewer: 'party',
  view: 'found',
  zones: zones.map(([id, kind, cells]) => ({ id, kind, cells: cells ?? [0] })),
});

const whole = (...ids: string[]): SecretsAnswer => ({
  version: 3,
  viewer: 'gm',
  view: 'gm',
  zones: ids.map((id) => ({
    id,
    kind: 'trap',
    name: id,
    dc: 15,
    skillId: null,
    cells: [0],
    marks: [],
  })),
});

describe('the notice of a find', () => {
  test('is for what the new answer found that the one before had not', () => {
    expect(foundNotice(found(), found(['a', 'trap']))).toBe('Notas algo raro en el suelo');
    expect(foundNotice(found(['a', 'trap']), found(['a', 'trap'], ['b', 'secret']))).toBe(
      'Notas algo escondido por aquí',
    );
  });

  test('says each kind once, in the order of the zones', () => {
    expect(foundNotice(found(), found(['a', 'secret'], ['b', 'trap'], ['c', 'secret']))).toBe(
      'Notas algo escondido por aquí. Notas algo raro en el suelo',
    );
    expect(foundNotice(found(), found(['a', 'trigger'], ['b', 'area']))).toBe(
      'Notas algo raro por aquí',
    );
  });

  test('is nothing when nothing is new, or when there is no earlier answer to compare with', () => {
    expect(foundNotice(found(['a', 'trap']), found(['a', 'trap']))).toBeNull();
    expect(foundNotice(found(['a', 'trap']), found())).toBeNull();
    expect(foundNotice(null, found(['a', 'trap']))).toBeNull();
  });

  test('is told only from one found view to another', () => {
    expect(foundNotice(whole('a'), found(['b', 'trap']))).toBeNull();
    expect(foundNotice(found(), whole('b'))).toBeNull();
  });
});

describe('the summary of a find', () => {
  test('puts each zone in words, by the column and the row of its middle cell', () => {
    expect(foundSummary(found(['a', 'trap', [13]]), 5)).toBe(
      'Tus fichas han notado una trampa en la columna 4, fila 3.',
    );
    expect(foundSummary(found(['a', 'secret', [0]], ['b', 'trigger', [6]]), 5)).toBe(
      'Tus fichas han notado algo escondido en la columna 1, fila 1; algo raro en la columna 2, fila 2.',
    );
    expect(foundSummary(found(['a', 'area', [6]]), 5)).toContain('algo raro en');
  });

  test('is nothing when nothing was found, and nothing for the master’s own view', () => {
    expect(foundSummary(found(), 5)).toBe('');
    expect(foundSummary(null, 5)).toBe('');
    expect(foundSummary(whole('a'), 5)).toBe('');
  });
});
