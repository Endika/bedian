import { expect, test } from 'vitest';
import { SHEET_COLUMNS } from '../../../src/infrastructure/supabase/characterSheet';

test('the columns are the ones of the row', () => {
  expect(SHEET_COLUMNS).toBe('id, profile_id, schema_version, data, updated_at');
});
