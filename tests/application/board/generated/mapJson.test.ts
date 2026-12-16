import { describe, expect, test } from 'vitest';
import { buildMapFromPlan } from '../../../../src/application/board/generated/buildMap';
import { mapFromJson, mapToJson } from '../../../../src/application/board/generated/mapJson';
import { schemaVersionOf } from '../../../../src/application/board/mapCodec';
import { PLAN } from '../../../domain/board/plan/planFixtures';

const makeGenerated = () => {
  let next = 0;
  return { name: 'Cripta', map: buildMapFromPlan(PLAN, () => `id-${++next}`) };
};

describe('the map as it travels', () => {
  test('keeps the name and the stored data of the current schema', () => {
    const generated = makeGenerated();
    const json = mapToJson(generated);
    expect(json).toMatchObject({ name: 'Cripta', schemaVersion: schemaVersionOf(generated.map) });
    expect(Object.keys(json).sort()).toStrictEqual(['data', 'name', 'schemaVersion']);
  });

  test('is read back as the same map, after going through JSON', () => {
    const generated = makeGenerated();
    const sent = JSON.parse(JSON.stringify(mapToJson(generated)));
    expect(mapFromJson(sent)).toStrictEqual(generated);
  });
});

describe('an answer that is not a map', () => {
  const sent = () => JSON.parse(JSON.stringify(mapToJson(makeGenerated())));

  test.each([null, undefined, 'mapa', 3])('%j is refused', (value) => {
    expect(mapFromJson(value)).toBeNull();
  });

  test.each([
    ['without a name', { name: undefined }],
    ['with a name that is not text', { name: 3 }],
    ['with a blank name', { name: '  ' }],
    ['with a name with a new line', { name: 'a\nb' }],
    ['with a schema that is not known', { schemaVersion: 99 }],
    ['with a schema that is not a number', { schemaVersion: 'tres' }],
    ['with data that is not a map', { data: { width: 5 } }],
    ['without data', { data: undefined }],
  ])('%s is refused', (_, over) => {
    expect(mapFromJson({ ...sent(), ...over })).toBeNull();
  });

  test('data that does not pass the rules of every map is refused', () => {
    const json = sent();
    json.data.cellFeet = 10;
    expect(mapFromJson(json)).toBeNull();
  });
});
