import { describe, expect, test } from 'vitest';
import type { GameMasterResult } from '../../src/application/ai/GameMasterAI';
import { packMap, toColumns } from '../../src/application/board/mapCodec';
import { composeGm } from '../../src/composition/composeGm';
import type { GmCompositionDeps } from '../../src/composition/GmCompositionDeps';
import type { PriceTable } from '../../src/domain/ai/CostLedger';
import type { GridMap } from '../../src/domain/board/GridMap';
import type { RuleProfile } from '../../src/domain/rules/RuleProfile';
import { silentTelemetry } from '../../src/server/telemetry/Telemetry';
import { openMap } from '../domain/board/moveFixtures';
import {
  asJson,
  id as dossierId,
  makeDossier,
  makeLinkedDossier,
} from '../domain/campaign/dossier/dossierFixtures';
import { createFakeSpendReserver } from '../fakes/fakeSpendReserver';
import { storedToken } from '../fakes/storedToken';
import { noCreatures, noText } from '../server/ai/noDossier';

const USER = 'd0000000-0000-4000-8000-000000000001';
const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const FROM = 'b0000000-0000-4000-8000-000000000001';
const NEW = 'b0000000-0000-4000-8000-000000000002';
const EXISTING = 'b0000000-0000-4000-8000-000000000003';
const HERO = 'a0000000-0000-4000-8000-000000000001';
const LIBRARY_TOKEN = 'a0000000-0000-4000-8000-000000000009';
const PLACE = dossierId(2);
const MAP = dossierId(90);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const PRICES: PriceTable = {
  takenOn: '2026-12-13',
  source: 'test',
  models: { 'test-model': { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 } },
};
const usage = { inputTokens: 3, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
const answer = (toolCalls: unknown[]): GameMasterResult =>
  ({
    ok: true,
    turn: {
      narration: [{ kind: 'narration', text: 'El camino se abre.' }],
      toolCalls,
      usage: { ...usage, model: 'test-model' },
    },
  }) as GameMasterResult;

const goTo = (placeId: string, companionIds?: string[]) => ({
  id: 'g',
  name: 'go_to_place',
  arguments: { placeId, leaveBy: 'inside', ...(companionIds && { companionIds }) },
});

const tokenRow = (over: Parameters<typeof storedToken>[0]) =>
  storedToken({ id: HERO, owner_id: USER, y: 1, ...over });

const boardRow = (boardId: string, version: number, map = openMap(8, 5)) => ({
  id: boardId,
  campaign_id: CAMPAIGN,
  version,
  schema_version: 3,
  background_asset_id: null,
  board_secrets: { data: JSON.parse(JSON.stringify(packMap(map))) },
  campaigns: { profile_id: 'srd-5.2', active_board_id: null },
});

function fakeAdmin(
  existing: string | null,
  dossier = makeLinkedDossier(),
  from: GridMap = openMap(8, 5),
) {
  const asked: unknown[][] = [];
  const rpcs: { fn: string; args: Record<string, unknown> }[] = [];
  const library = toColumns({
    ...openMap(8, 5),
    tokens: [
      {
        id: LIBRARY_TOKEN,
        x: 3,
        y: 2,
        size: 1,
        category: 'medium',
        label: 'Esqueleto',
        kind: 'monster',
        side: 'foe',
        hidden: false,
        monsterId: null,
        ownerId: null,
      },
    ],
  });
  const rowsOf: Record<string, unknown[]> = {
    [FROM]: [tokenRow({})],
    [NEW]: [],
    [EXISTING]: [],
  };
  const boardsById: Record<string, unknown> = {
    [FROM]: boardRow(FROM, 4, from),
    [NEW]: boardRow(NEW, 1),
    [EXISTING]: boardRow(EXISTING, 7),
  };
  const done = <T>(data: T) => Promise.resolve({ data, error: null });
  const query = (table: string) => {
    let boardId = '';
    let party = false;
    const chain: Record<string, unknown> = {
      select: (cols: string) => {
        asked.push([table, 'select', cols]);
        return chain;
      },
      eq: (column: string, value: unknown) => {
        asked.push([table, 'eq', column, value]);
        if (table === 'place_townsfolk') return done([]);
        if (column === 'id') boardId = value as string;
        if (table === 'tokens') return done(rowsOf[value as string]);
        return chain;
      },
      neq: (column: string, value: unknown) => {
        asked.push([table, 'neq', column, value]);
        party = true;
        return chain;
      },
      or: () => chain,
      order: () => (party ? done([{ id: FROM }]) : chain),
      limit: () => done(existing === null ? [] : [{ id: existing }]),
      maybeSingle: () => {
        if (table === 'campaign_members') return done({ role: 'gm' });
        if (table === 'campaign_dossiers') return done({ data: asJson(dossier) });
        if (table === 'campaigns') return done({ profile_id: 'srd-5.2' });
        if (table === 'maps') {
          return done({
            id: MAP,
            name: 'Cripta del pantano',
            schema_version: library.schemaVersion,
            data: JSON.parse(JSON.stringify(library.data)),
            background_asset_id: null,
            updated_at: '2026-12-14T10:00:00.000Z',
          });
        }
        if (table === 'boards') return done(boardsById[boardId]);
        if (table === 'fog' || table === 'combats') return done(null);
        throw new Error(`unexpected table ${table}`);
      },
    };
    return chain;
  };
  const admin = {
    from: (table: string) => query(table),
    rpc(fn: string, args: Record<string, unknown>) {
      rpcs.push({ fn, args });
      if (fn === 'board_create_once') return done({ id: NEW, version: 1 });
      if (fn === 'board_activate') return done(null);
      if (fn === 'board_apply_move') return done(5);
      if (fn === 'board_apply_transfer') return done({ from_version: 5, to_version: 2 });
      if (fn === 'board_apply_place_many') return done(3);
      if (fn === 'append_game_event') return done({ seq: 1 });
      throw new Error(`unexpected rpc ${fn}`);
    },
  };
  return { admin: admin as unknown as GmCompositionDeps['admin'], asked, rpcs };
}

async function travel(
  existing: string | null,
  placeId = PLACE,
  profiles: GmCompositionDeps['profiles'] = { load: async () => null },
  dossier = makeLinkedDossier(),
  companionIds?: string[],
  call: object = goTo(placeId, companionIds),
  from?: GridMap,
) {
  const world = fakeAdmin(existing, dossier, from);
  const requests: { context: unknown }[] = [];
  const queue = [answer([call]), answer([])];
  const handle = composeGm({
    admin: world.admin,
    gm: {
      takeTurn: async (request) => {
        requests.push(request);
        return queue.shift() as GameMasterResult;
      },
    },
    text: noText,
    creatures: noCreatures,
    profiles,
    scenes: { load: async () => ({ blocks: [], speakerIds: [], gmMode: 'ia' as const }) },
    companionScenes: { load: async () => null },
    reserver: createFakeSpendReserver(),
    prices: PRICES,
    log: () => {},
    telemetry: silentTelemetry,
    authApiFor: () => ({ getUser: async () => ({ data: { user: { id: USER } }, error: null }) }),
    allowedOrigin: 'https://app.example',
    leaseSeconds: 150,
    ambientScripts: [],
    background: () => {},
    modelConfigured: true,
  });
  const response = await handle(
    new Request('http://gm.local/', {
      method: 'POST',
      headers: { Authorization: 'Bearer aaa.bbb.ccc' },
      body: JSON.stringify({ campaignId: CAMPAIGN, boardId: FROM }),
    }),
  );
  return { ...world, requests, body: await response.json() };
}

describe('go_to_place through the whole game master turn', () => {
  test('makes the board of the place from the map of the library, activates it and brings the party', async () => {
    const { body, asked, rpcs, requests } = await travel(null);
    expect(body.tools).toStrictEqual([
      {
        id: 'g',
        name: 'go_to_place',
        ok: true,
        data: {
          boardId: NEW,
          created: true,
          moved: 1,
          whereNote: expect.any(String),
          hiddenFoes: 0,
          missingFoes: 3,
          people: 1,
          missingPeople: 0,
        },
      },
    ]);
    expect(asked).toContainEqual(['campaign_dossiers', 'eq', 'campaign_id', CAMPAIGN]);
    expect(asked).toContainEqual(['boards', 'eq', 'source_map_id', MAP]);
    expect(asked).toContainEqual(['maps', 'eq', 'id', MAP]);
    expect(asked).toContainEqual(['maps', 'eq', 'owner_id', USER]);
    expect(asked).toContainEqual(['campaigns', 'eq', 'id', CAMPAIGN]);
    expect(asked).toContainEqual(['boards', 'neq', 'id', NEW]);

    const [create, activate, transfer] = rpcs.filter(({ fn }) => fn !== 'append_game_event');
    expect(create?.fn).toBe('board_create_once');
    expect(create?.args).toMatchObject({
      p_campaign_id: CAMPAIGN,
      p_name: 'Cripta del pantano',
      p_source_map_id: MAP,
    });
    const tokens = create?.args.p_tokens as { id: string; label: string }[];
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.label).toBe('Esqueleto');
    expect(tokens[0]?.id).toMatch(UUID);
    expect(tokens[0]?.id).not.toBe(LIBRARY_TOKEN);
    expect(activate).toStrictEqual({ fn: 'board_activate', args: { p_board_id: NEW } });
    expect(transfer?.fn).toBe('board_apply_transfer');
    expect(transfer?.args).toMatchObject({
      p_from: FROM,
      p_from_version: 4,
      p_to: NEW,
      p_to_version: 1,
      p_moves: [{ id: HERO, x: expect.any(Number), y: expect.any(Number) }],
    });
    expect(JSON.stringify(requests[1]?.context)).toContain(NEW);
  });

  test('looks for the way back to a place the party has been to', async () => {
    const map = { ...openMap(8, 5), passages: [{ to: EXISTING, x: 6, y: 4 }] };
    const args = [PLACE, undefined, undefined, undefined, undefined] as const;
    const { rpcs } = await travel(EXISTING, ...args, map);
    expect(rpcs.find(({ fn }) => fn === 'board_apply_move')?.args).toMatchObject({
      p_token_id: HERO,
      p_x: 6,
      p_y: 4,
    });
  });

  test('says that a place is not one of the campaign', async () => {
    const { body } = await travel(EXISTING, dossierId(77));
    expect(body.tools).toMatchObject([{ ok: false, code: 'place_not_found' }]);
  });

  test('keeps who goes along with the request for the map', async () => {
    const { rpcs } = await travel(null, PLACE, undefined, makeDossier(), [HERO]);
    expect(rpcs.find(({ args }) => args.p_kind === 'map_wanted')?.args.p_body).toStrictEqual({
      place_id: PLACE,
      companion_ids: [HERO],
    });
  });

  test('asks the game master alone for the map of a place that has none', async () => {
    const { rpcs, body } = await travel(null, PLACE, undefined, makeDossier());
    expect(body.tools).toMatchObject([{ ok: false, code: 'place_has_no_map' }]);
    expect(rpcs.find(({ args }) => args.p_kind === 'map_wanted')).toStrictEqual({
      fn: 'append_game_event',
      args: expect.objectContaining({
        p_campaign: CAMPAIGN,
        p_actor_kind: 'ai_gm',
        p_visibility: 'gm',
        p_audience: null,
        p_body: { place_id: PLACE },
        p_request_key: null,
      }),
    });
  });

  test('puts the foes and the people of the place on its new board, hidden', async () => {
    const rat = {
      id: 'giant-rat',
      name: 'Rata gigante',
      sizes: ['small'],
      hitPoints: { average: 7 },
    };
    const { body, rpcs } = await travel(null, PLACE, {
      load: async () => ({ monsters: [rat] }) as unknown as RuleProfile,
    });
    expect(body.tools[0].data).toMatchObject({ hiddenFoes: 3, missingFoes: 0 });
    const put = rpcs.find(({ fn }) => fn === 'board_apply_place_many');
    expect(put?.args).toMatchObject({
      p_board_id: NEW,
      p_tokens: [
        { label: 'Marta', side: 'neutral', monster_id: null, hidden: true },
        ...[1, 2, 3].map((n) => ({
          id: expect.stringMatching(UUID),
          label: `Rata gigante ${n}`,
          side: 'foe',
          monster_id: 'giant-rat',
          category: 'small',
          hidden: true,
          hp_max: 7,
        })),
      ],
    });
  });
});

