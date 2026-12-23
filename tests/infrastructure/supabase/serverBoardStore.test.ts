import { describe, expect, test } from 'vitest';
import { encodeFog } from '../../../src/application/board/fogCodec';
import {
  MAP_SCHEMA_VERSION,
  packMap,
  schemaVersionOf,
} from '../../../src/application/board/mapCodec';
import { emptyFog, fogFromBytes } from '../../../src/domain/board/fog/FogMemory';
import type { ServerBoardCreatorApi } from '../../../src/infrastructure/supabase/serverBoardCreator';
import { createServerBoardCreator } from '../../../src/infrastructure/supabase/serverBoardCreator';
import {
  type BoardRow,
  createServerBoardStore,
  type ServerBoardApi,
} from '../../../src/infrastructure/supabase/serverBoardStore';
import type { ServerCampaignAccessApi } from '../../../src/infrastructure/supabase/serverCampaignAccess';
import {
  createServerProfiles,
  createServerRoles,
  createServerSeatHolders,
} from '../../../src/infrastructure/supabase/serverCampaignAccess';
import type { ServerCampaignBoardsApi } from '../../../src/infrastructure/supabase/serverCampaignBoards';
import {
  createServerBoardActivator,
  createServerBoardSources,
  createServerPartyLocator,
} from '../../../src/infrastructure/supabase/serverCampaignBoards';
import type { ServerWalkApi } from '../../../src/infrastructure/supabase/serverWalkStore';
import { createServerWalkStore } from '../../../src/infrastructure/supabase/serverWalkStore';
import {
  type StoredTokenRow,
  type TokenRow,
  toToken,
  toTokenRow,
} from '../../../src/infrastructure/supabase/tokenRow';
import type { Sight } from '../../../src/server/board/ports';
import { openMap, withEdge } from '../../domain/board/moveFixtures';

const BOARD = 'b0000000-0000-4000-8000-000000000001';
type Error = { code?: string | undefined } | null;

const secretMap = withEdge(
  openMap(6, 5),
  { x: 1, y: 1 },
  { x: 2, y: 1 },
  { kind: 'secretDoor', state: 'locked' },
);

const ROW: BoardRow = {
  id: BOARD,
  campaign_id: 'c1',
  version: 4,
  schema_version: 3,
  background_asset_id: null,
  board_secrets: { data: JSON.parse(JSON.stringify(packMap(secretMap))) },
  campaigns: { profile_id: 'srd-5.2', active_board_id: BOARD },
};

const SIGHT: Sight = {
  explored: fogFromBytes(8, 1, Uint8Array.of(5)) as NonNullable<ReturnType<typeof fogFromBytes>>,
  seen: ['f1', 'f2'],
};

const TOKEN: TokenRow = {
  id: 't1',
  side: 'foe',
  owner_id: null,
  character_id: 'ch1',
  x: 3,
  y: 2,
  size: 2,
  category: 'large',
  label: 'Ogro',
  ambient_script: null,
  monster_id: 'ogre',
  speed_feet: 40,
  darkvision_feet: 0,
  light: { brightFeet: 10 },
  visible_to_party: true,
  hidden: false,
  hp_current: 12,
  hp_max: 30,
  bars: [{ name: 'Rabia', current: 2, max: 3, extra: 1, shown: false }, null, null],
  border_color: '#a1b2c3',
  notice_dc: 12,
  conditions: ['prone'],
  exhaustion: 2,
  death_successes: 1,
  death_failures: 2,
  stable: true,
};

type Replies = {
  board?: { data: BoardRow | null; error: Error };
  tokens?: { data: StoredTokenRow[] | null; error: Error };
  fog?: { data: { explored: string } | null; error: Error };
  member?: { data: { role: string } | null; error: Error };
  campaign?: { data: { profile_id: string } | null; error: Error };
  seats?: { data: { id: string }[] | null; error: Error };
  marks?: { data: unknown; error: Error };
  walks?: { data: unknown; error: Error };
  rpc?: { data: unknown; error: Error };
};

function fakeApi(replies: Replies) {
  const calls: unknown[][] = [];
  const reply = (key: keyof Replies) => async () =>
    replies[key] ?? { data: null, error: { code: 'XX000' } };
  const chain = (key: keyof Replies, terminal: 'maybeSingle' | 'eq') => {
    const query: Record<string, unknown> = {
      select: (...args: unknown[]) => {
        calls.push(['select', ...args]);
        return query;
      },
      eq: (...args: unknown[]) => {
        calls.push(['eq', ...args]);
        return terminal === 'eq' && args[0] === 'board_id' ? reply(key)() : query;
      },
      limit: (...args: unknown[]) => {
        calls.push(['limit', ...args]);
        return reply(key)();
      },
      maybeSingle: reply(key),
    };
    return query;
  };
  const api = {
    from(table: string) {
      calls.push(['from', table]);
      if (table === 'boards') return chain('board', 'maybeSingle');
      if (table === 'tokens') return chain('tokens', 'eq');
      if (table === 'fog') return chain('fog', 'maybeSingle');
      if (table === 'board_secret_marks') return chain('marks', 'eq');
      if (table === 'token_walks') return chain('walks', 'eq');
      if (table === 'campaign_seats') return chain('seats', 'maybeSingle');
      if (table === 'campaigns') return chain('campaign', 'maybeSingle');
      return chain('member', 'maybeSingle');
    },
    rpc: async (fn: string, args: unknown) => {
      calls.push(['rpc', fn, args]);
      return replies.rpc ?? { data: null, error: { code: 'XX000' } };
    },
  } as unknown as ServerBoardApi &
    ServerCampaignAccessApi &
    ServerCampaignBoardsApi &
    ServerBoardCreatorApi &
    ServerWalkApi;
  return { api, calls };
}

const loaded = (extra: Replies = {}) =>
  fakeApi({
    board: { data: ROW, error: null },
    tokens: { data: [TOKEN], error: null },
    ...extra,
  });

