import { describe, expect, test } from 'vitest';
import {
  createServerPlaceSource,
  createServerStoryCast,
  type ServerPlaceApi,
} from '../../../src/infrastructure/supabase/serverPlaceSource';
import { asJson, id, makeLinkedDossier } from '../../domain/campaign/dossier/dossierFixtures';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

type Stored = { data: unknown } | null | 'error';

function api(stored: Stored, asked: string[] = []): ServerPlaceApi {
  return {
    from: (table) => ({
      select: (columns) => ({
        eq: (column, value) => ({
          maybeSingle: async () => {
            asked.push(`${table} ${columns} ${column}=${value}`);
            return stored === 'error'
              ? { data: null, error: { code: 'x' } }
              : { data: stored, error: null };
          },
        }),
      }),
    }),
  };
}

describe('the places of the dossier of a campaign', () => {
  test('finds a place by its id with its map and the foes of its encounters, reading the dossier of that campaign', async () => {
    const asked: string[] = [];
    const places = createServerPlaceSource(api({ data: asJson(makeLinkedDossier()) }, asked));
    expect(await places.find(CAMPAIGN, id(2))).toStrictEqual({
      name: makeLinkedDossier().places[0]?.name,
      mapId: id(90),
      foes: [{ monsterId: 'giant-rat', count: 3 }],
      people: makeLinkedDossier().npcs.map(({ name }) => ({ name })),
    });
    expect(asked).toStrictEqual([`campaign_dossiers data campaign_id=${CAMPAIGN}`]);
  });

  test('leaves out the foes of the encounters of other places', async () => {
    const dossier = makeLinkedDossier();
    const elsewhere = dossier.encounters.map((encounter) => ({ ...encounter, placeId: null }));
    const places = createServerPlaceSource(
      api({ data: asJson({ ...dossier, encounters: elsewhere }) }),
    );
    expect(await places.find(CAMPAIGN, id(2))).toMatchObject({ foes: [] });
  });

  test('knows no place the dossier does not have', async () => {
    const places = createServerPlaceSource(api({ data: asJson(makeLinkedDossier()) }));
    expect(await places.find(CAMPAIGN, id(77))).toBeNull();
  });

  test('has no places when there is no dossier or it cannot be read', async () => {
    expect(await createServerPlaceSource(api(null)).find(CAMPAIGN, id(2))).toBeNull();
    expect(
      await createServerPlaceSource(api({ data: { title: 4 } })).find(CAMPAIGN, id(2)),
    ).toBeNull();
  });

  test('fails when the lookup does', async () => {
    await expect(createServerPlaceSource(api('error')).find(CAMPAIGN, id(2))).rejects.toThrow(
      'dossier lookup failed',
    );
  });
});

describe('the names of the people of the story', () => {
  test('are those of its dossier', async () => {
    const asked: string[] = [];
    const cast = createServerStoryCast(api({ data: asJson(makeLinkedDossier()) }, asked));
    expect(await cast.names(CAMPAIGN)).toStrictEqual(
      makeLinkedDossier().npcs.map(({ name }) => name),
    );
    expect(asked).toStrictEqual([`campaign_dossiers data campaign_id=${CAMPAIGN}`]);
  });

  test('are none without a dossier that can be read', async () => {
    expect(await createServerStoryCast(api(null)).names(CAMPAIGN)).toStrictEqual([]);
    expect(await createServerStoryCast(api({ data: { title: 4 } })).names(CAMPAIGN)).toStrictEqual(
      [],
    );
  });
});
