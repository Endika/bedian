import { describe, expect, test } from 'vitest';
import { encodeFog } from '../../../src/application/board/fogCodec';
import { packMap } from '../../../src/application/board/mapCodec';
import { emptyFog } from '../../../src/domain/board/fog/FogMemory';
import {
  createSupabaseBoard,
  type SupabaseBoardApi,
} from '../../../src/infrastructure/supabase/supabaseBoard';
import { openMap } from '../../domain/board/moveFixtures';
import { boardToken } from '../../server/board/boardFixtures';

type Reply = { data?: unknown; error?: unknown } | { throws: unknown };

function fakeApi(reply: Reply) {
  const calls: { name: string; body: object }[] = [];
  const queries: unknown[][] = [];
  const settle = async () => {
    if ('throws' in reply) throw reply.throws;
    return { data: reply.data ?? null, error: reply.error ?? null };
  };
  const query = {
    select: (...args: unknown[]) => {
      queries.push(['select', ...args]);
      return query;
    },
    eq: (...args: unknown[]) => {
      queries.push(['eq', ...args]);
      return query;
    },
    order: (...args: unknown[]) => {
      queries.push(['order', ...args]);
      return settle();
    },
  };
  const api = {
    functions: {
      async invoke(name: string, options: { body: object }) {
        calls.push({ name, body: options.body });
        return settle();
      },
    },
    from: (table: string) => {
      queries.push(['from', table]);
      return query;
    },
  } as unknown as SupabaseBoardApi;
  return { gateway: createSupabaseBoard(api), calls, queries };
}

const httpError = (body: unknown, json = async () => body) => ({
  name: 'FunctionsHttpError',
  context: { json },
});

const MOVE = { boardId: 'b', tokenId: 't', path: [{ x: 1, y: 2 }], version: 5 };
const DOOR = { boardId: 'b', edge: { axis: 'vertical', index: 9 }, action: 'open' } as const;