describe('load', () => {
  test('reads the board with its real map, its tokens and the profile of its campaign', async () => {
    const { api, calls } = loaded({
      tokens: { data: [{ ...TOKEN, characters: { portrait_asset_id: 'asset-9' } }], error: null },
    });
    const board = await createServerBoardStore(api).load(BOARD);
    expect(board).toMatchObject({ id: BOARD, campaignId: 'c1', profileId: 'srd-5.2', version: 4 });
    expect(board?.active).toBe(true);
    expect(board?.map.edges.vertical.some((edge) => edge.kind === 'secretDoor')).toBe(true);
    expect(board?.map.tokens).toStrictEqual([]);
    expect(board?.map.background).toBeNull();
    expect(board?.tokens).toStrictEqual([
      {
        id: 't1',
        side: 'foe',
        ownerId: null,
        characterId: 'ch1',
        x: 3,
        y: 2,
        size: 2,
        category: 'large',
        label: 'Ogro',
        ambientScript: null,
        monsterId: 'ogre',
        speedFeet: 40,
        darkvisionFeet: 0,
        light: { brightFeet: 10 },
        visibleToParty: true,
        hidden: false,
        hpCurrent: 12,
        hpMax: 30,
        hpState: null,
        bars: [{ name: 'Rabia', current: 2, max: 3, extra: 1, shown: false }, null, null],
        borderColor: '#a1b2c3',
        noticeDc: 12,
        conditions: ['prone'],
        exhaustion: 2,
        deathSaves: { successes: 1, failures: 2, stable: true },
        portraitAssetId: 'asset-9',
        defaultPortrait: 'creature:ogre',
        copyOf: null,
        cover: null,
      },
    ]);
    expect(calls).toContainEqual([
      'select',
      'id, campaign_id, version, schema_version, background_asset_id, board_secrets(data), campaigns!boards_campaign_id_fkey(profile_id, active_board_id)',
    ]);
    expect(calls).toContainEqual(['eq', 'id', BOARD]);
    expect(calls).toContainEqual(['eq', 'board_id', BOARD]);
    expect(calls).toContainEqual(['from', 'tokens']);
    expect(calls).toContainEqual([
      'select',
      '*, token_secrets!token_secrets_token_id_fkey(*), characters!tokens_character_id_fkey(portrait_asset_id, species_id:data->>speciesId, gender:data->>grammaticalGender, class_id:data->classes->0->>classId)',
    ]);
  });

  test('reads which token a token is a copy of from its secret, and none for one without', async () => {
    const { api } = loaded({
      tokens: {
        data: [
          TOKEN,
          {
            ...TOKEN,
            id: 't2',
            token_secrets: { copy_of: 't1', real_label: null, real_side: null },
          },
        ],
        error: null,
      },
    });
    const board = await createServerBoardStore(api).load(BOARD);
    expect(board?.tokens.map((token) => token.copyOf)).toStrictEqual([null, 't1']);
  });

  test('reads whether the grid of the map is shown, which it is when the data says nothing', async () => {
    const hidden = { ...secretMap, gridShown: false };
    const { api } = fakeApi({
      board: {
        data: { ...ROW, board_secrets: { data: JSON.parse(JSON.stringify(packMap(hidden))) } },
        error: null,
      },
      tokens: { data: [], error: null },
    });
    expect((await createServerBoardStore(api).load(BOARD))?.map.gridShown).toBe(false);
    expect((await createServerBoardStore(loaded().api).load(BOARD))?.map.gridShown).toBe(true);
  });

  test('reads whether the walls of the map are shown, which they are when the data says nothing', async () => {
    const hidden = { ...secretMap, wallsShown: false };
    const { api } = fakeApi({
      board: {
        data: { ...ROW, board_secrets: { data: JSON.parse(JSON.stringify(packMap(hidden))) } },
        error: null,
      },
      tokens: { data: [], error: null },
    });
    expect((await createServerBoardStore(api).load(BOARD))?.map.wallsShown).toBe(false);
    expect((await createServerBoardStore(loaded().api).load(BOARD))?.map.wallsShown).toBe(true);
  });

  test('reads the diagonal walls of the map, which are none when the data says nothing', async () => {
    const diagonals = secretMap.diagonals.map((_, index) => (index === 3 ? 'slash' : 'none'));
    const crossed = { ...secretMap, diagonals };
    const { api } = fakeApi({
      board: {
        data: { ...ROW, board_secrets: { data: JSON.parse(JSON.stringify(packMap(crossed))) } },
        error: null,
      },
      tokens: { data: [], error: null },
    });
    expect((await createServerBoardStore(api).load(BOARD))?.map.diagonals).toStrictEqual(diagonals);
    expect((await createServerBoardStore(loaded().api).load(BOARD))?.map.diagonals).toStrictEqual(
      secretMap.diagonals,
    );
  });

  test('reads the props of the map, which it has none of when the data says nothing', async () => {
    const props = [{ id: 'p1', propId: 'chair', x: 1, y: 1, rotation: 0 as const }];
    const furnished = { ...secretMap, props };
    const { api } = fakeApi({
      board: {
        data: { ...ROW, board_secrets: { data: JSON.parse(JSON.stringify(packMap(furnished))) } },
        error: null,
      },
      tokens: { data: [], error: null },
    });
    expect((await createServerBoardStore(api).load(BOARD))?.map.props).toStrictEqual(props);
    expect((await createServerBoardStore(loaded().api).load(BOARD))?.map).not.toHaveProperty(
      'props',
    );
  });

  test('puts the background of the board on the map', async () => {
    const { api } = fakeApi({
      board: { data: { ...ROW, background_asset_id: 'asset1' }, error: null },
      tokens: { data: [], error: null },
    });
    expect((await createServerBoardStore(api).load(BOARD))?.map.background).toStrictEqual({
      assetId: 'asset1',
    });
  });

  test('is null when there is no such board', async () => {
    const { api } = fakeApi({ board: { data: null, error: null } });
    expect(await createServerBoardStore(api).load(BOARD)).toBeNull();
  });

  test.each([
    ['a lookup error', { board: { data: null, error: { code: '42P01' } } }],
    ['a tokens error', { tokens: { data: null, error: { code: '42P01' } } }],
    ['no tokens answer', { tokens: { data: null, error: null } }],
    ['no campaign', { board: { data: { ...ROW, campaigns: null }, error: null } }],
    ['no secrets', { board: { data: { ...ROW, board_secrets: null }, error: null } }],
    [
      'secrets that do not read',
      { board: { data: { ...ROW, board_secrets: { data: { width: 1 } } }, error: null } },
    ],
    [
      'a schema that is not known',
      { board: { data: { ...ROW, schema_version: 99 }, error: null } },
    ],
  ] as [string, Replies][])('fails on %s, without a detail', async (_, replies) => {
    const { api } = loaded(replies);
    await expect(createServerBoardStore(api).load(BOARD)).rejects.toThrow(
      /^board (lookup failed|map unreadable)$/,
    );
  });
});

describe('active', () => {
  test.each([
    [BOARD, true],
    ['other', false],
    [null, false],
  ])('a board is active when the campaign plays on %s: %s', async (playing, active) => {
    const { api } = loaded({
      board: {
        data: { ...ROW, campaigns: { profile_id: 'srd-5.2', active_board_id: playing } },
        error: null,
      },
    });
    expect((await createServerBoardStore(api).load(BOARD))?.active).toBe(active);
  });
});

describe('readFog', () => {
  const read = (explored: {
    data: { explored: string } | null;
    error: Error | { code: string } | null;
  }) => createServerBoardStore(fakeApi({ fog: explored as never }).api).readFog(BOARD, 8, 1);

  test('is the memory of the party when it reads', async () => {
    expect(
      await read({ data: { explored: encodeFog(SIGHT.explored) }, error: null }),
    ).toStrictEqual(SIGHT.explored);
  });

  test('is empty when there is no row at all', async () => {
    expect(await read({ data: null, error: null })).toStrictEqual(emptyFog(8, 1));
  });

  test('is unreadable when a row is stored and cannot be read for that size', async () => {
    expect(await read({ data: { explored: 'not base64!' }, error: null })).toBe('unreadable');
    expect(await read({ data: { explored: encodeFog(emptyFog(20, 20)) }, error: null })).toBe(
      'unreadable',
    );
  });

  test('fails without a detail when the lookup does', async () => {
    await expect(read({ data: null, error: { code: 'XX000' } })).rejects.toThrow(
      'fog lookup failed',
    );
  });
});

describe('loadFog', () => {
  const fog = (explored: { data: { explored: string } | null; error: Error }) => {
    const { api, calls } = fakeApi({ fog: explored });
    return { store: createServerBoardStore(api), calls };
  };

  test('reads the memory of the party group of the board', async () => {
    const { store, calls } = fog({ data: { explored: encodeFog(SIGHT.explored) }, error: null });
    expect(await store.loadFog(BOARD, 8, 1)).toStrictEqual(SIGHT.explored);
    expect(calls).toStrictEqual([
      ['from', 'fog'],
      ['select', 'explored'],
      ['eq', 'board_id', BOARD],
      ['eq', 'group_key', 'party'],
    ]);
  });

  test('is empty when nothing is stored', async () => {
    const { store } = fog({ data: null, error: null });
    expect(await store.loadFog(BOARD, 8, 1)).toStrictEqual(emptyFog(8, 1));
  });

  test('is empty when what is stored is for a map of another size', async () => {
    const { store } = fog({ data: { explored: encodeFog(SIGHT.explored) }, error: null });
    expect(await store.loadFog(BOARD, 20, 20)).toStrictEqual(emptyFog(20, 20));
  });

  test('fails without a detail when the lookup does', async () => {
    const { store } = fog({ data: null, error: { code: 'XX000' } });
    await expect(store.loadFog(BOARD, 8, 1)).rejects.toThrow('fog lookup failed');
  });
});

