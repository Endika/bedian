import { describe, expect, test } from 'vitest';
import type { ActivateReply } from '../../../src/server/board/activateHandler';
import type { AmbientReply } from '../../../src/server/board/ambientHandler';
import type { BarsReply } from '../../../src/server/board/barsHandler';
import { createBoardHttpHandler, MAX_BODY_BYTES } from '../../../src/server/board/boardHttp';
import type { BorderReply } from '../../../src/server/board/borderHandler';
import type { CopyReply } from '../../../src/server/board/copyHandler';
import type { CreateReply } from '../../../src/server/board/createHandler';
import type { DisguiseReply } from '../../../src/server/board/disguiseHandler';
import type { DoorReply } from '../../../src/server/board/doorHandler';
import type { EdgesReply } from '../../../src/server/board/edgesHandler';
import type { FogReply } from '../../../src/server/board/fogHandler';
import type { GatherReply } from '../../../src/server/board/gatherHandler';
import type { GoToMapReply } from '../../../src/server/board/goToMapHandler';
import type { MoveReply } from '../../../src/server/board/moveHandler';
import type { NoticeDcReply } from '../../../src/server/board/noticeDcHandler';
import type { PatchReply } from '../../../src/server/board/patchHandler';
import type { PlaceReply } from '../../../src/server/board/placeHandler';
import type { PlaceManyReply } from '../../../src/server/board/placeManyHandler';
import type { RemoveCopiesReply } from '../../../src/server/board/removeCopiesHandler';
import type { RemoveReply } from '../../../src/server/board/removeHandler';
import type { RevealReply } from '../../../src/server/board/revealHandler';
import type { RouteReply } from '../../../src/server/board/routeHandler';
import type { SearchReply } from '../../../src/server/board/searchHandler';
import type { SecretActReply } from '../../../src/server/board/secretActHandler';
import type { SecretsReply } from '../../../src/server/board/secretsHandler';
import type { TransferReply } from '../../../src/server/board/transferHandler';
import type { ViewReply } from '../../../src/server/board/viewHandler';
import { boardToken } from './boardFixtures';

const JWT = 'aaa.bbb.ccc';
const ORIGIN = 'https://endika.github.io';

type Options = {
  move?: MoveReply | Error;
  door?: DoorReply | Error;
  view?: ViewReply | Error;
  secrets?: SecretsReply | Error;
  search?: SearchReply | Error;
  secretAct?: SecretActReply | Error;
  create?: CreateReply | Error;
  place?: PlaceReply | Error;
  placeMany?: PlaceManyReply | Error;
  activate?: ActivateReply | Error;
  goToMap?: GoToMapReply | Error;
  transfer?: TransferReply | Error;
  gather?: GatherReply | Error;
  remove?: RemoveReply | Error;
  patch?: PatchReply | Error;
  copy?: CopyReply | Error;
  disguise?: DisguiseReply | Error;
  reveal?: RevealReply | Error;
  bars?: BarsReply | Error;
  border?: BorderReply | Error;
  noticeDc?: NoticeDcReply | Error;
  ambient?: AmbientReply | Error;
  route?: RouteReply | Error;
  fog?: FogReply | Error;
  edges?: EdgesReply | Error;
  removeCopies?: RemoveCopiesReply | Error;
  user?: string | null;
};

