import { expect, test } from 'vitest';
import { toColumns } from '../../../src/application/character/characterDto';
import { SHEET_COLUMNS, sheetCharacter } from '../../../src/infrastructure/supabase/characterSheet';
import { makeCharacter } from '../../domain/character/characterFixtures';

const ID = 'a1000000-0000-4000-8000-000000000001';

const row = (data?: unknown) => {
  const columns = toColumns(makeCharacter({ id: ID }));
  return {
    id: ID,
    profile_id: 'srd-5.2',
    schema_version: columns.schemaVersion,
    data: data ?? columns.data,
    updated_at: '2026-12-13T00:00:00Z',
  };
};

test('a sheet row is read as the character it holds', () => {
  expect(sheetCharacter(row())?.id).toBe(ID);
});

test('a sheet that cannot be read is no character', () => {
  expect(sheetCharacter(row({ name: 3 }))).toBeNull();
});

test('the columns are the ones of the row', () => {
  expect(SHEET_COLUMNS).toBe('id, profile_id, schema_version, data, updated_at');
});