describe('moveToken', () => {
  test('applies the move through the database function and answers the new version', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 5, error: null } });
    expect(
      await createServerBoardStore(api).moveToken(BOARD, 't1', { x: 3, y: 4 }, 4, SIGHT),
    ).toStrictEqual({
      ok: true,
      version: 5,
    });
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_apply_move',
        {
          p_board_id: BOARD,
          p_token_id: 't1',
          p_x: 3,
          p_y: 4,
          p_version: 4,
          p_explored: 'BQ==',
          p_seen: ['f1', 'f2'],
        },
      ],
    ]);
  });

  test('takes the feet of the turn in the same call when it is given one', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 5, error: null } });
    const spend = { combatId: 'c1', round: 2, position: 3, feet: 15 };
    await createServerBoardStore(api).moveToken(BOARD, 't1', { x: 3, y: 4 }, 4, SIGHT, spend);
    expect(calls[0]?.[2]).toStrictEqual({
      p_board_id: BOARD,
      p_token_id: 't1',
      p_x: 3,
      p_y: 4,
      p_version: 4,
      p_explored: 'BQ==',
      p_seen: ['f1', 'f2'],
      p_combat: 'c1',
      p_round: 2,
      p_position: 3,
      p_feet: 15,
    });
  });

  test('writes what the token noticed with the move, in one call, when it is given marks', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 5, error: null } });
    const marks = [
      { zoneId: 'losa', score: 12, dc: 15 },
      { zoneId: 'puerta', score: 17, dc: 15 },
    ];
    const spend = { combatId: 'c1', round: 2, position: 3, feet: 15 };
    expect(
      await createServerBoardStore(api).moveToken(
        BOARD,
        't1',
        { x: 3, y: 4 },
        4,
        SIGHT,
        undefined,
        marks,
      ),
    ).toStrictEqual({ ok: true, version: 5 });
    await createServerBoardStore(api).moveToken(BOARD, 't1', { x: 3, y: 4 }, 4, SIGHT, spend, []);
    const args = {
      p_board_id: BOARD,
      p_token_id: 't1',
      p_x: 3,
      p_y: 4,
      p_version: 4,
      p_explored: 'BQ==',
      p_seen: ['f1', 'f2'],
    };
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_move_noticing',
        {
          ...args,
          p_marks: [
            { zone_id: 'losa', score: 12, dc: 15 },
            { zone_id: 'puerta', score: 17, dc: 15 },
          ],
        },
      ],
      [
        'rpc',
        'board_move_noticing',
        { ...args, p_combat: 'c1', p_round: 2, p_position: 3, p_feet: 15, p_marks: [] },
      ],
    ]);
  });

  test('writes the packed map with the move when the token found doors, and only then', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 6, error: null } });
    const shown = openMap(6, 5);
    const painted = {
      ...secretMap,
      floor: secretMap.floor.map((_, i) => (i === 0 ? 'lava' : null)) as typeof secretMap.floor,
    };
    const store = createServerBoardStore(api);
    expect(
      await store.moveToken(BOARD, 't1', { x: 3, y: 4 }, 4, SIGHT, undefined, [], {
        whole: secretMap,
        shown,
      }),
    ).toStrictEqual({ ok: true, version: 6 });
    await store.moveToken(BOARD, 't1', { x: 3, y: 4 }, 4, SIGHT, undefined, [], {
      whole: painted,
      shown,
    });
    await store.moveToken(BOARD, 't1', { x: 3, y: 4 }, 4, SIGHT, undefined, []);
    expect(calls[0]?.[2]).toMatchObject({
      p_marks: [],
      p_snapshot: packMap(shown),
      p_secret: packMap(secretMap),
      p_schema_version: 3,
    });
    expect(calls[1]?.[2]).toMatchObject({ p_schema_version: 4 });
    expect(calls[2]?.[2]).not.toHaveProperty('p_snapshot');
    expect(calls[2]?.[2]).not.toHaveProperty('p_secret');
    expect(calls[2]?.[2]).not.toHaveProperty('p_schema_version');
  });

  test('maps the errors of a move with marks as those of a move without them', async () => {
    const { api } = fakeApi({ rpc: { data: null, error: { code: '40001' } } });
    expect(
      await createServerBoardStore(api).moveToken(
        BOARD,
        't1',
        { x: 0, y: 0 },
        1,
        SIGHT,
        undefined,
        [],
      ),
    ).toStrictEqual({ ok: false, error: 'stale' });
  });

  test('sends the marks and the doors the walk found to the function of the attacks too, and nothing of them when there are none', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 8, error: null } });
    const attack = { requestKey: 'k1', tokens: [], sheets: [], spent: [], events: [], fell: false };
    const spend = { combatId: 'c1', round: 2, position: 3, feet: 5, attack };
    const shown = openMap(6, 5);
    const store = createServerBoardStore(api);
    await store.moveToken(
      BOARD,
      't1',
      { x: 3, y: 4 },
      4,
      SIGHT,
      spend,
      [{ zoneId: 'losa', score: 12, dc: 10 }],
      { whole: secretMap, shown },
    );
    await store.moveToken(BOARD, 't1', { x: 3, y: 4 }, 4, SIGHT, spend, []);
    await store.moveToken(BOARD, 't1', { x: 3, y: 4 }, 4, SIGHT, spend);
    expect(calls[0]?.[1]).toBe('board_move_attacked');
    expect(calls[0]?.[2]).toMatchObject({
      p_marks: [{ zone_id: 'losa', score: 12, dc: 10 }],
      p_snapshot: packMap(shown),
      p_secret: packMap(secretMap),
      p_schema_version: 3,
    });
    expect(calls[1]?.[2]).toMatchObject({ p_marks: [] });
    expect(calls[1]?.[2]).not.toHaveProperty('p_snapshot');
    expect(calls[2]?.[2]).not.toHaveProperty('p_marks');
    expect(calls[2]?.[2]).not.toHaveProperty('p_secret');
    expect(calls[2]?.[2]).not.toHaveProperty('p_schema_version');
  });

  test('writes the attacks it provoked with the move, by their own database function, when it is given them', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 7, error: null } });
    const attack = {
      requestKey: 'k1',
      tokens: [{ id: 't1', hpCurrent: 3 }],
      sheets: [{ characterId: 'ch1', current: 3, temporary: 0 }],
      spent: [{ tokenId: 'g1', reactionUsed: true }],
      events: [
        {
          actor: { kind: 'person' as const, userId: 'u1' },
          kind: 'combat_roll' as const,
          visibility: 'all' as const,
          body: { what: 'attack' },
        },
      ],
      fell: true,
    };
    const spend = { combatId: 'c1', round: 2, position: 3, feet: 5, attack };
    expect(
      await createServerBoardStore(api).moveToken(BOARD, 't1', { x: 3, y: 4 }, 4, SIGHT, spend),
    ).toStrictEqual({ ok: true, version: 7 });
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_move_attacked',
        {
          p_board_id: BOARD,
          p_token_id: 't1',
          p_x: 3,
          p_y: 4,
          p_version: 4,
          p_explored: 'BQ==',
          p_seen: ['f1', 'f2'],
          p_combat: 'c1',
          p_round: 2,
          p_position: 3,
          p_feet: 5,
          p_request_key: 'k1',
          p_tokens: [{ id: 't1', hp_current: 3 }],
          p_sheets: [{ character_id: 'ch1', current: 3, temporary: 0 }],
          p_spent: [{ token_id: 'g1', reaction_used: true }],
          p_events: [
            {
              actor_kind: 'person',
              actor_user_id: 'u1',
              actor_seat_id: null,
              kind: 'combat_roll',
              visibility: 'all',
              audience_user_id: null,
              body: { what: 'attack' },
            },
          ],
          p_fell: true,
        },
      ],
    ]);
  });

  test.each([
    ['40001', 'stale'],
    ['P0002', 'not_found'],
    ['55000', 'turn_moved'],
    ['XX000', 'unavailable'],
    [undefined, 'unavailable'],
  ] as const)('the error %s is %s', async (code, error) => {
    const { api } = fakeApi({ rpc: { data: null, error: { code } } });
    expect(
      await createServerBoardStore(api).moveToken(BOARD, 't1', { x: 0, y: 0 }, 1, SIGHT),
    ).toStrictEqual({
      ok: false,
      error,
    });
  });

  test('an answer that is no version is unavailable', async () => {
    const { api } = fakeApi({ rpc: { data: 'x', error: null } });
    expect(
      await createServerBoardStore(api).moveToken(BOARD, 't1', { x: 0, y: 0 }, 1, SIGHT),
    ).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('moveToken with what a walk does to the zones it goes into', () => {
  const args = {
    p_board_id: BOARD,
    p_token_id: 't1',
    p_x: 3,
    p_y: 4,
    p_version: 4,
    p_explored: 'BQ==',
    p_seen: ['f1', 'f2'],
  };
  const trap = {
    zoneId: 'losa',
    count: 1,
    rearms: false,
    effectKey: 'e',
    lineKey: 'l',
    lines: [{ actor: { kind: 'ai_gm' as const }, text: 'Aldara activa una trampa: Losa.' }],
  };

  test('writes the zones stepped on with no mark, and the trap that went off, through the noticing function', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 6, error: null } });
    const store = createServerBoardStore(api);
    await store.moveToken(BOARD, 't1', { x: 3, y: 4 }, 4, SIGHT, undefined, undefined, undefined, {
      steps: ['aviso'],
      trap,
    });
    await store.moveToken(BOARD, 't1', { x: 3, y: 4 }, 4, SIGHT, undefined, undefined, undefined, {
      steps: [],
      trap: null,
    });
    expect(calls[0]).toStrictEqual([
      'rpc',
      'board_move_noticing',
      {
        ...args,
        p_marks: [],
        p_steps: ['aviso'],
        p_trap: {
          zone_id: 'losa',
          count: 1,
          rearms: false,
          effect_key: 'e',
          line_key: 'l',
          events: [
            {
              actor_kind: 'ai_gm',
              actor_user_id: null,
              actor_seat_id: null,
              kind: 'narration',
              visibility: 'all',
              body: { text: 'Aldara activa una trampa: Losa.' },
            },
          ],
        },
      },
    ]);
    expect(calls[1]?.[2]).toStrictEqual({ ...args, p_marks: [], p_steps: [] });
  });

  test('keeps the marks it is given beside the steps', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 6, error: null } });
    await createServerBoardStore(api).moveToken(
      BOARD,
      't1',
      { x: 3, y: 4 },
      4,
      SIGHT,
      undefined,
      [{ zoneId: 'losa', score: 12, dc: 15 }],
      undefined,
      { steps: [], trap: null },
    );
    expect(calls[0]?.[2]).toMatchObject({
      p_marks: [{ zone_id: 'losa', score: 12, dc: 15 }],
      p_steps: [],
    });
  });

  test('goes through the attacked function when the walk was attacked, with the trap in the same write', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 7, error: null } });
    const attack = { requestKey: 'k1', tokens: [], sheets: [], spent: [], events: [], fell: false };
    const spend = { combatId: 'c1', round: 2, position: 3, feet: 5, attack };
    await createServerBoardStore(api).moveToken(
      BOARD,
      't1',
      { x: 3, y: 4 },
      4,
      SIGHT,
      spend,
      undefined,
      undefined,
      { steps: ['aviso'], trap },
    );
    expect(calls[0]?.[1]).toBe('board_move_attacked');
    expect(calls[0]?.[2]).toMatchObject({ p_steps: ['aviso'], p_trap: { zone_id: 'losa' } });
    expect(calls[0]?.[2]).toMatchObject({ p_marks: [] });
  });
});