function setup({
  move = { ok: true, version: 2, cost: 5, tokens: [] },
  door,
  view = {
    ok: true,
    version: 4,
    viewer: 'party',
    map: {},
    backgroundAssetId: null,
    fog: '',
    tokens: [],
    viewers: [],
  },
  secrets = { ok: true, version: 4, viewer: 'party', view: 'found', zones: [] },
  search = { ok: true, version: 5, total: 14, natural: 12, found: false },
  secretAct = { ok: true },
  create = { ok: true, boardId: 'b1', version: 1 },
  place = { ok: true, version: 9, tokenId: 't9', tokens: [] },
  placeMany = { ok: true, version: 12, tokenIds: ['t1', 't2'], tokens: [] },
  activate = { ok: true, boardId: 'b1' },
  goToMap = { ok: true, boardId: 'b2', created: true },
  transfer = { ok: true, fromBoardId: 'b1', moved: 3, elsewhere: 0, version: 8 },
  gather = { ok: true, version: 9, placed: 4 },
  remove = { ok: true, version: 10, tokens: [] },
  patch = { ok: true, version: 11, tokens: [] },
  disguise = { ok: true, version: 15, tokens: [] },
  reveal = { ok: true, version: 16, tokens: [] },
  bars = { ok: true, version: 19, tokens: [] },
  border = { ok: true, version: 20, tokens: [] },
  noticeDc = { ok: true, version: 22, tokens: [] },
  ambient = { ok: true, version: 21 },
  route = { ok: true, route: [{ x: 1, y: 2 }] },
  fog = { ok: true, version: 17 },
  edges = { ok: true, version: 18, changed: 3 },
  copy = { ok: true, version: 13, tokenIds: ['c1'], tokens: [] },
  removeCopies = { ok: true, version: 14, tokens: [] },
  user = 'ana',
}: Options = {}) {
  const seen: { jwt?: string; user?: string; body?: unknown; route?: string } = {};
  const handle = createBoardHttpHandler({
    allowedOrigin: ORIGIN,
    async authenticate(jwt) {
      seen.jwt = jwt;
      return user;
    },
    async move(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'move' });
      if (move instanceof Error) throw move;
      return move;
    },
    async door(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'door' });
      const reply = door ?? {
        ok: true,
        version: 3,
        edge: { axis: 'vertical', index: 1 },
        state: 'open',
      };
      if (reply instanceof Error) throw reply;
      return reply as DoorReply;
    },
    async view(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'view-as' });
      if (view instanceof Error) throw view;
      return view;
    },
    async secrets(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'secrets' });
      if (secrets instanceof Error) throw secrets;
      return secrets;
    },
    async search(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'search' });
      if (search instanceof Error) throw search;
      return search;
    },
    async secretAct(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'secret-act' });
      if (secretAct instanceof Error) throw secretAct;
      return secretAct;
    },
    async create(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'create' });
      if (create instanceof Error) throw create;
      return create;
    },
    async place(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'place' });
      if (place instanceof Error) throw place;
      return place;
    },
    async placeMany(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'place-many' });
      if (placeMany instanceof Error) throw placeMany;
      return placeMany;
    },
    async goToMap(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'go-to-map' });
      if (goToMap instanceof Error) throw goToMap;
      return goToMap;
    },
    async transfer(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'transfer' });
      if (transfer instanceof Error) throw transfer;
      return transfer;
    },
    async gather(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'gather' });
      if (gather instanceof Error) throw gather;
      return gather;
    },
    async activate(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'activate' });
      if (activate instanceof Error) throw activate;
      return activate;
    },
    async remove(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'remove' });
      if (remove instanceof Error) throw remove;
      return remove;
    },
    async patch(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'patch' });
      if (patch instanceof Error) throw patch;
      return patch;
    },
    async disguise(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'disguise' });
      if (disguise instanceof Error) throw disguise;
      return disguise;
    },
    async bars(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'bars' });
      if (bars instanceof Error) throw bars;
      return bars;
    },
    async border(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'border' });
      if (border instanceof Error) throw border;
      return border;
    },
    async noticeDc(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'notice-dc' });
      if (noticeDc instanceof Error) throw noticeDc;
      return noticeDc;
    },
    async ambient(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'ambient' });
      if (ambient instanceof Error) throw ambient;
      return ambient;
    },
    async route(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'route' });
      if (route instanceof Error) throw route;
      return route;
    },
    async reveal(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'reveal' });
      if (reveal instanceof Error) throw reveal;
      return reveal;
    },
    async edges(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'edges' });
      if (edges instanceof Error) throw edges;
      return edges;
    },
    async fog(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'fog' });
      if (fog instanceof Error) throw fog;
      return fog;
    },
    async copy(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'copy' });
      if (copy instanceof Error) throw copy;
      return copy;
    },
    async removeCopies(userId, body) {
      Object.assign(seen, { user: userId, body, route: 'remove-copies' });
      if (removeCopies instanceof Error) throw removeCopies;
      return removeCopies;
    },
  });
  const call = (path = 'move', init: RequestInit = {}) =>
    handle(
      new Request(`https://x.supabase.co/functions/v1/board/${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify({ hello: 1 }),
        ...init,
      }),
    );
  return { call, seen, handle };
}

describe('a move or door request', () => {
  test('is answered with the reply without its ok flag, for the person of the token', async () => {
    const { call, seen } = setup();
    const response = await call();
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ version: 2, cost: 5, tokens: [] });
    expect(seen).toStrictEqual({ jwt: JWT, user: 'ana', body: { hello: 1 }, route: 'move' });
    expect(response.headers.get('Content-Type')).toBe('application/json');
  });

  test.each([
    'move',
    'view-as',
    'place',
    'place-many',
    'remove',
    'patch',
    'copy',
    'disguise',
    'reveal',
  ] as const)('the tokens of the answer of %s carry their hit points', async (route) => {
    const token = boardToken({ hpCurrent: 3, hpMax: 9, hpState: 'bloodied' });
    const tokens = [token];
    const { call } = setup({
      move: { ok: true, version: 2, cost: 5, tokens },
      view: {
        ok: true,
        version: 4,
        viewer: 'party',
        map: {},
        backgroundAssetId: null,
        fog: '',
        tokens,
        viewers: [],
      },
      place: { ok: true, version: 9, tokenId: 't9', tokens },
      placeMany: { ok: true, version: 9, tokenIds: ['t9'], tokens },
      remove: { ok: true, version: 9, tokens },
      patch: { ok: true, version: 9, tokens },
      copy: { ok: true, version: 9, tokenIds: ['t9'], tokens },
      disguise: { ok: true, version: 9, tokens },
      reveal: { ok: true, version: 9, tokens },
    });
    const { tokens: answered } = (await (await call(route)).json()) as {
      tokens: Record<string, unknown>[];
    };
    expect(answered).toHaveLength(1);
    expect(answered[0]).toMatchObject({
      id: token.id,
      label: token.label,
      hidden: false,
      hpCurrent: 3,
      hpMax: 9,
      hpState: 'bloodied',
    });
  });

  test('the tokens of the answer carry their border colour and their portrait', async () => {
    const tokens = [boardToken({ borderColor: '#12ab9f', portraitAssetId: 'asset-1' })];
    const { call } = setup({ border: { ok: true, version: 9, tokens } });
    const { tokens: answered } = (await (await call('border')).json()) as {
      tokens: Record<string, unknown>[];
    };
    expect(answered[0]).toMatchObject({ borderColor: '#12ab9f', portraitAssetId: 'asset-1' });
  });

  test.each([
    'move',
    'view-as',
    'place',
    'place-many',
    'remove',
    'patch',
    'copy',
    'disguise',
    'reveal',
    'bars',
    'border',
  ] as const)(
    'the tokens of the answer of %s carry their conditions, exhaustion and death saves',
    async (route) => {
      const token = boardToken({
        conditions: ['prone'],
        exhaustion: 2,
        deathSaves: { successes: 1, failures: 2, stable: false },
      });
      const tokens = [token];
      const { call } = setup({
        move: { ok: true, version: 2, cost: 5, tokens },
        view: {
          ok: true,
          version: 4,
          viewer: 'party',
          map: {},
          backgroundAssetId: null,
          fog: '',
          tokens,
          viewers: [],
        },
        place: { ok: true, version: 9, tokenId: 't9', tokens },
        placeMany: { ok: true, version: 9, tokenIds: ['t9'], tokens },
        remove: { ok: true, version: 9, tokens },
        patch: { ok: true, version: 9, tokens },
        copy: { ok: true, version: 9, tokenIds: ['t9'], tokens },
        disguise: { ok: true, version: 9, tokens },
        reveal: { ok: true, version: 9, tokens },
        bars: { ok: true, version: 9, tokens },
        border: { ok: true, version: 9, tokens },
      });
      const { tokens: answered } = (await (await call(route)).json()) as {
        tokens: Record<string, unknown>[];
      };
      expect(answered).toStrictEqual([token]);
    },
  );

  test('an answer with no tokens is left as it is', async () => {
    const { call } = setup();
    expect(await (await call('door')).json()).toMatchObject({ version: expect.any(Number) });
    expect(await (await call('go-to-map')).json()).toStrictEqual({ boardId: 'b2', created: true });
  });

  test('the tokens of the answer carry their bars', async () => {
    const bars = [{ name: 'Magia', current: 1, max: 2, extra: 0, shown: true }, null, null];
    const tokens = [boardToken({ bars })];
    const { call } = setup({ bars: { ok: true, version: 9, tokens } });
    const { tokens: answered } = (await (await call('bars')).json()) as {
      tokens: Record<string, unknown>[];
    };
    expect(answered[0]).toMatchObject({ bars });
  });

  test('to the door route goes to the door handler', async () => {
    const { call, seen } = setup();
    const response = await call('door');
    expect(await response.json()).toStrictEqual({
      version: 3,
      edge: { axis: 'vertical', index: 1 },
      state: 'open',
    });
    expect(seen.route).toBe('door');
  });

  test('to the view-as route goes to the view handler and answers it without its ok flag', async () => {
    const { call, seen } = setup({
      view: {
        ok: true,
        version: 4,
        viewer: 'party',
        map: { width: 1 },
        backgroundAssetId: null,
        fog: 'AA==',
        tokens: [],
        viewers: [],
      },
    });
    const response = await call('view-as');
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({
      version: 4,
      viewer: 'party',
      map: { width: 1 },
      backgroundAssetId: null,
      fog: 'AA==',
      tokens: [],
      viewers: [],
    });
    expect(seen).toStrictEqual({ jwt: JWT, user: 'ana', body: { hello: 1 }, route: 'view-as' });
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['player_not_found', 404],
    ['unavailable', 500],
  ] as const)('a refused view %s is a %i with only its code', async (error, status) => {
    const response = await setup({ view: { ok: false, error } }).call('view-as');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test('to the secrets route goes to the secrets handler and answers it without its ok flag', async () => {
    const zones = [{ id: 'z1', kind: 'trap' as const, cells: [3, 4] }];
    const { call, seen } = setup({
      secrets: { ok: true, version: 6, viewer: 'party', view: 'found', zones },
    });
    const response = await call('secrets');
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({
      version: 6,
      viewer: 'party',
      view: 'found',
      zones,
    });
    expect(seen).toStrictEqual({ jwt: JWT, user: 'ana', body: { hello: 1 }, route: 'secrets' });
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['player_not_found', 404],
  ] as const)('a refused secrets request %s is a %i with only its code', async (error, status) => {
    const response = await setup({ secrets: { ok: false, error } }).call('secrets');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test('to the search route goes to its handler and answers the roll without its ok flag', async () => {
    const { call, seen } = setup();
    const response = await call('search');
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({
      version: 5,
      total: 14,
      natural: 12,
      found: false,
    });
    expect(seen).toStrictEqual({ jwt: JWT, user: 'ana', body: { hello: 1 }, route: 'search' });
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['token_not_found', 404],
    ['not_your_token', 403],
    ['not_your_turn', 403],
    ['cannot_act', 409],
    ['nothing_left', 409],
    ['turn_moved', 409],
    ['conflict', 409],
    ['rate_limited', 429],
    ['unavailable', 500],
  ] as const)('a refused search %s is a %i with only its code', async (error, status) => {
    const response = await setup({ search: { ok: false, error } }).call('search');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test('to the secret-act route goes to its handler and answers it without its ok flag', async () => {
    const { call, seen } = setup();
    const response = await call('secret-act');
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({});
    expect(seen).toStrictEqual({ jwt: JWT, user: 'ana', body: { hello: 1 }, route: 'secret-act' });
  });

  test.each([
    ['invalid_request', 400],
    ['forbidden', 403],
    ['board_not_found', 404],
    ['zone_not_found', 404],
    ['unavailable', 500],
  ] as const)(
    'a refused secret-act request %s is a %i with only its code',
    async (error, status) => {
      const response = await setup({ secretAct: { ok: false, error } }).call('secret-act');
      expect(response.status).toBe(status);
      expect(await response.json()).toStrictEqual({ error });
    },
  );

  test('to the create route goes to the create handler and answers the board without its ok flag', async () => {
    const { call, seen } = setup({ create: { ok: true, boardId: 'b9', version: 1 } });
    const response = await call('create');
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ boardId: 'b9', version: 1 });
    expect(seen).toStrictEqual({ jwt: JWT, user: 'ana', body: { hello: 1 }, route: 'create' });
  });

  test.each([
    ['invalid_request', 400],
    ['campaign_not_found', 404],
    ['map_not_found', 404],
    ['too_many_boards', 409],
    ['map_too_crowded', 409],
    ['unavailable', 500],
  ] as const)('a refused create %s is a %i with only its code', async (error, status) => {
    const response = await setup({ create: { ok: false, error } }).call('create');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test.each([
    ['place', { version: 9, tokenId: 't9', tokens: [] }],
    ['place-many', { version: 12, tokenIds: ['t1', 't2'], tokens: [] }],
    ['activate', { boardId: 'b1' }],
    ['go-to-map', { boardId: 'b2', created: true }],
    ['remove', { version: 10, tokens: [] }],
    ['patch', { version: 11, tokens: [] }],
    ['copy', { version: 13, tokenIds: ['c1'], tokens: [] }],
    ['remove-copies', { version: 14, tokens: [] }],
    ['disguise', { version: 15, tokens: [] }],
    ['reveal', { version: 16, tokens: [] }],
    ['bars', { version: 19, tokens: [] }],
    ['border', { version: 20, tokens: [] }],
    ['notice-dc', { version: 22, tokens: [] }],
    ['fog', { version: 17 }],
    ['edges', { version: 18, changed: 3 }],
  ] as const)(
    'to the %s route goes to its handler and answers without the ok flag',
    async (route, answer) => {
      const { call, seen } = setup();
      const response = await call(route);
      expect(response.status).toBe(200);
      expect(await response.json()).toStrictEqual(answer);
      expect(seen).toStrictEqual({ jwt: JWT, user: 'ana', body: { hello: 1 }, route });
    },
  );

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['owner_not_player', 422],
    ['stale_version', 409],
    ['board_full', 409],
    ['out_of_bounds', 422],
    ['cell_occupied', 422],
    ['unavailable', 500],
  ] as const)('a refused place %s is a %i with only its code', async (error, status) => {
    for (const [option, route] of [
      ['place', 'place'],
      ['placeMany', 'place-many'],
    ] as const) {
      const response = await setup({ [option]: { ok: false, error } }).call(route);
      expect(response.status).toBe(status);
      expect(await response.json()).toStrictEqual({ error });
    }
  });

  test('an ambient walk is answered with its version, and nothing else of the reply', async () => {
    const { call, seen } = setup();
    const response = await call('ambient');
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ version: 21 });
    expect(seen.route).toBe('ambient');
  });

  test('a route is answered with its cells', async () => {
    const { call, seen } = setup();
    const response = await call('route');
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ route: [{ x: 1, y: 2 }] });
    expect(seen.route).toBe('route');
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['token_not_found', 404],
    ['out_of_bounds', 422],
    ['cell_blocked', 422],
    ['unavailable', 500],
  ] as const)('a refused route %s is a %i with only its code', async (error, status) => {
    const response = await setup({ route: { ok: false, error } }).call('route');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['stale_version', 409],
    ['in_combat', 409],
    ['unavailable', 500],
  ] as const)('a refused ambient walk %s is a %i with only its code', async (error, status) => {
    const response = await setup({ ambient: { ok: false, error } }).call('ambient');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['unavailable', 500],
  ] as const)('a refused activate %s is a %i with only its code', async (error, status) => {
    const response = await setup({ activate: { ok: false, error } }).call('activate');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test.each([
    ['invalid_request', 400],
    ['campaign_not_found', 404],
    ['map_not_found', 404],
    ['board_not_found', 404],
    ['too_many_boards', 409],
    ['map_too_crowded', 409],
    ['unavailable', 500],
  ] as const)('a refused go-to-map %s is a %i with only its code', async (error, status) => {
    const response = await setup({ goToMap: { ok: false, error } }).call('go-to-map');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test('a transfer answers what it moved, without its ok', async () => {
    const { call, seen } = setup();
    const response = await call('transfer');
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({
      fromBoardId: 'b1',
      moved: 3,
      elsewhere: 0,
      version: 8,
    });
    expect(seen.route).toBe('transfer');
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['token_not_found', 404],
    ['stale_version', 409],
    ['no_party', 409],
    ['no_room', 409],
    ['board_full', 409],
    ['character_on_board', 409],
    ['unavailable', 500],
  ] as const)('a refused transfer %s is a %i with only its code', async (error, status) => {
    const response = await setup({ transfer: { ok: false, error } }).call('transfer');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test('a gather answers how many it placed and the new version, without its ok', async () => {
    const { call, seen } = setup();
    const response = await call('gather');
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ version: 9, placed: 4 });
    expect(seen.route).toBe('gather');
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['stale_version', 409],
    ['nobody_to_gather', 409],
    ['no_room', 409],
    ['board_full', 409],
    ['owner_not_player', 422],
    ['character_not_cast', 422],
    ['unavailable', 500],
  ] as const)('a refused gather %s is a %i with only its code', async (error, status) => {
    const response = await setup({ gather: { ok: false, error } }).call('gather');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['token_not_found', 404],
    ['owner_not_player', 422],
    ['stale_version', 409],
    ['unavailable', 500],
  ] as const)('a refused remove or patch %s is a %i with only its code', async (error, status) => {
    for (const route of ['remove', 'patch'] as const) {
      const response = await setup({ [route]: { ok: false, error } }).call(route);
      expect(response.status).toBe(status);
      expect(await response.json()).toStrictEqual({ error });
    }
  });

  test.each([
    ['place', 'place'],
    ['placeMany', 'place-many'],
    ['activate', 'activate'],
    ['goToMap', 'go-to-map'],
    ['transfer', 'transfer'],
    ['gather', 'gather'],
    ['remove', 'remove'],
    ['patch', 'patch'],
    ['copy', 'copy'],
    ['removeCopies', 'remove-copies'],
    ['disguise', 'disguise'],
    ['reveal', 'reveal'],
    ['bars', 'bars'],
    ['border', 'border'],
    ['noticeDc', 'notice-dc'],
    ['ambient', 'ambient'],
    ['route', 'route'],
    ['fog', 'fog'],
    ['edges', 'edges'],
  ])('a %s that makes its handler fail answers a generic error', async (option, route) => {
    const response = await setup({ [option]: new Error('tokens table exploded') }).call(route);
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('{"error":"unavailable"}');
  });

  test('a create that makes its handler fail answers a generic error', async () => {
    const response = await setup({ create: new Error('boards table exploded') }).call('create');
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('{"error":"unavailable"}');
  });

  test('a view that makes its handler fail answers a generic error', async () => {
    const response = await setup({ view: new Error('fog table exploded') }).call('view-as');
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('{"error":"unavailable"}');
  });

  test('is routed by the last part of the path, whatever comes before and a slash after', async () => {
    const { handle, seen } = setup();
    const at = (path: string) =>
      handle(
        new Request(`https://x/${path}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${JWT}` },
        }),
      );
    expect((await at('board/door/')).status).toBe(200);
    expect(seen.route).toBe('door');
    expect((await at('move')).status).toBe(200);
    expect(seen.route).toBe('move');
  });

  test.each(['', 'board', 'board/moves', 'board/move/now', 'door/board'])(
    'to the path "%s" is not found, without asking who it is',
    async (path) => {
      const { handle, seen } = setup();
      const response = await handle(new Request(`https://x/${path}`, { method: 'POST' }));
      expect(response.status).toBe(404);
      expect(await response.json()).toStrictEqual({ error: 'not_found' });
      expect(seen.jwt).toBeUndefined();
    },
  );

  test('allows only the web origin and says the answer depends on it', async () => {
    const response = await setup().call();
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(response.headers.get('Vary')).toBe('Origin');
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['token_not_found', 404],
    ['not_your_token', 403],
    ['stale_version', 409],
    ['move_blocked', 422],
    ['not_your_turn', 403],
    ['turn_moved', 409],
    ['must_stand', 409],
    ['unavailable', 500],
  ] as const)('a refused move %s is a %i with only its code', async (error, status) => {
    const response = await setup({ move: { ok: false, error } }).call();
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['token_not_found', 404],
    ['not_your_token', 403],
    ['token_linked', 409],
    ['stale_version', 409],
    ['unavailable', 500],
  ] as const)('a refused bars change %s is a %i with only its code', async (error, status) => {
    const response = await setup({ bars: { ok: false, error } }).call('bars');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });
  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['token_not_found', 404],
    ['not_your_token', 403],
    ['token_linked', 409],
    ['stale_version', 409],
    ['unavailable', 500],
  ] as const)('a refused border change %s is a %i with only its code', async (error, status) => {
    const response = await setup({ border: { ok: false, error } }).call('border');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['token_not_found', 404],
    ['stale_version', 409],
    ['unavailable', 500],
  ] as const)(
    'a refused change of the difficulty to notice %s is a %i with only its code',
    async (error, status) => {
      const response = await setup({ noticeDc: { ok: false, error } }).call('notice-dc');
      expect(response.status).toBe(status);
      expect(await response.json()).toStrictEqual({ error });
    },
  );

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['forbidden', 403],
    ['out_of_bounds', 422],
    ['stale_version', 409],
    ['unavailable', 500],
  ] as const)('a refused fog stroke %s is a %i with only its code', async (error, status) => {
    const response = await setup({ fog: { ok: false, error } }).call('fog');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['out_of_bounds', 422],
    ['stale_version', 409],
    ['unavailable', 500],
  ] as const)('a refused edges change %s is a %i with only its code', async (error, status) => {
    const response = await setup({ edges: { ok: false, error } }).call('edges');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test('a move that breaks a rule is a 422 with the rule and the step, and no text', async () => {
    const response = await setup({
      move: { ok: false, error: 'move_refused', reason: 'blocked_by_wall', step: 2 },
    }).call();
    expect(response.status).toBe(422);
    expect(await response.json()).toStrictEqual({
      error: 'move_refused',
      reason: 'blocked_by_wall',
      step: 2,
    });
  });

  test.each([
    ['invalid_request', 400],
    ['board_not_found', 404],
    ['too_far_from_door', 403],
    ['not_a_door', 422],
    ['door_locked', 422],
    ['forbidden', 403],
    ['not_a_secret_door', 422],
    ['stale_version', 409],
    ['unavailable', 500],
  ] as const)('a refused door %s is a %i with only its code', async (error, status) => {
    const response = await setup({ door: { ok: false, error } }).call('door');
    expect(response.status).toBe(status);
    expect(await response.json()).toStrictEqual({ error });
  });

  test('only POST is answered, and OPTIONS is the preflight', async () => {
    const { handle } = setup();
    const get = await handle(new Request('https://x/board/move', { method: 'GET' }));
    expect(get.status).toBe(405);
    expect(await get.json()).toStrictEqual({ error: 'method_not_allowed' });
    const options = await handle(new Request('https://x/board/move', { method: 'OPTIONS' }));
    expect(options.status).toBe(204);
    expect(options.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS');
  });

  test('without a token, or with one that is not a bearer of three parts, is unauthorized', async () => {
    for (const headers of [
      {},
      { Authorization: 'Bearer nope' },
      { Authorization: JWT },
      { Authorization: 'Bearer a.b' },
    ]) {
      const { call, seen } = setup();
      const response = await call('move', { headers });
      expect(response.status).toBe(401);
      expect(await response.json()).toStrictEqual({ error: 'unauthorized' });
      expect(seen.user).toBeUndefined();
    }
  });

  test('with a token that is not a session is unauthorized', async () => {
    const { call, seen } = setup({ user: null });
    expect((await call()).status).toBe(401);
    expect(seen.user).toBeUndefined();
  });

  test('with a body that is not JSON reaches the handler as null', async () => {
    const { call, seen } = setup({ move: { ok: false, error: 'invalid_request' } });
    const response = await call('move', { body: '{nope' });
    expect(seen.body).toBeNull();
    expect(response.status).toBe(400);
  });

  test('that makes a handler fail answers a generic error with nothing inside', async () => {
    const move = await setup({ move: new Error('relation "tokens" has a secret in it') }).call();
    expect(move.status).toBe(500);
    expect(await move.text()).toBe('{"error":"unavailable"}');
    const door = await setup({ door: new Error('supabase said no') }).call('door');
    expect(await door.text()).toBe('{"error":"unavailable"}');
  });

  test('that makes the authentication fail answers the same generic error', async () => {
    const handle = createBoardHttpHandler({
      allowedOrigin: ORIGIN,
      authenticate: async () => {
        throw new Error('network down');
      },
      move: async () => ({ ok: false, error: 'unavailable' }),
      door: async () => ({ ok: false, error: 'unavailable' }),
      view: async () => ({ ok: false, error: 'unavailable' }),
      secrets: async () => ({ ok: false, error: 'board_not_found' }),
      search: async () => ({ ok: false, error: 'unavailable' }),
      secretAct: async () => ({ ok: false, error: 'unavailable' }),
      create: async () => ({ ok: false, error: 'unavailable' }),
      place: async () => ({ ok: false, error: 'unavailable' }),
      placeMany: async () => ({ ok: false, error: 'unavailable' }),
      activate: async () => ({ ok: false, error: 'unavailable' }),
      goToMap: async () => ({ ok: false, error: 'unavailable' }),
      transfer: async () => ({ ok: false, error: 'unavailable' }),
      gather: async () => ({ ok: false, error: 'unavailable' }),
      remove: async () => ({ ok: false, error: 'unavailable' }),
      patch: async () => ({ ok: false, error: 'unavailable' }),
      copy: async () => ({ ok: false, error: 'unavailable' }),
      disguise: async () => ({ ok: false, error: 'unavailable' }),
      reveal: async () => ({ ok: false, error: 'unavailable' }),
      bars: async () => ({ ok: false, error: 'unavailable' }),
      border: async () => ({ ok: false, error: 'unavailable' }),
      noticeDc: async () => ({ ok: false, error: 'unavailable' }),
      ambient: async () => ({ ok: false, error: 'unavailable' }),
      route: async () => ({ ok: false, error: 'unavailable' }),
      fog: async () => ({ ok: false, error: 'unavailable' }),
      edges: async () => ({ ok: false, error: 'unavailable' }),
      removeCopies: async () => ({ ok: false, error: 'unavailable' }),
    });
    const response = await handle(
      new Request('https://x/board/move', {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
      }),
    );
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('{"error":"unavailable"}');
  });
});

describe('the size of the body', () => {
  test('is at most 16 KiB, as read or as declared', async () => {
    expect(MAX_BODY_BYTES).toBe(16384);
    const exact = `{"p":"${'x'.repeat(MAX_BODY_BYTES - 8)}"}`;
    const { call, seen } = setup();
    expect((await call('move', { body: exact })).status).toBe(200);
    expect(seen.body).toStrictEqual({ p: 'x'.repeat(MAX_BODY_BYTES - 8) });
    const over = setup();
    const refused = await over.call('door', { body: `${exact}  ` });
    expect(refused.status).toBe(413);
    expect(await refused.json()).toStrictEqual({ error: 'payload_too_large' });
    expect(over.seen.user).toBeUndefined();
    const declared = await setup().call('move', {
      body: 'x',
      headers: { Authorization: `Bearer ${JWT}`, 'Content-Length': String(MAX_BODY_BYTES + 1) },
    });
    expect(declared.status).toBe(413);
  });
});
