import { describe, expect, test } from 'vitest';
import { AMBIENT_CATEGORY_LABELS, findAmbient } from '../../../src/application/ambient/findAmbient';
import { AMBIENT_CATEGORIES, type AmbientScript } from '../../../src/domain/ambient/AmbientScript';

const script = (id: string, name: string, over: Partial<AmbientScript> = {}): AmbientScript => ({
  id,
  name,
  description: 'Descripción.',
  category: 'ciudad',
  size: 'medium',
  behaviour: { kind: 'idle' },
  lines: ['Uno', 'Dos', 'Tres'],
  reaction: 'ignore',
  ...over,
});

const library = [
  script('guardia', 'Guardia de ronda'),
  script('servicio', 'Servicio de sala', { category: 'taberna', description: 'Sirve jarras.' }),
  script('zorro', 'Zorro curioso', { category: 'naturaleza' }),
];

const ids = (found: readonly AmbientScript[]) => found.map(({ id }) => id);

describe('finding background characters', () => {
  test('gives every one with no category and no words, in the order of the library', () => {
    expect(ids(findAmbient(library, null, ''))).toStrictEqual(['guardia', 'servicio', 'zorro']);
  });

  test('keeps the ones of the category', () => {
    expect(ids(findAmbient(library, 'taberna', ''))).toStrictEqual(['servicio']);
  });

  test('searches the name and the description, with no care for accents or case', () => {
    expect(ids(findAmbient(library, null, 'RONDA'))).toStrictEqual(['guardia']);
    expect(ids(findAmbient(library, null, 'jarras'))).toStrictEqual(['servicio']);
    expect(ids(findAmbient(library, null, 'descripcion'))).toStrictEqual(['guardia', 'zorro']);
  });

  test('wants every word of the query', () => {
    expect(ids(findAmbient(library, null, 'sala servicio'))).toStrictEqual(['servicio']);
    expect(findAmbient(library, null, 'sala zorro')).toStrictEqual([]);
  });

  test('wants the category and the words together', () => {
    expect(findAmbient(library, 'ciudad', 'zorro')).toStrictEqual([]);
  });
});

test('every category has a name to show', () => {
  expect(Object.keys(AMBIENT_CATEGORY_LABELS)).toStrictEqual([...AMBIENT_CATEGORIES]);
});