describe('spawn_token through the whole game master turn', () => {
  const bandit = {
    id: 'bandit',
    name: 'Bandido',
    sizes: ['medium'],
    hitPoints: { average: 11 },
    languages: { languageIds: ['common'], description: '' },
  };
  const spawn = (monsters: readonly unknown[] | null) =>
    travel(
      null,
      PLACE,
      { load: async () => (monsters && { monsters }) as unknown as RuleProfile },
      makeLinkedDossier(),
      undefined,
      {
        id: 's',
        name: 'spawn_token',
        arguments: { side: 'foe', label: 'Rufo', creature: 'bandido', x: 5, y: 2 },
      },
    );

  test('puts somebody new on the board of the table, with the hit points of the creature', async () => {
    const { body, rpcs } = await spawn([bandit]);
    expect(body.tools).toMatchObject([
      { ok: true, data: { tokenId: expect.any(String), maySpeak: true } },
    ]);
    expect(rpcs.find(({ fn }) => fn === 'board_apply_place_many')?.args).toMatchObject({
      p_board_id: FROM,
      p_tokens: [
        { label: 'Rufo', side: 'foe', monster_id: 'bandit', x: 5, y: 2, hidden: false, hp_max: 11 },
      ],
    });
  });

  test('knows no creature while the rules cannot be read', async () => {
    expect((await spawn(null)).body.tools).toMatchObject([
      { ok: false, code: 'creature_not_found' },
    ]);
  });
});
