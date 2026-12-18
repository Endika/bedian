import { describe, expect, test } from 'vitest';
import { toColumns } from '../../../src/application/character/characterDto';
import {
  createServerPartyVitals,
  type MaxHitPointsOf,
  type ServerVitalsApi,
} from '../../../src/infrastructure/supabase/serverPartyVitals';
import { full } from '../../application/ai/contextFixtures';
import { makeCharacter } from '../../domain/character/characterFixtures';

const ALDARA = 'a1000000-0000-4000-8000-000000000001';
const MULA = 'a1000000-0000-4000-8000-000000000002';

const sheet = (id: string, current: number, profileId = 'srd-5.2') => {
  const character = makeCharacter({ id, hitPoints: { current, temporary: 0 } });
  const { schemaVersion, data } = toColumns(character);
  return {
    id,
    profile_id: profileId,
    schema_version: schemaVersion,
    data,
    updated_at: '2026-12-13T00:00:00Z',
  };
};

type Row = ReturnType<typeof sheet>;

function setup(
  rows: Row[],
  { failRead = false, rpcAnswer = true as boolean | null, rpcError = false } = {},
) {
  const asked: { ids: readonly string[]; profile: string }[] = [];
  const calls: { fn: string; args: unknown }[] = [];
  const api: ServerVitalsApi = {
    from: () => ({
      select: () => ({
        in: (_column, ids) => ({
          eq: async (_profile, profile) => {
            asked.push({ ids, profile });
            return failRead
              ? { data: null, error: { code: 'x' } }
              : {
                  data: rows.filter((row) => ids.includes(row.id) && row.profile_id === profile),
                  error: null,
                };
          },
        }),
      }),
    }),
    rpc: async (fn, args) => {
      calls.push({ fn, args });
      return { data: rpcAnswer, error: rpcError ? { code: 'x' } : null };
    },
  };
  const maxOf: MaxHitPointsOf = (profileId) => (profileId === 'srd-5.2' ? () => 30 : null);
  const loaded: string[] = [];
  const vitals = createServerPartyVitals(
    api,
    {
      load: async (id) => {
        loaded.push(id);
        return id === 'srd-5.2' ? full : null;
      },
    },
    maxOf,
  );
  return { vitals, asked, calls, loaded };
}

describe('the hit points of the sheets of the party', () => {
  test('are what is left on the sheet and the most the rules give', async () => {
    const { vitals, asked } = setup([sheet(ALDARA, 12), sheet(MULA, 0)]);
    expect(await vitals.of('srd-5.2', [ALDARA, MULA])).toStrictEqual(
      new Map([
        [ALDARA, { current: 12, max: 30 }],
        [MULA, { current: 0, max: 30 }],
      ]),
    );
    expect(asked).toStrictEqual([{ ids: [ALDARA, MULA], profile: 'srd-5.2' }]);
  });

  test('leave out a sheet that is of another profile or can no longer be read', async () => {
    const broken = { ...sheet(MULA, 3), data: { name: 3 } };
    const { vitals } = setup([sheet(ALDARA, 12, 'house'), broken]);
    expect(await vitals.of('srd-5.2', [ALDARA, MULA])).toStrictEqual(new Map());
  });

  test('are none for a profile the server does not know, and nothing is read', async () => {
    const { vitals, asked } = setup([sheet(ALDARA, 12, 'house')]);
    expect(await vitals.of('house', [ALDARA])).toStrictEqual(new Map());
    expect(asked).toStrictEqual([]);
  });

  test('a failed read is an error, not an empty answer', async () => {
    const { vitals } = setup([], { failRead: true });
    await expect(vitals.of('srd-5.2', [ALDARA])).rejects.toThrow('sheet lookup failed');
  });
});

describe('writing what is left of the hit points of a sheet', () => {
  test('goes through the function of the database, with the character and the number', async () => {
    const { vitals, calls } = setup([]);
    expect(await vitals.setCurrent(ALDARA, 7)).toStrictEqual({ ok: true });
    expect(calls).toStrictEqual([
      { fn: 'character_set_hit_points', args: { p_character_id: ALDARA, p_current: 7 } },
    ]);
  });

  test('a character that is not there is not found', async () => {
    const { vitals } = setup([], { rpcAnswer: false });
    expect(await vitals.setCurrent(ALDARA, 7)).toStrictEqual({ ok: false, error: 'not_found' });
  });

  test.each([
    ['an error', { rpcError: true }],
    ['no answer', { rpcAnswer: null }],
  ])('%s is unavailable', async (_, over) => {
    const { vitals } = setup([], over);
    expect(await vitals.setCurrent(ALDARA, 7)).toStrictEqual({ ok: false, error: 'unavailable' });
  });
});
