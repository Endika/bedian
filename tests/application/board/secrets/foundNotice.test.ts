import { describe, expect, test } from 'vitest';
import type { FoundClue, SecretsAnswer } from '../../../../src/application/board/BoardGateway';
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

describe('the notice of a find with a clue', () => {
  const clued = (...zones: [string, ZoneKind, FoundClue?][]): SecretsAnswer => ({
    version: 3,
    viewer: 'party',
    view: 'found',
    zones: zones.map(([id, kind, clue]) => ({ id, kind, cells: [0], ...(clue && { clue }) })),
  });
  const hiss: FoundClue = { text: 'un siseo tras el muro', sense: 'sound' };
  const smoke: FoundClue = { text: 'un olor a humo', sense: 'smell' };
  const mark: FoundClue = { text: 'un arañazo en la piedra', sense: 'sight' };

  test('is the words of the clue, as heard, smelled or seen, in place of the words of the kind', () => {
    expect(foundNotice(clued(), clued(['a', 'trap', hiss]))).toBe('Oyes: un siseo tras el muro');
    expect(foundNotice(clued(), clued(['a', 'secret', smoke]))).toBe('Hueles: un olor a humo');
    expect(foundNotice(clued(), clued(['a', 'secret', mark]))).toBe('Ves: un arañazo en la piedra');
  });

  test('says a clue and a zone without one each as theirs, once, in the order of the zones', () => {
    expect(
      foundNotice(clued(), clued(['a', 'trap', hiss], ['b', 'trap'], ['c', 'secret', hiss])),
    ).toBe('Oyes: un siseo tras el muro. Notas algo raro en el suelo');
  });

  test('says nothing of a clue that was told before', () => {
    expect(foundNotice(clued(['a', 'trap', hiss]), clued(['a', 'trap', hiss]))).toBeNull();
  });

  test('goes with its place in the summary, and the zone without one does not', () => {
    expect(foundSummary(clued(['a', 'trap', hiss], ['b', 'secret']), 5)).toBe(
      'Tus fichas han notado una trampa en la columna 1, fila 1 (Oyes: un siseo tras el muro); algo escondido en la columna 1, fila 1.',
    );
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

describe('what stirs', () => {
  const stirring = (
    zones: [string, ZoneKind, number[]?][],
    ...stirs: [string, number[]?][]
  ): SecretsAnswer => ({
    version: 3,
    viewer: 'party',
    view: 'found',
    zones: zones.map(([id, kind, cells]) => ({ id, kind, cells: cells ?? [0] })),
    stirs: stirs.map(([id, cells]) => ({ id, cells: cells ?? [0] })),
  });

  test('is told as that something moves there, once however many stir', () => {
    expect(foundNotice(found(), stirring([], ['stir-0']))).toBe('Algo se mueve ahí');
    expect(foundNotice(found(), stirring([], ['stir-0'], ['stir-1']))).toBe('Algo se mueve ahí');
  });

  test('is told after what a zone found, and a zone of the same id as something that stirred is not mistaken for it', () => {
    expect(foundNotice(found(), stirring([['a', 'trap']], ['stir-0']))).toBe(
      'Notas algo raro en el suelo. Algo se mueve ahí',
    );
    expect(foundNotice(stirring([], ['stir-0']), found(['stir-0', 'trap']))).toBe(
      'Notas algo raro en el suelo',
    );
  });

  test('is not told again, nor when it is no longer there, nor with no earlier answer', () => {
    expect(foundNotice(stirring([], ['stir-0']), stirring([], ['stir-0']))).toBeNull();
    expect(foundNotice(stirring([], ['stir-0']), found())).toBeNull();
    expect(foundNotice(null, stirring([], ['stir-0']))).toBeNull();
    expect(foundNotice(found(), found())).toBeNull();
  });

  test('is told once more when one stirs in another place, whatever its id', () => {
    expect(foundNotice(stirring([], ['stir-0']), stirring([], ['stir-0'], ['stir-1', [4]]))).toBe(
      'Algo se mueve ahí',
    );
    expect(foundNotice(stirring([], ['stir-0']), stirring([], ['stir-0', [4]]))).toBe(
      'Algo se mueve ahí',
    );
    expect(foundNotice(stirring([], ['stir-0']), stirring([], ['stir-1']))).toBeNull();
  });

  test('goes with its place in the summary, after what the zones found', () => {
    expect(foundSummary(stirring([], ['stir-0', [13]]), 5)).toBe(
      'Tus fichas han notado algo que se movía en la columna 4, fila 3.',
    );
    expect(
      foundSummary(
        { ...found(['a', 'trap', [13]]), stirs: [{ id: 'stir-0', cells: [6] }] } as SecretsAnswer,
        5,
      ),
    ).toBe(
      'Tus fichas han notado una trampa en la columna 4, fila 3; algo que se movía en la columna 2, fila 2.',
    );
  });
});