describe('marksOf', () => {
  test('reads what the tokens of the board noticed, as the board names it', async () => {
    const { api, calls } = fakeApi({
      marks: {
        data: [
          { zone_id: 'losa', token_id: 't1', score: 12, dc: 15, found: false, cells: null },
          { zone_id: 'lobo', token_id: 't2', score: 17, dc: 15, found: true, cells: [3, 4] },
        ],
        error: null,
      },
    });
    expect(await createServerBoardStore(api).marksOf(BOARD)).toStrictEqual([
      { zoneId: 'losa', tokenId: 't1', score: 12, dc: 15, found: false },
      { zoneId: 'lobo', tokenId: 't2', score: 17, dc: 15, found: true, cells: [3, 4] },
    ]);
    expect(calls).toStrictEqual([
      ['from', 'board_secret_marks'],
      ['select', 'zone_id, token_id, score, dc, found, cells'],
      ['eq', 'board_id', BOARD],
    ]);
  });

  test('leaves out the zones somebody stepped on, which have no score', async () => {
    const { api } = fakeApi({
      marks: {
        data: [
          { zone_id: 'aviso', token_id: 't1', score: null, dc: null, found: false },
          { zone_id: 'sin-nota', token_id: 't1', score: null, dc: 15, found: false },
          { zone_id: 'sin-dificultad', token_id: 't1', score: 12, dc: null, found: false },
          { zone_id: 'losa', token_id: 't1', score: 12, dc: 15, found: null },
        ],
        error: null,
      },
    });
    expect(await createServerBoardStore(api).marksOf(BOARD)).toStrictEqual([
      { zoneId: 'losa', tokenId: 't1', score: 12, dc: 15, found: false },
    ]);
  });

  test.each([
    { data: null, error: { code: 'XX000' } },
    { data: null, error: null },
    { data: [], error: { code: 'XX000' } },
  ])('fails when the read does: %j', async (marks) => {
    const { api } = fakeApi({ marks });
    await expect(createServerBoardStore(api).marksOf(BOARD)).rejects.toThrow('marks lookup failed');
  });
});

