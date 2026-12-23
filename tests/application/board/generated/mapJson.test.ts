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
});

describe('an answer that is not a map', () => {
  const sent = () => JSON.parse(JSON.stringify(mapToJson(makeGenerated())));

  test.each([null])('%j is refused', (value) => {
    expect(mapFromJson(value)).toBeNull();
  });

  test.each([['with a name that is not text', { name: 3 }]])('%s is refused', (_, over) => {
    expect(mapFromJson({ ...sent(), ...over })).toBeNull();
  });
});
