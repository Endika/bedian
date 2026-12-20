import { describe, expect, test } from 'vitest';
import { toColumns } from '../../../src/application/character/characterDto';
import { srdNeeds } from '../../../src/domain/mechanics/srd/srdNeeds';
import { srdRest } from '../../../src/domain/mechanics/srd/srdRest';
import {
  composeRestStore,
  needsFor,
  restFor,
} from '../../../src/infrastructure/supabase/restSetup';
import type { ServerRestApi } from '../../../src/infrastructure/supabase/serverRestStore';
import { full } from '../../application/ai/contextFixtures';
import { makeCharacter } from '../../domain/character/characterFixtures';

const ALDARA = 'a1000000-0000-4000-8000-000000000001';

describe('the rules of rest of a table', () => {
  test('are the SRD for the profile there is, and none for another', () => {
    expect(restFor('srd-5.2')).toBe(srdRest);
    expect(restFor('house')).toBeNull();
    expect(needsFor('srd-5.2')).toBe(srdNeeds);
    expect(needsFor('house')).toBeNull();
  });

  test('read a sheet as the SRD does for its profile and read none for another', async () => {
    const { schemaVersion, data } = toColumns(makeCharacter({ id: ALDARA }));
    const row = {
      id: ALDARA,
      profile_id: 'srd-5.2',
      schema_version: schemaVersion,
      data,
      updated_at: 'stamp',
    };
    const queried: string[] = [];
    const api = {
      from: (table: string) => {
        queried.push(table);
        const query = {
          select: () => query,
          in: () => query,
          eq: () => Promise.resolve({ data: [row], error: null }),
        };
        return query;
      },
    } as unknown as ServerRestApi;
    const store = composeRestStore(api, { load: async () => full });
    expect([...(await store.sheets('srd-5.2', [ALDARA])).keys()]).toStrictEqual([ALDARA]);
    expect((await store.sheets('house', [ALDARA])).size).toBe(0);
    expect(queried).toStrictEqual(['characters']);
  });
});