describe('the walks', () => {
  test('reads where each wanderer was put and where its walk left it', async () => {
    const { api, calls } = fakeApi({
      walks: {
        data: [
          {
            token_id: 't1',
            home_x: 3,
            home_y: 4,
            last_x: 5,
            last_y: 6,
            route: [
              { x: 1, y: 2 },
              { x: 3, y: 2 },
            ],
            leg: 1,
          },
        ],
        error: null,
      },
    });
    expect(await createServerWalkStore(api).memories(BOARD)).toStrictEqual([
      {
        tokenId: 't1',
        home: { x: 3, y: 4 },
        last: { x: 5, y: 6 },
        route: [
          { x: 1, y: 2 },
          { x: 3, y: 2 },
        ],
        leg: 1,
      },
    ]);
    expect(calls).toStrictEqual([
      ['from', 'token_walks'],
      ['select', 'token_id, home_x, home_y, last_x, last_y, route, leg'],
      ['eq', 'board_id', BOARD],
    ]);
  });

  test.each([
    ['none', null],
    ['one that is no list', { x: 1, y: 2 }],
    ['a cell that is no cell', [{ x: 1 }]],
    ['a cell with a number that is not whole', [{ x: 1.5, y: 2 }]],
  ])('reads a route that is %s as no route', async (_, route) => {
    const { api } = fakeApi({
      walks: {
        data: [{ token_id: 't1', home_x: 3, home_y: 4, last_x: 5, last_y: 6, route, leg: 0 }],
        error: null,
      },
    });
    expect((await createServerWalkStore(api).memories(BOARD))[0]?.route).toBeNull();
  });

  test.each([
    { data: null, error: { code: 'XX000' } },
    { data: null, error: null },
    { data: [], error: { code: 'XX000' } },
  ])('fails when the read does: %j', async (walks) => {
    const { api } = fakeApi({ walks });
    await expect(createServerWalkStore(api).memories(BOARD)).rejects.toThrow('walks lookup failed');
  });

  const walk = {
    moves: [{ tokenId: 't1', to: { x: 5, y: 6 } }],
    places: [{ tokenId: 't1', home: { x: 3, y: 4 }, last: { x: 5, y: 6 }, leg: 2 }],
  };
  const apply = async (rpc: { data: unknown; error: Error }, again = false) => {
    const { api, calls } = fakeApi({ rpc });
    return { result: await createServerWalkStore(api).apply(BOARD, 4, walk, SIGHT, again), calls };
  };

  test('writes the walk and what the party sees through one database function', async () => {
    const { result, calls } = await apply({ data: 5, error: null });
    expect(result).toStrictEqual({ ok: true, version: 5 });
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_apply_walks',
        {
          p_board_id: BOARD,
          p_version: 4,
          p_moves: [{ id: 't1', x: 5, y: 6 }],
          p_places: [{ id: 't1', home_x: 3, home_y: 4, last_x: 5, last_y: 6, leg: 2 }],
          p_explored: 'BQ==',
          p_seen: ['f1', 'f2'],
        },
      ],
    ]);
  });

  describe('setting a route', () => {
    const set = async (
      route: readonly { x: number; y: number }[] | null,
      rpc: { data: unknown; error: unknown },
    ) => {
      const { api, calls } = fakeApi({ rpc: rpc as never });
      return { result: await createServerWalkStore(api).setRoute(BOARD, 't1', route), calls };
    };

    test('sends the cells, and only the cells, through one database function', async () => {
      const { result, calls } = await set([{ x: 1, y: 2, junk: 3 } as never], {
        data: null,
        error: null,
      });
      expect(result).toStrictEqual({ ok: true });
      expect(calls).toStrictEqual([
        [
          'rpc',
          'board_set_route',
          { p_board_id: BOARD, p_token_id: 't1', p_route: [{ x: 1, y: 2 }] },
        ],
      ]);
    });

    test('sends null to take the route away', async () => {
      const { result, calls } = await set(null, { data: null, error: null });
      expect(result).toStrictEqual({ ok: true });
      expect(calls[0]).toStrictEqual([
        'rpc',
        'board_set_route',
        { p_board_id: BOARD, p_token_id: 't1', p_route: null },
      ]);
    });

    test.each([
      ['P0002', 'not_found'],
      ['22023', 'unavailable'],
      [undefined, 'unavailable'],
    ] as const)('the error %s is %s', async (code, error) => {
      expect((await set([], { data: null, error: { code } })).result).toStrictEqual({
        ok: false,
        error,
      });
    });
  });

  test('a press of the game master calls the function that clears the mark of the round first', async () => {
    const { result, calls } = await apply({ data: 5, error: null }, true);
    expect(result).toStrictEqual({ ok: true, version: 5 });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.slice(0, 2)).toStrictEqual(['rpc', 'board_apply_walks_again']);
  });

  test.each([
    ['40001', 'stale'],
    ['P0002', 'not_found'],
    ['XX000', 'unavailable'],
    [undefined, 'unavailable'],
  ] as const)('the error %s is %s', async (code, error) => {
    expect((await apply({ data: null, error: { code } })).result).toStrictEqual({
      ok: false,
      error,
    });
  });

  test('an answer that is no version is unavailable', async () => {
    expect((await apply({ data: 'x', error: null })).result).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('placeTokens', () => {
  const place = async (rpc: { data: unknown; error: Error }) => {
    const { api, calls } = fakeApi({ rpc });
    const result = await createServerBoardStore(api).placeTokens(
      BOARD,
      [toToken(TOKEN), toToken({ ...TOKEN, id: 't2' })],
      4,
      SIGHT,
    );
    return { result, calls };
  };

  test('adds the tokens through one database function and answers the new version', async () => {
    const { result, calls } = await place({ data: 5, error: null });
    expect(result).toStrictEqual({ ok: true, version: 5 });
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_apply_place_many',
        {
          p_board_id: BOARD,
          p_version: 4,
          p_tokens: [
            { ...TOKEN, copy_of: null },
            { ...TOKEN, id: 't2', copy_of: null },
          ],
          p_explored: 'BQ==',
          p_seen: ['f1', 'f2'],
        },
      ],
    ]);
  });

  test('keeps the script of a background character', async () => {
    const guard = { ...TOKEN, side: 'ambient' as const, ambient_script: 'guardia-de-ronda' };
    const { api, calls } = fakeApi({ rpc: { data: 5, error: null } });
    await createServerBoardStore(api).placeTokens(BOARD, [toToken(guard)], 4, SIGHT);
    expect(calls[0]?.[2]).toMatchObject({ p_tokens: [guard] });
  });

  test.each([
    ['40001', 'stale'],
    ['P0002', 'not_found'],
    ['54000', 'limit'],
    ['XX000', 'unavailable'],
    [undefined, 'unavailable'],
  ] as const)('the error %s is %s', async (code, error) => {
    expect((await place({ data: null, error: { code } })).result).toStrictEqual({
      ok: false,
      error,
    });
  });

  test('an answer that is no version is unavailable', async () => {
    expect((await place({ data: 'x', error: null })).result).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('activate', () => {
  test('tells the database function which board the campaign plays on', async () => {
    const { api, calls } = fakeApi({ rpc: { data: null, error: null as never } });
    expect(await createServerBoardActivator(api).activate(BOARD)).toStrictEqual({ ok: true });
    expect(calls).toStrictEqual([['rpc', 'board_activate', { p_board_id: BOARD }]]);
  });

  test.each([
    ['P0002', 'not_found'],
    ['XX000', 'unavailable'],
    [undefined, 'unavailable'],
  ] as const)('the error %s is %s', async (code, error) => {
    const { api } = fakeApi({ rpc: { data: null, error: { code } } });
    expect(await createServerBoardActivator(api).activate(BOARD)).toStrictEqual({
      ok: false,
      error,
    });
  });
});

describe('removeToken', () => {
  const remove = async (
    rpc: { data: unknown; error: Error },
    whole = null as typeof secretMap | null,
  ) => {
    const { api, calls } = fakeApi({ rpc });
    const result = await createServerBoardStore(api).removeToken(BOARD, 't1', whole, 4, SIGHT);
    return { result, calls };
  };

  test('takes the token off through the database function, with no map when it carried no light', async () => {
    const { result, calls } = await remove({ data: 5, error: null });
    expect(result).toStrictEqual({ ok: true, version: 5 });
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_apply_remove',
        {
          p_board_id: BOARD,
          p_token_id: 't1',
          p_version: 4,
          p_secret: null,
          p_schema_version: 4,
          p_explored: 'BQ==',
          p_seen: ['f1', 'f2'],
        },
      ],
    ]);
  });

  test('sends the packed whole map when a light went with the token', async () => {
    const { calls } = await remove({ data: 5, error: null }, secretMap);
    expect(calls[0]?.[2]).toMatchObject({
      p_secret: packMap(secretMap),
      p_schema_version: 3,
    });
  });

  test.each([
    ['40001', 'stale'],
    ['P0002', 'not_found'],
    ['54000', 'unavailable'],
    ['XX000', 'unavailable'],
  ] as const)('the error %s is %s', async (code, error) => {
    expect((await remove({ data: null, error: { code } })).result).toStrictEqual({
      ok: false,
      error,
    });
  });

  test('an answer that is no version is unavailable', async () => {
    expect((await remove({ data: null, error: null })).result).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('what players read of a disguised token', () => {
  const readDisguised = () =>
    toToken({
      ...TOKEN,
      label: 'La posadera',
      side: 'neutral',
      token_secrets: { copy_of: null, real_label: 'Doppelganger', real_side: 'foe' },
    });

  test('is read as the truth with the cover apart: the row holds the cover', () => {
    expect(readDisguised()).toMatchObject({
      label: 'Doppelganger',
      side: 'foe',
      cover: { label: 'La posadera', side: 'neutral', portrait: null },
    });
  });

  test('is written as the cover alone, in the row that players read', () => {
    const disguised = readDisguised();
    expect(toTokenRow(disguised)).toMatchObject({ label: 'La posadera', side: 'neutral' });
    expect(JSON.stringify(toTokenRow(disguised))).not.toContain('Doppelganger');
  });

  test('a secret that holds no disguise leaves the token as it is', () => {
    const plain = toToken({
      ...TOKEN,
      token_secrets: { copy_of: 't0', real_label: null, real_side: null },
    });
    expect(plain).toMatchObject({ label: 'Ogro', side: 'foe', cover: null, copyOf: 't0' });
  });

  test('the cover goes to the database function with the truth apart, and a token with none clears it', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 5, error: null } });
    const store = createServerBoardStore(api);
    const disguised = readDisguised();
    await store.coverToken(BOARD, disguised, 4, SIGHT);
    await store.coverToken(BOARD, { ...disguised, cover: null }, 4, SIGHT);
    const cover = { label: 'Ana', side: 'foe', portrait: 'gente-anciana' } as const;
    await store.coverToken(BOARD, { ...disguised, cover }, 4, SIGHT);
    expect(calls.map((call) => call[1])).toStrictEqual(Array(3).fill('board_apply_cover'));
    expect(calls.map((call) => call[2])).toMatchObject([
      {
        p_label: 'La posadera',
        p_side: 'neutral',
        p_real_label: 'Doppelganger',
        p_real_side: 'foe',
        p_portrait: null,
      },
      {
        p_label: 'Doppelganger',
        p_side: 'foe',
        p_real_label: null,
        p_real_side: null,
        p_portrait: null,
      },
      { p_label: 'Ana', p_real_label: 'Doppelganger', p_portrait: 'gente-anciana' },
    ]);
  });

  test('a patch writes the cover to the label and the side that players read', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 5, error: null } });
    await createServerBoardStore(api).patchToken(
      BOARD,
      { ...readDisguised(), hidden: true },
      4,
      SIGHT,
    );
    expect(calls[0]?.[2]).toMatchObject({
      p_label: 'La posadera',
      p_side: 'neutral',
      p_hidden: true,
    });
    expect(JSON.stringify(calls)).not.toContain('Doppelganger');
  });

  test.each([
    ['40001', 'stale'],
    ['P0002', 'not_found'],
    ['XX000', 'unavailable'],
  ] as const)('the error %s of the cover is %s', async (code, error) => {
    const { api } = fakeApi({ rpc: { data: null, error: { code } } });
    expect(
      await createServerBoardStore(api).coverToken(BOARD, readDisguised(), 4, SIGHT),
    ).toStrictEqual({
      ok: false,
      error,
    });
  });
});