describe('move', () => {
  test('calls board/move with the fields of the request and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, cost: 5, tokens: [] } });
    const reply = await gateway.move({
      ...MOVE,
      path: [{ x: 1, y: 2, cost: 0 } as never],
      extra: 1,
    } as never);
    expect(calls).toStrictEqual([
      {
        name: 'board/move',
        body: { boardId: 'b', tokenId: 't', path: [{ x: 1, y: 2 }], version: 5 },
      },
    ]);
    expect(reply).toStrictEqual({ ok: true, value: { version: 6, cost: 5, tokens: [] } });
  });

  test('sends free only when it is true', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, cost: 0, tokens: [] } });
    await gateway.move({ ...MOVE, free: true });
    await gateway.move({ ...MOVE, free: false });
    expect(calls.map(({ body }) => 'free' in body)).toStrictEqual([true, false]);
    expect(calls[0]?.body).toMatchObject({ free: true });
  });

  test('returns the tokens read from the answer', async () => {
    const { gateway } = fakeApi({ data: { version: 6, cost: 5, tokens: [boardToken()] } });
    const reply = await gateway.move(MOVE);
    expect(reply.ok && reply.value.tokens).toStrictEqual([boardToken()]);
  });

  test('does not trust an answer that is not a move', async () => {
    for (const data of [null, {}, { version: 6, cost: 5, tokens: [{ id: 'x' }] }]) {
      expect(await fakeApi({ data }).gateway.move(MOVE)).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test.each([
    'invalid_request',
    'board_not_found',
    'campaign_not_found',
    'map_not_found',
    'too_many_boards',
    'map_too_crowded',
    'board_full',
    'no_party',
    'nobody_to_gather',
    'no_room',
    'token_not_found',
    'not_your_token',
    'player_not_found',
    'owner_not_player',
    'stale_version',
    'move_blocked',
    'not_your_turn',
    'turn_moved',
    'must_stand',
    'too_far_from_door',
    'not_a_door',
    'door_locked',
    'forbidden',
    'not_a_secret_door',
    'in_combat',
    'cell_blocked',
    'not_found',
  ])('reads the code %s of a refusal', async (code) => {
    const { gateway } = fakeApi({ error: httpError({ error: code }) });
    expect(await gateway.move(MOVE)).toStrictEqual({ ok: false, error: code });
  });

  test('reads the rule and the step of a refused move', async () => {
    for (const reason of [
      'out_of_bounds',
      'not_adjacent',
      'blocked_by_wall',
      'corner_cut',
      'impassable_terrain',
      'blocked_by_creature',
      'occupied',
      'too_far',
    ]) {
      const { gateway } = fakeApi({ error: httpError({ error: 'move_refused', reason, step: 0 }) });
      expect(await gateway.move(MOVE)).toStrictEqual({
        ok: false,
        error: 'move_refused',
        reason,
        step: 0,
      });
    }
  });

  test.each([
    ['a reason it does not know', { error: 'move_refused', reason: 'sorcery', step: 1 }],
    ['no reason', { error: 'move_refused', step: 1 }],
    ['a step with decimals', { error: 'move_refused', reason: 'occupied', step: 1.5 }],
    ['a negative step', { error: 'move_refused', reason: 'occupied', step: -1 }],
    ['a step as text', { error: 'move_refused', reason: 'occupied', step: '1' }],
    ['no step', { error: 'move_refused', reason: 'occupied' }],
    ['a code it does not know', { error: 'teapot' }],
    ['no code', {}],
    ['a body that is null', null],
  ])('is unknown for a refusal with %s', async (_, body) => {
    const { gateway } = fakeApi({ error: httpError(body) });
    expect(await gateway.move(MOVE)).toStrictEqual({ ok: false, error: 'unknown' });
  });

  test('a step of 0 is a step', async () => {
    const { gateway } = fakeApi({
      error: httpError({ error: 'move_refused', reason: 'occupied', step: 0 }),
    });
    expect(await gateway.move(MOVE)).toMatchObject({ step: 0 });
  });

  test('is unknown when the body of the refusal is not JSON or the error is not an HTTP one', async () => {
    const broken = httpError(null, async () => {
      throw new SyntaxError('bad json');
    });
    expect(await fakeApi({ error: broken }).gateway.move(MOVE)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(
      await fakeApi({ error: { name: 'FunctionsHttpError' } }).gateway.move(MOVE),
    ).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(
      await fakeApi({ error: { name: 'FunctionsRelayError' } }).gateway.move(MOVE),
    ).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(
      await fakeApi({
        error: { ...httpError({ error: 'door_locked' }), name: 'FunctionsRelayError' },
      }).gateway.move(MOVE),
    ).toStrictEqual({ ok: false, error: 'unknown' });
    expect(await fakeApi({ error: 'text' }).gateway.move(MOVE)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(await fakeApi({ error: null, data: undefined }).gateway.move(MOVE)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('is a network error when there is no connection, returned or thrown', async () => {
    const returned = fakeApi({ error: { name: 'FunctionsFetchError' } });
    expect(await returned.gateway.move(MOVE)).toStrictEqual({ ok: false, error: 'network' });
    const thrown = fakeApi({ throws: new TypeError('Failed to fetch') });
    expect(await thrown.gateway.move(MOVE)).toStrictEqual({ ok: false, error: 'network' });
    const returnedType = fakeApi({ error: new TypeError('Failed to fetch') });
    expect(await returnedType.gateway.move(MOVE)).toStrictEqual({ ok: false, error: 'network' });
  });

  test('is unknown when something unexpected is thrown', async () => {
    expect(await fakeApi({ throws: new Error('boom') }).gateway.move(MOVE)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(await fakeApi({ throws: null }).gateway.move(MOVE)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('search', () => {
  const request = { boardId: 'b', tokenId: 't', requestKey: 'k', junk: 1 };

  test('calls board/search with the board, the token and the key, and nothing else', async () => {
    const { gateway, calls } = fakeApi({
      data: { version: 6, total: 12, natural: 10, found: false },
    });
    const reply = await gateway.search(request);
    expect(calls).toStrictEqual([
      { name: 'board/search', body: { boardId: 'b', tokenId: 't', requestKey: 'k' } },
    ]);
    expect(reply).toStrictEqual({
      ok: true,
      value: { version: 6, total: 12, natural: 10, found: false },
    });
  });

  test('does not trust an answer that is not a search', async () => {
    expect(await fakeApi({ data: { version: 6 } }).gateway.search(request)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test.each(['cannot_act', 'nothing_left', 'conflict', 'rate_limited'])(
    'reads the refusal %s',
    async (error) => {
      expect(await fakeApi({ error: httpError({ error }) }).gateway.search(request)).toStrictEqual({
        ok: false,
        error,
      });
    },
  );
});

describe('door', () => {
  test('calls board/door with the fields of the request and nothing else', async () => {
    const { gateway, calls } = fakeApi({
      data: { version: 6, edge: { axis: 'vertical', index: 9 }, state: 'open' },
    });
    const reply = await gateway.door({ ...DOOR, edge: { ...DOOR.edge, junk: 1 } as never });
    expect(calls).toStrictEqual([
      {
        name: 'board/door',
        body: { boardId: 'b', edge: { axis: 'vertical', index: 9 }, action: 'open' },
      },
    ]);
    expect(reply).toStrictEqual({
      ok: true,
      value: { version: 6, edge: { axis: 'vertical', index: 9 }, state: 'open' },
    });
  });

  test('does not trust an answer that is not a door', async () => {
    expect(await fakeApi({ data: { version: 6 } }).gateway.door(DOOR)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('reads the code of a refusal, and the network', async () => {
    expect(
      await fakeApi({ error: httpError({ error: 'door_locked' }) }).gateway.door(DOOR),
    ).toStrictEqual({
      ok: false,
      error: 'door_locked',
    });
    expect(await fakeApi({ throws: new TypeError('x') }).gateway.door(DOOR)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('edges', () => {
  const EDGES = {
    boardId: 'b',
    version: 5,
    changes: [
      {
        edge: { axis: 'vertical' as const, index: 2, junk: 1 } as never,
        to: { kind: 'wall' as const },
      },
      {
        edge: { axis: 'horizontal' as const, index: 3 },
        to: { kind: 'secretDoor' as const, state: 'locked' as const },
      },
      { edge: { axis: 'horizontal' as const, index: 4 }, to: { kind: 'none' as const } },
    ],
  };

  test('calls board/edges with the kind and, for a door, the state, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, changed: 3 } });
    expect(await gateway.edges(EDGES)).toStrictEqual({
      ok: true,
      value: { version: 6, changed: 3 },
    });
    expect(calls).toStrictEqual([
      {
        name: 'board/edges',
        body: {
          boardId: 'b',
          version: 5,
          edges: [
            { edge: { axis: 'vertical', index: 2 }, kind: 'wall' },
            { edge: { axis: 'horizontal', index: 3 }, kind: 'secretDoor', state: 'locked' },
            { edge: { axis: 'horizontal', index: 4 }, kind: 'none' },
          ],
        },
      },
    ]);
  });

  test('does not trust an answer with no count, and reads the codes and the network', async () => {
    expect(await fakeApi({ data: { version: 6 } }).gateway.edges(EDGES)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(
      await fakeApi({ error: httpError({ error: 'out_of_bounds' }) }).gateway.edges(EDGES),
    ).toStrictEqual({ ok: false, error: 'out_of_bounds' });
    expect(
      await fakeApi({ error: httpError({ error: 'not_found' }) }).gateway.edges(EDGES),
    ).toStrictEqual({
      ok: false,
      error: 'not_found',
    });
    expect(await fakeApi({ throws: new TypeError('x') }).gateway.edges(EDGES)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('fog', () => {
  const FOG = {
    boardId: 'b',
    version: 5,
    cells: [{ x: 1, y: 2 }, { x: 3, y: 4, junk: 1 } as never],
    mode: 'reveal' as const,
  };

  test('calls board/fog with the cells as pairs and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6 } });
    expect(await gateway.fog(FOG)).toStrictEqual({ ok: true, value: { version: 6 } });
    expect(calls).toStrictEqual([
      {
        name: 'board/fog',
        body: {
          boardId: 'b',
          version: 5,
          cells: [
            [1, 2],
            [3, 4],
          ],
          mode: 'reveal',
        },
      },
    ]);
  });

  test('does not trust an answer with no version, and reads the codes and the network', async () => {
    expect(await fakeApi({ data: {} }).gateway.fog(FOG)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(
      await fakeApi({ error: httpError({ error: 'forbidden' }) }).gateway.fog(FOG),
    ).toStrictEqual({ ok: false, error: 'forbidden' });
    expect(await fakeApi({ throws: new TypeError('x') }).gateway.fog(FOG)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('viewAs', () => {
  const VIEW = { boardId: 'b', viewer: 'party' };
  const answer = () => {
    const map = openMap(2, 2);
    return {
      version: 6,
      viewer: 'party',
      map: JSON.parse(JSON.stringify(packMap(map))),
      backgroundAssetId: 'asset-1',
      fog: encodeFog(emptyFog(2, 2)),
      tokens: [boardToken()],
      viewers: ['t1'],
    };
  };

  test('calls board/view-as with the board and who to look as, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: answer() });
    await gateway.viewAs({ ...VIEW, extra: 1 } as never);
    expect(calls).toStrictEqual([{ name: 'board/view-as', body: { boardId: 'b', as: 'party' } }]);
    await gateway.viewAs({ boardId: 'b', viewer: 'p1' });
    expect(calls[1]?.body).toStrictEqual({ boardId: 'b', as: 'p1' });
  });

  test('reads the map, the fog and the tokens of the answer', async () => {
    const { gateway } = fakeApi({ data: answer() });
    expect(await gateway.viewAs(VIEW)).toStrictEqual({
      ok: true,
      value: {
        version: 6,
        viewer: 'party',
        map: { ...openMap(2, 2), background: { assetId: 'asset-1' } },
        fog: emptyFog(2, 2),
        tokens: [boardToken()],
        viewers: ['t1'],
      },
    });
  });

  test('does not trust an answer that is not a view', async () => {
    for (const data of [null, {}, { ...answer(), fog: 'AAAA' }, { ...answer(), map: {} }]) {
      expect(await fakeApi({ data }).gateway.viewAs(VIEW)).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test('reads the code of a refusal, and the network', async () => {
    expect(
      await fakeApi({ error: httpError({ error: 'player_not_found' }) }).gateway.viewAs(VIEW),
    ).toStrictEqual({ ok: false, error: 'player_not_found' });
    expect(await fakeApi({ throws: new TypeError('x') }).gateway.viewAs(VIEW)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

const placeRequest = () =>
  ({
    boardId: 'b',
    version: 5,
    token: {
      label: 'Orco',
      side: 'foe',
      category: 'large',
      x: 3,
      y: 4,
      speedFeet: 30,
      hidden: true,
    },
  }) as const;

describe('place', () => {
  test('calls board/place with the version and the token, with no owner when there is none, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokenId: 't9', tokens: [] } });
    const reply = await gateway.place({
      ...placeRequest(),
      token: { ...placeRequest().token, id: 'x' },
      extra: 1,
    } as never);
    expect(calls).toStrictEqual([
      {
        name: 'board/place',
        body: {
          ...placeRequest(),
          token: {
            ...placeRequest().token,
            ownerId: null,
            ambientScript: null,
            monsterId: null,
            noticeDc: null,
          },
        },
      },
    ]);
    expect(reply).toStrictEqual({
      ok: true,
      value: { version: 6, tokenId: 't9', tokens: [] },
    });
  });

  test('sends the ambient script of a background character', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokenId: 't9', tokens: [] } });
    await gateway.place({
      ...placeRequest(),
      token: { ...placeRequest().token, side: 'ambient', ambientScript: 'guardia-de-ronda' },
    });
    expect(calls[0]?.body).toMatchObject({
      token: { side: 'ambient', ambientScript: 'guardia-de-ronda' },
    });
  });

  test('sends the creature of a token made from the bestiary', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokenId: 't9', tokens: [] } });
    await gateway.place({
      ...placeRequest(),
      token: { ...placeRequest().token, monsterId: 'giant-spider' },
    });
    expect(calls[0]?.body).toMatchObject({ token: { monsterId: 'giant-spider' } });
  });

  test('sends only the character and the cell of a token made from a character', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokenId: 't9', tokens: [] } });
    await gateway.place({
      boardId: 'b',
      version: 5,
      token: { characterId: 'c1', x: 3, y: 4, label: 'extra' } as never,
    });
    expect(calls).toStrictEqual([
      {
        name: 'board/place',
        body: { boardId: 'b', version: 5, token: { characterId: 'c1', x: 3, y: 4 } },
      },
    ]);
  });

  test('sends the owner of a token of the party', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokenId: 't9', tokens: [] } });
    await gateway.place({
      ...placeRequest(),
      token: { ...placeRequest().token, side: 'party', ownerId: 'u2' },
    });
    expect(calls[0]?.body).toMatchObject({ token: { side: 'party', ownerId: 'u2' } });
  });

  test('does not trust an answer that is not a place', async () => {
    for (const data of [
      null,
      {},
      { version: 6, tokens: [] },
      { version: 6, tokenId: 1, tokens: [] },
    ]) {
      expect(await fakeApi({ data }).gateway.place(placeRequest())).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test.each([
    'out_of_bounds',
    'cell_occupied',
    'board_full',
    'owner_not_player',
    'stale_version',
    'board_not_found',
    'invalid_request',
  ])('reads the code %s of a refusal', async (code) => {
    expect(
      await fakeApi({ error: httpError({ error: code }) }).gateway.place(placeRequest()),
    ).toStrictEqual({ ok: false, error: code });
  });

  test('is a network error when there is no connection', async () => {
    expect(
      await fakeApi({ throws: new TypeError('x') }).gateway.place(placeRequest()),
    ).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('placeMany', () => {
  const request = () => ({
    boardId: 'b',
    version: 5,
    tokens: [
      placeRequest().token,
      {
        ...placeRequest().token,
        side: 'party' as const,
        hidden: false,
        noticeDc: 12,
        ownerId: 'u2',
      },
    ],
  });
  const answer = { version: 6, tokenIds: ['t8', 't9'], tokens: [] };

  test('calls board/place-many with the version and every token, with no owner when there is none, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: answer });
    const reply = await gateway.placeMany({
      ...request(),
      tokens: request().tokens.map((token) => ({ ...token, id: 'x' })),
      extra: 1,
    } as never);
    expect(calls).toStrictEqual([
      {
        name: 'board/place-many',
        body: {
          boardId: 'b',
          version: 5,
          tokens: [
            {
              ...placeRequest().token,
              ownerId: null,
              ambientScript: null,
              monsterId: null,
              noticeDc: null,
            },
            {
              ...placeRequest().token,
              side: 'party',
              hidden: false,
              ownerId: 'u2',
              ambientScript: null,
              monsterId: null,
              noticeDc: 12,
            },
          ],
          ignoring: [],
        },
      },
    ]);
    expect(reply).toStrictEqual({ ok: true, value: answer });
  });

  test('sends the tokens a cut takes away, so that they are not in the way', async () => {
    const { gateway, calls } = fakeApi({ data: answer });
    await gateway.placeMany({ ...request(), ignoring: ['t1', 't2'] });
    expect(calls[0]?.body).toMatchObject({ ignoring: ['t1', 't2'] });
  });

  test('does not trust an answer that is not a place of several', async () => {
    for (const data of [null, {}, { version: 6, tokens: [] }, { ...answer, tokenIds: [1] }]) {
      expect(await fakeApi({ data }).gateway.placeMany(request())).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test.each([
    'out_of_bounds',
    'cell_occupied',
    'board_full',
    'owner_not_player',
    'stale_version',
    'board_not_found',
    'invalid_request',
  ])('reads the code %s of a refusal', async (code) => {
    expect(
      await fakeApi({ error: httpError({ error: code }) }).gateway.placeMany(request()),
    ).toStrictEqual({ ok: false, error: code });
  });

  test('is a network error when there is no connection', async () => {
    expect(
      await fakeApi({ throws: new TypeError('x') }).gateway.placeMany(request()),
    ).toStrictEqual({ ok: false, error: 'network' });
  });
});

describe('activate', () => {
  test('calls board/activate with the board and nothing else, and reads the board', async () => {
    const { gateway, calls } = fakeApi({ data: { boardId: 'b' } });
    expect(await gateway.activate('b')).toStrictEqual({ ok: true, value: { boardId: 'b' } });
    expect(calls).toStrictEqual([{ name: 'board/activate', body: { boardId: 'b' } }]);
  });

  test('does not trust an answer that is no board', async () => {
    for (const data of [null, {}, { boardId: 1 }]) {
      expect(await fakeApi({ data }).gateway.activate('b')).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test.each(['board_not_found', 'invalid_request'])(
    'reads the code %s of a refusal',
    async (code) => {
      expect(
        await fakeApi({ error: httpError({ error: code }) }).gateway.activate('b'),
      ).toStrictEqual({ ok: false, error: code });
    },
  );

  test('is a network error when there is no connection', async () => {
    expect(await fakeApi({ throws: new TypeError('x') }).gateway.activate('b')).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('deleteBoard', () => {
  const withRpc = (reply: { error?: unknown } | { throws: unknown }) => {
    const calls: { fn: string; args: object }[] = [];
    const api = {
      rpc: async (fn: string, args: object) => {
        calls.push({ fn, args });
        if ('throws' in reply) throw reply.throws;
        return { data: null, error: reply.error ?? null };
      },
    } as unknown as SupabaseBoardApi;
    return { gateway: createSupabaseBoard(api), calls };
  };

  test('calls board_delete with the board and nothing else', async () => {
    const { gateway, calls } = withRpc({});
    expect(await gateway.deleteBoard('b')).toStrictEqual({ ok: true, value: null });
    expect(calls).toStrictEqual([{ fn: 'board_delete', args: { p_board_id: 'b' } }]);
  });

  test("a board that is not there, or not the person's, is board_not_found", async () => {
    expect(await withRpc({ error: { code: 'P0002' } }).gateway.deleteBoard('b')).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
  });

  test('any other refusal is unknown, and no connection is network, whether it answers or throws', async () => {
    expect(await withRpc({ error: { code: '40P01' } }).gateway.deleteBoard('b')).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(await withRpc({ error: new TypeError('x') }).gateway.deleteBoard('b')).toStrictEqual({
      ok: false,
      error: 'network',
    });
    expect(await withRpc({ throws: new TypeError('x') }).gateway.deleteBoard('b')).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('goToMap', () => {
  test('calls board/go-to-map with the campaign and the map only, and reads the answer', async () => {
    const { gateway, calls } = fakeApi({ data: { boardId: 'b', created: true } });
    expect(await gateway.goToMap('c', 'm')).toStrictEqual({
      ok: true,
      value: { boardId: 'b', created: true },
    });
    expect(calls).toStrictEqual([
      { name: 'board/go-to-map', body: { campaignId: 'c', mapId: 'm' } },
    ]);
  });

  test('does not trust an answer that names no board', async () => {
    for (const data of [null, {}, { boardId: 1 }]) {
      expect(await fakeApi({ data }).gateway.goToMap('c', 'm')).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test.each(['map_not_found', 'too_many_boards', 'campaign_not_found', 'map_too_crowded'])(
    'reads the code %s of a refusal',
    async (code) => {
      expect(
        await fakeApi({ error: httpError({ error: code }) }).gateway.goToMap('c', 'm'),
      ).toStrictEqual({ ok: false, error: code });
    },
  );

  test('is a network error when there is no connection', async () => {
    expect(await fakeApi({ throws: new TypeError('x') }).gateway.goToMap('c', 'm')).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('transfer', () => {
  test('calls board/transfer with the board, the version and the board the group is on, and reads the answer', async () => {
    const { gateway, calls } = fakeApi({
      data: { fromBoardId: 'a', moved: 3, elsewhere: 1, version: 8 },
    });
    expect(await gateway.transfer('b', 7, 'a')).toStrictEqual({
      ok: true,
      value: { fromBoardId: 'a', moved: 3, elsewhere: 1, version: 8 },
    });
    expect(calls).toStrictEqual([
      { name: 'board/transfer', body: { boardId: 'b', version: 7, fromBoardId: 'a' } },
    ]);
  });

  test('does not trust an answer that is not exactly that', async () => {
    for (const data of [null, {}, { fromBoardId: 'a', moved: '3', version: 8 }]) {
      expect(await fakeApi({ data }).gateway.transfer('b', 7)).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test('is a network error when there is no connection', async () => {
    expect(await fakeApi({ throws: new TypeError('x') }).gateway.transfer('b', 7)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('gather', () => {
  test('calls board/gather with the board and the version, and reads how many were placed', async () => {
    const { gateway, calls } = fakeApi({ data: { placed: 4, version: 8 } });
    expect(await gateway.gather('b', 7)).toStrictEqual({
      ok: true,
      value: { placed: 4, version: 8 },
    });
    expect(calls).toStrictEqual([{ name: 'board/gather', body: { boardId: 'b', version: 7 } }]);
  });

  test('does not trust an answer that is not exactly that', async () => {
    for (const data of [null, {}, { placed: '4', version: 8 }, { placed: 4, version: 8, x: 1 }]) {
      expect(await fakeApi({ data }).gateway.gather('b', 7)).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test('is a network error when there is no connection', async () => {
    expect(await fakeApi({ throws: new TypeError('x') }).gateway.gather('b', 7)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('remove', () => {
  const removeRequest = () => ({ boardId: 'b', tokenId: 't', version: 5 });

  test('calls board/remove with the board, the token and the version, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokens: [boardToken()] } });
    const reply = await gateway.remove({ ...removeRequest(), extra: 1 } as never);
    expect(calls).toStrictEqual([{ name: 'board/remove', body: removeRequest() }]);
    expect(reply).toStrictEqual({ ok: true, value: { version: 6, tokens: [boardToken()] } });
  });

  test('does not trust an answer that is not a list of tokens', async () => {
    for (const data of [null, {}, { version: 6 }, { version: 6, tokens: [{ id: 'x' }] }]) {
      expect(await fakeApi({ data }).gateway.remove(removeRequest())).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test.each(['token_not_found', 'stale_version', 'board_not_found'])(
    'reads the code %s of a refusal',
    async (code) => {
      expect(
        await fakeApi({ error: httpError({ error: code }) }).gateway.remove(removeRequest()),
      ).toStrictEqual({ ok: false, error: code });
    },
  );
});

describe('copy', () => {
  const request = { boardId: 'b', tokenId: 't', version: 5, count: 2 };

  test('calls board/copy with the board, the token, the version and the count, and reads the new ids', async () => {
    const { gateway, calls } = fakeApi({
      data: { version: 6, tokenIds: ['c1', 'c2'], tokens: [boardToken()] },
    });
    const reply = await gateway.copy({ ...request, extra: 1 } as never);
    expect(calls).toStrictEqual([{ name: 'board/copy', body: request }]);
    expect(reply).toStrictEqual({
      ok: true,
      value: { version: 6, tokenIds: ['c1', 'c2'], tokens: [boardToken()] },
    });
  });

  test('does not trust an answer that is not the ids and the tokens', async () => {
    for (const data of [null, { version: 6 }, { version: 6, tokenIds: [1], tokens: [] }]) {
      expect(await fakeApi({ data }).gateway.copy(request)).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test.each(['no_room_for_copies', 'board_full', 'invalid_request', 'stale_version'])(
    'reads the code %s of a refusal',
    async (code) => {
      expect(
        await fakeApi({ error: httpError({ error: code }) }).gateway.copy(request),
      ).toStrictEqual({ ok: false, error: code });
    },
  );
});

describe('disguise and reveal', () => {
  const request = { boardId: 'b', tokenId: 't', version: 5 };

  test('call board/disguise with the cover and board/reveal with the token alone', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokens: [] } });
    const cover = {
      label: 'La posadera',
      side: 'neutral',
      portrait: 'gente-tabernera',
    } as const;
    await gateway.disguise({ ...request, ...cover, extra: 1 } as never);
    await gateway.reveal({ ...request, extra: 1 } as never);
    expect(calls).toStrictEqual([
      { name: 'board/disguise', body: { ...request, ...cover } },
      { name: 'board/reveal', body: request },
    ]);
  });
});

describe('setBars', () => {
  const bars = [null, { name: 'Magia', current: 2, max: 3, extra: 1, shown: true }, null];

  test('calls board/bars with the token, the version and the three places, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokens: [] } });
    expect(
      await gateway.setBars({ boardId: 'b', tokenId: 't', version: 5, bars, extra: 1 } as never),
    ).toStrictEqual({ ok: true, value: { version: 6, tokens: [] } });
    expect(calls).toStrictEqual([
      { name: 'board/bars', body: { boardId: 'b', tokenId: 't', version: 5, bars } },
    ]);
  });

  test.each(['not_your_token', 'token_linked', 'stale_version'] as const)(
    'reads the code %s of a refusal',
    async (code) => {
      expect(
        await fakeApi({ error: httpError({ error: code }) }).gateway.setBars({
          boardId: 'b',
          tokenId: 't',
          version: 5,
          bars,
        }),
      ).toStrictEqual({ ok: false, error: code });
    },
  );
});

describe('ambient', () => {
  test('calls board/ambient with the board and the version, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, junk: 1 } });
    expect(await gateway.ambient({ boardId: 'b', version: 5, extra: 1 } as never)).toStrictEqual({
      ok: true,
      value: { version: 6 },
    });
    expect(calls).toStrictEqual([{ name: 'board/ambient', body: { boardId: 'b', version: 5 } }]);
  });

  test('reads an answer with no version as unknown', async () => {
    expect(await fakeApi({ data: {} }).gateway.ambient({ boardId: 'b', version: 5 })).toStrictEqual(
      { ok: false, error: 'unknown' },
    );
  });
});

describe('the route of a patrol', () => {
  const cells = [
    { x: 1, y: 2 },
    { x: 3, y: 2 },
  ];

  test('route asks board/route for a token and reads the cells', async () => {
    const { gateway, calls } = fakeApi({ data: { route: cells } });
    expect(await gateway.route({ boardId: 'b', tokenId: 't', extra: 1 } as never)).toStrictEqual({
      ok: true,
      value: { route: cells },
    });
    expect(calls).toStrictEqual([{ name: 'board/route', body: { boardId: 'b', tokenId: 't' } }]);
  });

  test('setRoute sends the cells in order, and nothing else of them', async () => {
    const { gateway, calls } = fakeApi({ data: { route: cells } });
    expect(
      await gateway.setRoute({
        boardId: 'b',
        tokenId: 't',
        route: [{ x: 1, y: 2, extra: 1 } as never],
      }),
    ).toStrictEqual({ ok: true, value: { route: cells } });
    expect(calls).toStrictEqual([
      { name: 'board/route', body: { boardId: 'b', tokenId: 't', route: [{ x: 1, y: 2 }] } },
    ]);
  });

  test('setRoute sends null to take the route away', async () => {
    const { gateway, calls } = fakeApi({ data: { route: [] } });
    await gateway.setRoute({ boardId: 'b', tokenId: 't', route: null });
    expect(calls[0]?.body).toStrictEqual({ boardId: 'b', tokenId: 't', route: null });
  });

  test('an answer that is no route is unknown', async () => {
    expect(
      await fakeApi({ data: { route: 5 } }).gateway.route({ boardId: 'b', tokenId: 't' }),
    ).toStrictEqual({ ok: false, error: 'unknown' });
  });

  test.each(['out_of_bounds', 'cell_blocked', 'invalid_request', 'token_not_found'] as const)(
    'reads the code %s of a refusal',
    async (code) => {
      expect(
        await fakeApi({ error: httpError({ error: code }) }).gateway.setRoute({
          boardId: 'b',
          tokenId: 't',
          route: cells,
        }),
      ).toStrictEqual({ ok: false, error: code });
    },
  );
});

describe('setBorder', () => {
  test('calls board/border with the token, the version and the colour, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokens: [] } });
    expect(
      await gateway.setBorder({
        boardId: 'b',
        tokenId: 't',
        version: 5,
        color: '#12ab9f',
        extra: 1,
      } as never),
    ).toStrictEqual({ ok: true, value: { version: 6, tokens: [] } });
    expect(calls).toStrictEqual([
      { name: 'board/border', body: { boardId: 'b', tokenId: 't', version: 5, color: '#12ab9f' } },
    ]);
  });

  test('sends null to take the colour away', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokens: [] } });
    await gateway.setBorder({ boardId: 'b', tokenId: 't', version: 5, color: null });
    expect(calls).toStrictEqual([
      { name: 'board/border', body: { boardId: 'b', tokenId: 't', version: 5, color: null } },
    ]);
  });

  test.each(['not_your_token', 'token_linked', 'stale_version'] as const)(
    'reads the code %s of a refusal',
    async (code) => {
      expect(
        await fakeApi({ error: httpError({ error: code }) }).gateway.setBorder({
          boardId: 'b',
          tokenId: 't',
          version: 5,
          color: null,
        }),
      ).toStrictEqual({ ok: false, error: code });
    },
  );
});

describe('setNoticeDc', () => {
  test('calls board/notice-dc with the token, the version and the difficulty, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokens: [] } });
    expect(
      await gateway.setNoticeDc({
        boardId: 'b',
        tokenId: 't',
        version: 5,
        dc: 14,
        extra: 1,
      } as never),
    ).toStrictEqual({ ok: true, value: { version: 6, tokens: [] } });
    expect(calls).toStrictEqual([
      { name: 'board/notice-dc', body: { boardId: 'b', tokenId: 't', version: 5, dc: 14 } },
    ]);
  });

  test.each([null, 'stealth'] as const)('sends %s as it is', async (dc) => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokens: [] } });
    await gateway.setNoticeDc({ boardId: 'b', tokenId: 't', version: 5, dc });
    expect(calls).toStrictEqual([
      { name: 'board/notice-dc', body: { boardId: 'b', tokenId: 't', version: 5, dc } },
    ]);
  });

  test.each(['token_not_found', 'board_not_found', 'stale_version'] as const)(
    'reads the code %s of a refusal',
    async (code) => {
      expect(
        await fakeApi({ error: httpError({ error: code }) }).gateway.setNoticeDc({
          boardId: 'b',
          tokenId: 't',
          version: 5,
          dc: null,
        }),
      ).toStrictEqual({ ok: false, error: code });
    },
  );
});

describe('removeCopies', () => {
  test('calls board/remove-copies with the board and the version, and the token when there is one', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokens: [] } });
    await gateway.removeCopies({ boardId: 'b', version: 5 });
    await gateway.removeCopies({ boardId: 'b', version: 5, tokenId: 't' });
    expect(calls.map((call) => call.name)).toStrictEqual([
      'board/remove-copies',
      'board/remove-copies',
    ]);
    expect(calls[1]?.body).toStrictEqual({ boardId: 'b', version: 5, tokenId: 't' });
  });

  test('reads the code token_linked of a refusal', async () => {
    expect(
      await fakeApi({ error: httpError({ error: 'token_linked' }) }).gateway.removeCopies({
        boardId: 'b',
        version: 5,
      }),
    ).toStrictEqual({ ok: false, error: 'token_linked' });
  });
});

describe('patch', () => {
  const patchRequest = () => ({ boardId: 'b', tokenId: 't', version: 5 });

  test('sends the conditions and the exhaustion as they are, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokens: [] } });
    await gateway.patch({ ...patchRequest(), conditions: ['prone'], exhaustion: 0 });
    expect(calls).toMatchObject([
      { name: 'board/patch', body: { ...patchRequest(), conditions: ['prone'], exhaustion: 0 } },
    ]);
  });

  test('calls board/patch with only what is to change', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokens: [] } });
    const reply = await gateway.patch({
      ...patchRequest(),
      hidden: false,
      side: 'party',
      label: 'Sombra',
      ownerId: 'u2',
      hp: { current: 3, max: 9 },
    });
    expect(calls).toStrictEqual([
      {
        name: 'board/patch',
        body: {
          ...patchRequest(),
          hidden: false,
          side: 'party',
          label: 'Sombra',
          ownerId: 'u2',
          hp: { current: 3, max: 9 },
          conditions: undefined,
          exhaustion: undefined,
        },
      },
    ]);
    expect(reply).toStrictEqual({ ok: true, value: { version: 6, tokens: [] } });
  });

  test('leaves out what was not asked, as a body that has gone through JSON shows', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokens: [] } });
    await gateway.patch({ ...patchRequest(), hidden: false, extra: 1 } as never);
    expect(JSON.parse(JSON.stringify(calls[0]?.body))).toStrictEqual({
      ...patchRequest(),
      hidden: false,
    });
  });

  test('sends null to take the owner away', async () => {
    const { gateway, calls } = fakeApi({ data: { version: 6, tokens: [] } });
    await gateway.patch({ ...patchRequest(), ownerId: null });
    expect(JSON.parse(JSON.stringify(calls[0]?.body))).toStrictEqual({
      ...patchRequest(),
      ownerId: null,
    });
  });

  test('does not trust an answer that is not a list of tokens', async () => {
    expect(
      await fakeApi({ data: { version: 6 } }).gateway.patch({ ...patchRequest(), hidden: true }),
    ).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test.each(['token_not_found', 'stale_version', 'invalid_request'])(
    'reads the code %s of a refusal',
    async (code) => {
      expect(
        await fakeApi({ error: httpError({ error: code }) }).gateway.patch({
          ...patchRequest(),
          hidden: true,
        }),
      ).toStrictEqual({ ok: false, error: code });
    },
  );
});

describe('create', () => {
  const CREATE = { campaignId: 'c', mapId: 'm', name: 'Sala del trono' };

  test('calls board/create with the campaign, the map and the name, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: { boardId: 'b9', version: 1 } });
    const reply = await gateway.create({ ...CREATE, extra: 1 } as never);
    expect(calls).toStrictEqual([{ name: 'board/create', body: CREATE }]);
    expect(reply).toStrictEqual({ ok: true, value: { boardId: 'b9', version: 1 } });
  });

  test('does not trust an answer that is not a created board', async () => {
    for (const data of [null, {}, { boardId: 'b9' }, { boardId: 'b9', version: 1, x: 1 }]) {
      expect(await fakeApi({ data }).gateway.create(CREATE)).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test.each([
    'campaign_not_found',
    'map_not_found',
    'too_many_boards',
    'map_too_crowded',
    'invalid_request',
  ])('reads the code %s of a refusal, and the network', async (code) => {
    expect(
      await fakeApi({ error: httpError({ error: code }) }).gateway.create(CREATE),
    ).toStrictEqual({ ok: false, error: code });
  });

  test('is a network error when there is no connection', async () => {
    expect(await fakeApi({ throws: new TypeError('x') }).gateway.create(CREATE)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('listBoards', () => {
  const ROWS = [
    {
      id: 'b1',
      name: 'Cripta',
      version: 3,
      created_at: '2026-12-01T10:00:00Z',
      source_map_id: 'm1',
      background_asset_id: 'x1',
      campaigns: { active_board_id: 'b2' },
    },
    {
      id: 'b2',
      name: 'Sala del trono',
      version: 1,
      created_at: '2026-12-02T10:00:00Z',
      source_map_id: null,
      background_asset_id: null,
      campaigns: { active_board_id: 'b2' },
    },
  ];

  test('selects the boards of the campaign, oldest first, and reads them', async () => {
    const { gateway, queries } = fakeApi({ data: ROWS });
    expect(await gateway.listBoards('c1')).toStrictEqual({
      ok: true,
      value: [
        {
          id: 'b1',
          name: 'Cripta',
          version: 3,
          createdAt: '2026-12-01T10:00:00Z',
          sourceMapId: 'm1',
          backgroundAssetId: 'x1',
          active: false,
        },
        {
          id: 'b2',
          name: 'Sala del trono',
          version: 1,
          createdAt: '2026-12-02T10:00:00Z',
          sourceMapId: null,
          backgroundAssetId: null,
          active: true,
        },
      ],
    });
    expect(queries).toStrictEqual([
      ['from', 'boards'],
      [
        'select',
        'id, name, version, created_at, source_map_id, background_asset_id, campaigns!boards_campaign_id_fkey(active_board_id)',
      ],
      ['eq', 'campaign_id', 'c1'],
      ['order', 'created_at', { ascending: true }],
    ]);
  });

  test('a campaign with none is an empty list', async () => {
    expect(await fakeApi({ data: [] }).gateway.listBoards('c1')).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('does not trust rows that are not boards, or no rows at all', async () => {
    for (const data of [null, {}, [{ id: 'b1' }], [{ ...ROWS[0], version: '3' }]]) {
      expect(await fakeApi({ data }).gateway.listBoards('c1')).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test('is a network error when the request cannot be made, returned or thrown', async () => {
    const returned = fakeApi({ error: { message: 'TypeError: Failed to fetch' } });
    expect(await returned.gateway.listBoards('c1')).toStrictEqual({ ok: false, error: 'network' });
    const thrown = fakeApi({ throws: new TypeError('Failed to fetch') });
    expect(await thrown.gateway.listBoards('c1')).toStrictEqual({ ok: false, error: 'network' });
  });

  test('is unknown for any other failure', async () => {
    expect(
      await fakeApi({ error: { code: '42501', message: 'denied' } }).gateway.listBoards('c1'),
    ).toStrictEqual({ ok: false, error: 'unknown' });
    expect(await fakeApi({ throws: new Error('boom') }).gateway.listBoards('c1')).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('secretAct', () => {
  const ASK = { boardId: 'b', zoneId: 'losa', action: 'rearm' } as const;

  test('calls board/secret-act with the board, the zone and the action, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: {} });
    expect(await gateway.secretAct({ ...ASK, extra: 1 } as never)).toStrictEqual({
      ok: true,
      value: {},
    });
    expect(calls).toStrictEqual([
      { name: 'board/secret-act', body: { boardId: 'b', zoneId: 'losa', action: 'rearm' } },
    ]);
  });

  test('does not trust an answer that is not an object, and reads the code of a refusal', async () => {
    expect(await fakeApi({ data: null }).gateway.secretAct(ASK)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    expect(
      await fakeApi({ error: httpError({ error: 'zone_not_found' }) }).gateway.secretAct(ASK),
    ).toStrictEqual({ ok: false, error: 'zone_not_found' });
  });
});

describe('secrets', () => {
  const ASK = { boardId: 'b', viewer: 'party' };
  const found = {
    version: 6,
    viewer: 'party',
    view: 'found',
    zones: [{ id: 'z', kind: 'trap', cells: [3] }],
  };
  const whole = {
    version: 6,
    viewer: 'gm',
    view: 'gm',
    zones: [
      {
        id: 'z',
        kind: 'secret',
        name: 'Nota',
        dc: null,
        skillId: null,
        cells: [3],
        marks: [{ tokenId: 't', score: 12, dc: 15, found: false }],
      },
    ],
  };

  test('calls board/secrets with the board and the viewer, and nothing else', async () => {
    const { gateway, calls } = fakeApi({ data: found });
    await gateway.secrets({ ...ASK, extra: 1 } as never);
    expect(calls).toStrictEqual([
      { name: 'board/secrets', body: { boardId: 'b', viewer: 'party' } },
    ]);
  });

  test('reads either view as the answer says it is', async () => {
    expect(await fakeApi({ data: found }).gateway.secrets(ASK)).toStrictEqual({
      ok: true,
      value: found,
    });
    expect(
      await fakeApi({ data: whole }).gateway.secrets({ boardId: 'b', viewer: 'gm' }),
    ).toStrictEqual({
      ok: true,
      value: whole,
    });
  });

  test('does not trust an answer that is not exactly one of the views', async () => {
    for (const data of [
      null,
      {},
      { ...found, view: 'party' },
      { ...found, extra: 1 },
      { ...whole, view: 'found' },
    ]) {
      expect(await fakeApi({ data }).gateway.secrets(ASK)).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });

  test('reads the code of a refusal, and the network', async () => {
    expect(
      await fakeApi({ error: httpError({ error: 'board_not_found' }) }).gateway.secrets(ASK),
    ).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await fakeApi({ throws: new TypeError('x') }).gateway.secrets(ASK)).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});
