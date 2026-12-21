import { describe, expect, test } from 'vitest';
import { toColumns } from '../../../src/application/character/characterDto';
import {
  createServerCastRoster,
  type ServerCastApi,
  type TraitsOf,
} from '../../../src/infrastructure/supabase/serverCastRoster';
import { full } from '../../application/ai/contextFixtures';
import { makeCharacter } from '../../domain/character/characterFixtures';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const ALDARA = 'a1000000-0000-4000-8000-000000000001';
const MULA = 'a1000000-0000-4000-8000-000000000002';
const GM = 'd0000000-0000-4000-8000-0000000000aa';
const ANA = 'd0000000-0000-4000-8000-000000000001';

const sheet = (id: string, name: string) => {
  const { schemaVersion, data } = toColumns(makeCharacter({ id, name }));
  return {
    id,
    profile_id: 'srd-5.2',
    portrait_asset_id: id === ALDARA ? 'asset-1' : null,
    schema_version: schemaVersion,
    data,
    updated_at: '2026-12-13T00:00:00Z',
  };
};

type Reply = { data: unknown; error: { code?: string } | null };
const ok = (data: unknown): Reply => ({ data, error: null });

type World = { seat_characters: Reply; campaigns: Reply; characters: Reply };

function setup(over: Partial<World> = {}, traitsOf: TraitsOf = () => () => TRAITS) {
  const world: World = {
    seat_characters: ok([
      { character_id: ALDARA, campaign_seats: { user_id: ANA } },
      { character_id: MULA, campaign_seats: { user_id: null } },
    ]),
    campaigns: ok({ profile_id: 'srd-5.2', owner_id: GM }),
    characters: ok([sheet(ALDARA, 'Aldara'), sheet(MULA, 'Mula')]),
    ...over,
  };
  const steps: { table: string; steps: unknown[][] }[] = [];
  const api = {
    from(table: keyof World) {
      const query = { table, steps: [] as unknown[][] };
      steps.push(query);
      const chain: Record<string, unknown> = new Proxy(
        {},
        {
          get: (_, method: string) => {
            if (method === 'then')
              return (resolve: (value: Reply) => unknown) => resolve(world[table]);
            if (method === 'maybeSingle') {
              return () => {
                query.steps.push([method]);
                return Promise.resolve(world[table]);
              };
            }
            return (...args: unknown[]) => {
              query.steps.push([method, ...args]);
              return chain;
            };
          },
        },
      );
      return chain;
    },
  } as unknown as ServerCastApi;
  const loaded: string[] = [];
  const roster = createServerCastRoster(
    api,
    {
      load: async (id) => {
        loaded.push(id);
        return id === 'srd-5.2' ? full : null;
      },
    },
    traitsOf,
  );
  return { roster, steps, loaded };
}

const TRAITS = { category: 'small' as const, speedFeet: 25, darkvisionFeet: 60 };

describe('the characters cast at a table', () => {
  test('are told with their name, their traits and the person of their seat, none for a seat of the AI', async () => {
    const { roster } = setup();
    expect(await roster.castOf(CAMPAIGN, [ALDARA, MULA])).toStrictEqual([
      {
        characterId: ALDARA,
        name: 'Aldara',
        ownerId: ANA,
        traits: TRAITS,
        portraitAssetId: 'asset-1',
        defaultPortrait: 'humano-f-combatiente',
      },
      {
        characterId: MULA,
        name: 'Mula',
        ownerId: GM,
        traits: TRAITS,
        portraitAssetId: null,
        defaultPortrait: 'humano-f-combatiente',
      },
    ]);
  });

  test('are read by the seats of this campaign and the characters asked for, of its profile', async () => {
    const { roster, steps } = setup();
    await roster.castOf(CAMPAIGN, [ALDARA, MULA]);
    expect(steps).toStrictEqual([
      {
        table: 'campaigns',
        steps: [['select', 'profile_id, owner_id'], ['eq', 'id', CAMPAIGN], ['maybeSingle']],
      },
      {
        table: 'seat_characters',
        steps: [
          ['select', 'character_id, campaign_seats!inner(campaign_id, user_id)'],
          ['eq', 'campaign_seats.campaign_id', CAMPAIGN],
          ['in', 'character_id', [ALDARA, MULA]],
        ],
      },
      {
        table: 'characters',
        steps: [
          ['select', 'id, profile_id, schema_version, data, updated_at, portrait_asset_id'],
          ['in', 'id', [ALDARA, MULA]],
          ['eq', 'profile_id', 'srd-5.2'],
        ],
      },
    ]);
  });

  test('leave out a sheet that is not cast', async () => {
    const { roster } = setup({
      seat_characters: ok([{ character_id: MULA, campaign_seats: { user_id: null } }]),
    });
    expect((await roster.castOf(CAMPAIGN, [ALDARA, MULA])).map((c) => c.characterId)).toStrictEqual(
      [MULA],
    );
  });

  test('leave out a sheet that can no longer be read', async () => {
    const broken = { ...sheet(ALDARA, 'Aldara'), data: { name: 3 } };
    const { roster } = setup({ characters: ok([broken, sheet(MULA, 'Mula')]) });
    expect((await roster.castOf(CAMPAIGN, [ALDARA, MULA])).map((c) => c.characterId)).toStrictEqual(
      [MULA],
    );
  });

  test.each([
    ['a campaign that is not there', { campaigns: ok(null) }, undefined],
    ['a profile this server does not know', { campaigns: ok({ profile_id: 'house' }) }, undefined],
    ['a profile with no traits policy', {}, (): null => null],
  ])('are none for %s', async (_, over, traitsOf) => {
    const { roster } = setup(over, traitsOf);
    expect(await roster.castOf(CAMPAIGN, [ALDARA])).toStrictEqual([]);
  });

  test.each(['campaigns', 'seat_characters', 'characters'] as const)(
    'a lookup of %s that fails stops the placing',
    async (table) => {
      const { roster } = setup({ [table]: { data: null, error: { code: 'XX000' } } });
      await expect(roster.castOf(CAMPAIGN, [ALDARA])).rejects.toThrow('cast lookup failed');
    },
  );
  test.each(['seat_characters', 'characters'] as const)(
    'an error from %s stops the placing even with rows beside it, and so does no answer at all',
    async (table) => {
      const rows = ok([]).data;
      const { roster: errored } = setup({ [table]: { data: rows, error: { code: 'XX000' } } });
      await expect(errored.castOf(CAMPAIGN, [ALDARA])).rejects.toThrow('cast lookup failed');
      const { roster: silent } = setup({ [table]: { data: null, error: null } });
      await expect(silent.castOf(CAMPAIGN, [ALDARA])).rejects.toThrow('cast lookup failed');
    },
  );
});