describe('removeTokens', () => {
  const remove = async (rpc: { data: unknown; error: Error }) => {
    const { api, calls } = fakeApi({ rpc });
    const result = await createServerBoardStore(api).removeTokens(BOARD, ['t1', 't2'], 4, SIGHT);
    return { result, calls };
  };

  test('takes them all off through one database function', async () => {
    const { result, calls } = await remove({ data: 5, error: null });
    expect(result).toStrictEqual({ ok: true, version: 5 });
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_apply_remove_many',
        {
          p_board_id: BOARD,
          p_version: 4,
          p_token_ids: ['t1', 't2'],
          p_explored: 'BQ==',
          p_seen: ['f1', 'f2'],
        },
      ],
    ]);
  });

  test('tells a stale version and an unknown token as they are', async () => {
    expect((await remove({ data: null, error: { code: '40001' } })).result).toStrictEqual({
      ok: false,
      error: 'stale',
    });
    expect((await remove({ data: null, error: { code: 'P0002' } })).result).toStrictEqual({
      ok: false,
      error: 'not_found',
    });
  });
});

describe('patchToken', () => {
  const patch = async (rpc: { data: unknown; error: Error }) => {
    const { api, calls } = fakeApi({ rpc });
    const token = {
      ...toToken(TOKEN),
      ownerId: 'u9',
      hidden: true,
      label: 'Troll',
      side: 'party' as const,
      conditions: ['blinded', 'prone'],
      exhaustion: 3,
    };
    const result = await createServerBoardStore(api).patchToken(BOARD, token, 4, SIGHT);
    return { result, calls };
  };

  test('writes the side, the flag, the label and the owner through the database function', async () => {
    const { result, calls } = await patch({ data: 5, error: null });
    expect(result).toStrictEqual({ ok: true, version: 5 });
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_apply_patch',
        {
          p_board_id: BOARD,
          p_token_id: 't1',
          p_side: 'party',
          p_hidden: true,
          p_label: 'Troll',
          p_owner_id: 'u9',
          p_version: 4,
          p_explored: 'BQ==',
          p_seen: ['f1', 'f2'],
          p_hp_current: 12,
          p_hp_max: 30,
          p_conditions: ['blinded', 'prone'],
          p_exhaustion: 3,
        },
      ],
    ]);
  });

  test.each([
    ['40001', 'stale'],
    ['P0002', 'not_found'],
    ['54000', 'unavailable'],
    ['XX000', 'unavailable'],
  ] as const)('the error %s is %s', async (code, error) => {
    expect((await patch({ data: null, error: { code } })).result).toStrictEqual({
      ok: false,
      error,
    });
  });

  test('an answer that is no version is unavailable', async () => {
    expect((await patch({ data: null, error: null })).result).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('setBars', () => {
  const bars = [null, { name: 'Magia', current: 2, max: 3, extra: 1, shown: true }, null];
  const set = async (rpc: { data: unknown; error: Error }) => {
    const { api, calls } = fakeApi({ rpc });
    const result = await createServerBoardStore(api).setBars(BOARD, 't1', bars, 4);
    return { result, calls };
  };

  test('writes the bars of the token through the database function, with the version it was judged against', async () => {
    const { result, calls } = await set({ data: 5, error: null });
    expect(result).toStrictEqual({ ok: true, version: 5 });
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_apply_bars',
        { p_board_id: BOARD, p_version: 4, p_token_id: 't1', p_bars: bars },
      ],
    ]);
  });

  test.each([
    ['40001', 'stale'],
    ['P0002', 'not_found'],
    ['XX000', 'unavailable'],
  ] as const)('the error %s is %s', async (code, error) => {
    expect((await set({ data: null, error: { code } })).result).toStrictEqual({
      ok: false,
      error,
    });
  });

  test('an answer that is no version is unavailable', async () => {
    expect((await set({ data: null, error: null })).result).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('setBorder', () => {
  const set = async (rpc: { data: unknown; error: Error }, color: string | null = '#12ab9f') => {
    const { api, calls } = fakeApi({ rpc });
    const result = await createServerBoardStore(api).setBorder(BOARD, 't1', color, 4);
    return { result, calls };
  };

  test('writes the colour through the database function, with the version it was judged against', async () => {
    const { result, calls } = await set({ data: 5, error: null });
    expect(result).toStrictEqual({ ok: true, version: 5 });
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_apply_border',
        { p_board_id: BOARD, p_version: 4, p_token_id: 't1', p_color: '#12ab9f' },
      ],
    ]);
  });

  test('takes it away with null', async () => {
    const { calls } = await set({ data: 5, error: null }, null);
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_apply_border',
        { p_board_id: BOARD, p_version: 4, p_token_id: 't1', p_color: null },
      ],
    ]);
  });

  test.each([
    ['40001', 'stale'],
    ['P0002', 'not_found'],
    ['XX000', 'unavailable'],
  ] as const)('the error %s is %s', async (code, error) => {
    expect((await set({ data: null, error: { code } })).result).toStrictEqual({
      ok: false,
      error,
    });
  });

  test('an answer that is no version is unavailable', async () => {
    expect((await set({ data: null, error: null })).result).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('setNoticeDc', () => {
  const set = async (rpc: { data: unknown; error: Error }, dc: number | null = 14) => {
    const { api, calls } = fakeApi({ rpc });
    const result = await createServerBoardStore(api).setNoticeDc(BOARD, 't1', dc, 4);
    return { result, calls };
  };

  test('writes the difficulty through the database function, with the version it was judged against', async () => {
    const { result, calls } = await set({ data: 5, error: null });
    expect(result).toStrictEqual({ ok: true, version: 5 });
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_apply_notice_dc',
        { p_board_id: BOARD, p_version: 4, p_token_id: 't1', p_dc: 14 },
      ],
    ]);
  });

  test('takes it away with null', async () => {
    const { calls } = await set({ data: 5, error: null }, null);
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_apply_notice_dc',
        { p_board_id: BOARD, p_version: 4, p_token_id: 't1', p_dc: null },
      ],
    ]);
  });

  test.each([
    ['40001', 'stale'],
    ['P0002', 'not_found'],
    ['XX000', 'unavailable'],
  ] as const)('the error %s is %s', async (code, error) => {
    expect((await set({ data: null, error: { code } })).result).toStrictEqual({
      ok: false,
      error,
    });
  });

  test('an answer that is no version is unavailable', async () => {
    expect((await set({ data: null, error: null })).result).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('saveFog', () => {
  test('writes the memory as the one the party keeps, with the version it was judged against', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 9, error: null } });
    const result = await createServerBoardStore(api).saveFog(BOARD, SIGHT.explored, 8);
    expect(result).toStrictEqual({ ok: true, version: 9 });
    expect(calls).toStrictEqual([
      ['rpc', 'board_apply_fog', { p_board_id: BOARD, p_version: 8, p_explored: 'BQ==' }],
    ]);
  });

  test('maps a stale version, a missing board and any other failure', async () => {
    const answer = async (error: { code?: string }) =>
      createServerBoardStore(fakeApi({ rpc: { data: null, error } }).api).saveFog(
        BOARD,
        SIGHT.explored,
        1,
      );
    expect(await answer({ code: '40001' })).toStrictEqual({ ok: false, error: 'stale' });
    expect(await answer({ code: 'P0002' })).toStrictEqual({ ok: false, error: 'not_found' });
    expect(await answer({})).toStrictEqual({ ok: false, error: 'unavailable' });
  });
});

describe('saveMap', () => {
  test('writes the version with the floor when some cell has a material, and 3 otherwise', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 9, error: null } });
    const painted = {
      ...secretMap,
      floor: secretMap.floor.map((_, i) => (i === 0 ? 'lava' : null)) as typeof secretMap.floor,
    };
    await createServerBoardStore(api).saveMap(BOARD, painted, painted, 8, SIGHT);
    expect(calls[0]?.[2]).toMatchObject({ p_schema_version: 4 });
    expect(packMap(painted)).toHaveProperty('floor');
  });

  test('writes the packed map for players and the packed whole one, with the schema version', async () => {
    const { api, calls } = fakeApi({ rpc: { data: 9, error: null } });
    const shown = openMap(6, 5);
    const result = await createServerBoardStore(api).saveMap(BOARD, secretMap, shown, 8, SIGHT);
    expect(result).toStrictEqual({ ok: true, version: 9 });
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_apply_door',
        {
          p_board_id: BOARD,
          p_version: 8,
          p_schema_version: 3,
          p_snapshot: packMap(shown),
          p_secret: packMap(secretMap),
          p_explored: 'BQ==',
          p_seen: ['f1', 'f2'],
        },
      ],
    ]);
  });

  test('maps a stale version and a missing board', async () => {
    const stale = fakeApi({ rpc: { data: null, error: { code: '40001' } } });
    expect(
      await createServerBoardStore(stale.api).saveMap(BOARD, secretMap, secretMap, 1, SIGHT),
    ).toStrictEqual({
      ok: false,
      error: 'stale',
    });
    const gone = fakeApi({ rpc: { data: null, error: { code: 'P0002' } } });
    expect(
      await createServerBoardStore(gone.api).saveMap(BOARD, secretMap, secretMap, 1, SIGHT),
    ).toStrictEqual({
      ok: false,
      error: 'not_found',
    });
  });
});

describe('roleOf', () => {
  const role = async (replies: Replies) => {
    const { api, calls } = fakeApi(replies);
    return { role: await createServerRoles(api).roleOf('c1', 'u1'), calls };
  };

  test.each(['gm', 'player'] as const)('is %s for a member of that role', async (value) => {
    const { role: found, calls } = await role({ member: { data: { role: value }, error: null } });
    expect(found).toBe(value);
    expect(calls).toContainEqual(['from', 'campaign_members']);
    expect(calls).toContainEqual(['select', 'role']);
    expect(calls).toContainEqual(['eq', 'campaign_id', 'c1']);
    expect(calls).toContainEqual(['eq', 'user_id', 'u1']);
  });

  test('is null for someone who is not a member or has a role it does not know', async () => {
    expect((await role({ member: { data: null, error: null } })).role).toBeNull();
    expect((await role({ member: { data: { role: 'spectator' }, error: null } })).role).toBeNull();
  });

  test('fails without a detail when the lookup does', async () => {
    const { api } = fakeApi({ member: { data: null, error: { code: 'XX000' } } });
    await expect(createServerRoles(api).roleOf('c1', 'u1')).rejects.toThrow(
      'membership lookup failed',
    );
  });
});

describe('holdsSeat', () => {
  const holds = async (replies: Replies) => {
    const { api, calls } = fakeApi(replies);
    return { held: await createServerSeatHolders(api).holdsSeat('c1', 'u1'), calls };
  };

  test('is whether the person has a seat in that campaign', async () => {
    const found = await holds({ seats: { data: [{ id: 's1' }], error: null } });
    expect(found.held).toBe(true);
    expect(found.calls).toStrictEqual([
      ['from', 'campaign_seats'],
      ['select', 'id'],
      ['eq', 'campaign_id', 'c1'],
      ['eq', 'user_id', 'u1'],
      ['limit', 1],
    ]);
    expect((await holds({ seats: { data: [], error: null } })).held).toBe(false);
    expect((await holds({ seats: { data: null, error: null } })).held).toBe(false);
  });

  test('fails without a detail when the lookup does', async () => {
    const { api } = fakeApi({ seats: { data: null, error: { code: 'XX000' } } });
    await expect(createServerSeatHolders(api).holdsSeat('c1', 'u1')).rejects.toThrow(
      'seat lookup failed',
    );
  });
});

describe('profileOf', () => {
  test('reads the rule profile of the campaign', async () => {
    const { api, calls } = fakeApi({ campaign: { data: { profile_id: 'srd-5.2' }, error: null } });
    expect(await createServerProfiles(api).profileOf('c1')).toBe('srd-5.2');
    expect(calls).toStrictEqual([
      ['from', 'campaigns'],
      ['select', 'profile_id'],
      ['eq', 'id', 'c1'],
    ]);
  });

  test('is null for a campaign that is not there', async () => {
    const { api } = fakeApi({ campaign: { data: null, error: null } });
    expect(await createServerProfiles(api).profileOf('c1')).toBeNull();
  });

  test('fails without a detail when the lookup does', async () => {
    const { api } = fakeApi({ campaign: { data: null, error: { code: 'XX000' } } });
    await expect(createServerProfiles(api).profileOf('c1')).rejects.toThrow(
      'campaign lookup failed',
    );
  });
});

describe('create', () => {
  const newBoard = () => ({
    campaignId: 'c1',
    name: 'Sala del trono',
    whole: secretMap,
    shown: openMap(6, 5),
    tokens: [],
    explored: emptyFog(6, 5),
    sourceMapId: 'm1',
  });

  test('makes the board in one call with both maps, the name and the background, and answers its id and version', async () => {
    const { api, calls } = fakeApi({ rpc: { data: { id: BOARD, version: 1 }, error: null } });
    const whole = { ...secretMap, background: { assetId: 'a1' } };
    const created = await createServerBoardCreator(api).create({
      ...newBoard(),
      whole,
      tokens: [toToken(TOKEN)],
      explored: SIGHT.explored,
    });
    expect(created).toStrictEqual({ ok: true, boardId: BOARD, version: 1 });
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_create',
        {
          p_campaign_id: 'c1',
          p_name: 'Sala del trono',
          p_schema_version: 3,
          p_snapshot: packMap(newBoard().shown),
          p_secret: packMap(whole),
          p_background_asset_id: 'a1',
          p_tokens: [{ ...TOKEN, copy_of: null }],
          p_explored: encodeFog(SIGHT.explored),
          p_source_map_id: 'm1',
        },
      ],
    ]);
  });

  test('sends the maps with the grid hidden when the whole map hides it', async () => {
    const { api, calls } = fakeApi({ rpc: { data: { id: BOARD, version: 1 }, error: null } });
    const hidden = { ...newBoard(), whole: { ...secretMap, gridShown: false } };
    await createServerBoardCreator(api).create({
      ...hidden,
      shown: { ...hidden.shown, gridShown: false },
    });
    expect(calls[0]?.[2]).toMatchObject({
      p_snapshot: { gridShown: false },
      p_secret: { gridShown: false },
    });
    await createServerBoardCreator(api).create(newBoard());
    expect(calls[1]?.[2]).not.toHaveProperty('p_snapshot.gridShown');
  });

  test('sends the maps with the walls hidden when the whole map hides them', async () => {
    const { api, calls } = fakeApi({ rpc: { data: { id: BOARD, version: 1 }, error: null } });
    const hidden = { ...newBoard(), whole: { ...secretMap, wallsShown: false } };
    await createServerBoardCreator(api).create({
      ...hidden,
      shown: { ...hidden.shown, wallsShown: false },
    });
    expect(calls[0]?.[2]).toMatchObject({
      p_snapshot: { wallsShown: false },
      p_secret: { wallsShown: false },
    });
    await createServerBoardCreator(api).create(newBoard());
    expect(calls[1]?.[2]).not.toHaveProperty('p_snapshot.wallsShown');
  });

  test('sends the diagonal walls in both copies, and nothing when there are none', async () => {
    const { api, calls } = fakeApi({ rpc: { data: { id: BOARD, version: 1 }, error: null } });
    const diagonals = secretMap.diagonals.map((_, index) => (index === 3 ? 'slash' : 'none'));
    const crossed = { ...newBoard(), whole: { ...secretMap, diagonals } };
    await createServerBoardCreator(api).create({
      ...crossed,
      shown: { ...crossed.shown, diagonals },
    });
    expect(calls[0]?.[2]).toMatchObject({
      p_snapshot: { diagonals: expect.any(String) },
      p_secret: { diagonals: expect.any(String) },
    });
    await createServerBoardCreator(api).create(newBoard());
    expect(calls[1]?.[2]).not.toHaveProperty('p_snapshot.diagonals');
    expect(calls[1]?.[2]).not.toHaveProperty('p_secret.diagonals');
  });

  test('sends the props in both copies, and nothing when there are none', async () => {
    const { api, calls } = fakeApi({ rpc: { data: { id: BOARD, version: 1 }, error: null } });
    const props = [{ id: 'p1', propId: 'chair', x: 1, y: 1, rotation: 0 as const }];
    const furnished = { ...newBoard(), whole: { ...secretMap, props } };
    await createServerBoardCreator(api).create({
      ...furnished,
      shown: { ...furnished.shown, props },
    });
    expect(calls[0]?.[2]).toMatchObject({
      p_snapshot: { props },
      p_secret: { props },
    });
    await createServerBoardCreator(api).create(newBoard());
    expect(calls[1]?.[2]).not.toHaveProperty('p_snapshot.props');
    expect(calls[1]?.[2]).not.toHaveProperty('p_secret.props');
  });

  test('sends no background when the map has none', async () => {
    const { api, calls } = fakeApi({ rpc: { data: { id: BOARD, version: 1 }, error: null } });
    await createServerBoardCreator(api).create(newBoard());
    expect(calls[0]?.[2]).toMatchObject({ p_background_asset_id: null });
  });

  test.each([
    ['54000', 'limit'],
    ['23503', 'not_found'],
    ['XX000', 'unavailable'],
    [undefined, 'unavailable'],
  ] as const)('reads the database error %s as %s', async (code, error) => {
    const { api } = fakeApi({ rpc: { data: null, error: { code } } });
    expect(await createServerBoardCreator(api).create(newBoard())).toStrictEqual({
      ok: false,
      error,
    });
  });

  test.each([
    ['nothing', null],
    ['a number', 3],
    ['no version', { id: BOARD }],
    ['a version with decimals', { id: BOARD, version: 1.5 }],
    ['an extra field', { id: BOARD, version: 1, more: true }],
  ])('does not trust an answer with %s', async (_, data) => {
    const { api } = fakeApi({ rpc: { data, error: null } });
    expect(await createServerBoardCreator(api).create(newBoard())).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });

  test('an error wins over data that looks right', async () => {
    const { api } = fakeApi({ rpc: { data: { id: BOARD, version: 1 }, error: { code: '54000' } } });
    expect(await createServerBoardCreator(api).create(newBoard())).toStrictEqual({
      ok: false,
      error: 'limit',
    });
  });
});

describe('the board made from a map', () => {
  function sourcesApi(reply: { data: { id: string }[] | null; error: Error }) {
    const calls: unknown[][] = [];
    const query: Record<string, unknown> = {};
    for (const step of ['select', 'eq', 'order']) {
      query[step] = (...args: unknown[]) => {
        calls.push([step, ...args]);
        return query;
      };
    }
    query.limit = async (...args: unknown[]) => {
      calls.push(['limit', ...args]);
      return reply;
    };
    const api = {
      from: (table: string) => {
        calls.push(['from', table]);
        return query;
      },
    } as unknown as ServerCampaignBoardsApi;
    return { api, calls };
  }

  test('asks for the newest board of the campaign with that source map, and only one', async () => {
    const { api, calls } = sourcesApi({ data: [{ id: BOARD }], error: null });
    expect(await createServerBoardSources(api).newestFrom('c1', 'm1')).toBe(BOARD);
    expect(calls).toStrictEqual([
      ['from', 'boards'],
      ['select', 'id'],
      ['eq', 'campaign_id', 'c1'],
      ['eq', 'source_map_id', 'm1'],
      ['order', 'created_at', { ascending: false }],
      ['limit', 1],
    ]);
  });

  test.each([
    ['no board', []],
    ['no answer', null],
  ])('is null when there is %s', async (_, data) => {
    const { api } = sourcesApi({ data, error: null });
    expect(await createServerBoardSources(api).newestFrom('c1', 'm1')).toBeNull();
  });

  test('fails loudly when the database does, so no second board is made on a guess', async () => {
    const { api } = sourcesApi({ data: [{ id: BOARD }], error: { code: 'XX000' } });
    await expect(createServerBoardSources(api).newestFrom('c1', 'm1')).rejects.toThrow(
      'board lookup failed',
    );
  });
});

describe('transferTokens', () => {
  const lit = { ...secretMap, lights: [] };
  const transfer = (
    rpc: { data: unknown; error: Error },
    whole: typeof lit | null = null,
    toWhole: typeof lit | null = null,
  ) => {
    const { api, calls } = fakeApi({ rpc });
    return createServerBoardStore(api)
      .transferTokens({
        from: { boardId: BOARD, version: 4, whole, sight: SIGHT },
        to: { boardId: 'b2', version: 6, whole: toWhole, sight: SIGHT },
        moves: [{ id: 't1', x: 2, y: 3 }],
      })
      .then((result) => ({ result, calls }));
  };

  test('moves them through one database function that locks both boards, and reads the versions', async () => {
    const { result, calls } = await transfer({
      data: { from_version: 5, to_version: 7 },
      error: null,
    });
    expect(result).toStrictEqual({ ok: true, fromVersion: 5, toVersion: 7 });
    expect(calls).toStrictEqual([
      [
        'rpc',
        'board_apply_transfer',
        {
          p_from: BOARD,
          p_from_version: 4,
          p_to: 'b2',
          p_to_version: 6,
          p_moves: [{ id: 't1', x: 2, y: 3 }],
          p_from_secret: null,
          p_from_schema: MAP_SCHEMA_VERSION,
          p_to_secret: null,
          p_to_schema: MAP_SCHEMA_VERSION,
          p_from_explored: encodeFog(SIGHT.explored),
          p_from_seen: ['f1', 'f2'],
          p_to_explored: encodeFog(SIGHT.explored),
          p_to_seen: ['f1', 'f2'],
        },
      ],
    ]);
  });

  test('sends the secrets of a board only when a light moved, with their schema version', async () => {
    const reply = { data: { from_version: 5, to_version: 7 }, error: null };
    const out = (await transfer(reply, lit)).calls[0]?.[2] as Record<string, unknown>;
    expect(out.p_from_secret).toStrictEqual(packMap(lit));
    expect(out.p_to_secret).toBeNull();
    const into = (await transfer(reply, null, lit)).calls[0]?.[2] as Record<string, unknown>;
    expect(into.p_from_secret).toBeNull();
    expect(into.p_to_secret).toStrictEqual(packMap(lit));
    expect(into.p_to_schema).toBe(schemaVersionOf(lit));
  });

  test.each([
    ['40001', 'stale'],
    ['P0002', 'not_found'],
    ['XX000', 'unavailable'],
  ] as const)('the error %s is %s', async (code, error) => {
    const { result } = await transfer({ data: null, error: { code } });
    expect(result).toStrictEqual({ ok: false, error });
  });

  test('an answer with no versions is an unavailable board', async () => {
    const { result } = await transfer({ data: null, error: null });
    expect(result).toStrictEqual({ ok: false, error: 'unavailable' });
  });
});

describe('the boards that hold the party', () => {
  function partyApi(reply: { data: unknown; error: Error }) {
    const calls: unknown[][] = [];
    const query: Record<string, unknown> = {};
    for (const step of ['select', 'eq', 'neq', 'or']) {
      query[step] = (...args: unknown[]) => {
        calls.push([step, ...args]);
        return query;
      };
    }
    query.order = async (...args: unknown[]) => {
      calls.push(['order', ...args]);
      return reply;
    };
    const api = {
      from: (table: string) => {
        calls.push(['from', table]);
        return query;
      },
    } as unknown as ServerCampaignBoardsApi;
    return { api, calls };
  }

  test('asks for the boards of the campaign with a real party token, the one touched last first', async () => {
    const { api, calls } = partyApi({ data: [], error: null });
    await createServerPartyLocator(api).holdingParty('c1', 'b9');
    expect(calls).toStrictEqual([
      ['from', 'boards'],
      ['select', 'id, tokens!tokens_board_id_fkey!inner(id)'],
      ['eq', 'campaign_id', 'c1'],
      ['neq', 'id', 'b9'],
      ['eq', 'tokens.side', 'party'],
      ['or', 'owner_id.not.is.null,character_id.not.is.null', { referencedTable: 'tokens' }],
      ['order', 'updated_at', { ascending: false }],
    ]);
  });

  test('lists the ids in the order they come', async () => {
    const { api } = partyApi({ data: [{ id: 'new' }, { id: 'old' }], error: null });
    expect(await createServerPartyLocator(api).holdingParty('c1', 'b9')).toStrictEqual([
      'new',
      'old',
    ]);
  });

  test.each([
    ['an error', { data: [], error: { code: 'XX000' } }],
    ['no answer', { data: null, error: null }],
  ])('fails loudly on %s, so the party is never taken from a guess', async (_name, reply) => {
    const { api } = partyApi(reply);
    await expect(createServerPartyLocator(api).holdingParty('c1', 'b9')).rejects.toThrow(
      'party lookup failed',
    );
  });
});
