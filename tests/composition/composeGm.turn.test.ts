import { createHash } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import type {
  GameMasterAI,
  GameMasterRequest,
  GameMasterResult,
} from '../../src/application/ai/GameMasterAI';
import { GM_TOOLS_IN_PLAY } from '../../src/application/ai/gmTools';
import { packMap } from '../../src/application/board/mapCodec';
import { toColumns } from '../../src/application/character/characterDto';
import {
  combatFor,
  combatStatsFor,
  composeGm,
  type GmCompositionDeps,
  homebrewFor,
  maxHitPointsFor,
  movementFor,
  perceptionFor,
  visionFor,
} from '../../src/composition/composeGm';
import type { PriceTable } from '../../src/domain/ai/CostLedger';
import { computeCommitment } from '../../src/domain/dice/commitment';
import { srdCombatStats } from '../../src/domain/mechanics/srd/combatStats';
import { srdMaxHitPoints } from '../../src/domain/mechanics/srd/sheetHitPoints';
import { srdCombat } from '../../src/domain/mechanics/srd/srdCombat';
import { srdHomebrew } from '../../src/domain/mechanics/srd/srdHomebrew';
import { srdMovement } from '../../src/domain/mechanics/srd/srdMovement';
import { srdPerception } from '../../src/domain/mechanics/srd/srdPerception';
import { srdVision } from '../../src/domain/mechanics/srd/srdVision';
import { DEFAULT_LIMITS } from '../../src/server/ai/budget';
import { DEFAULT_TURN_LIMITS } from '../../src/server/ai/gmTurnHandler';
import type { NewAiCall, SpendReserver } from '../../src/server/ai/ports';
import { full } from '../application/ai/contextFixtures';
import { openMap } from '../domain/board/moveFixtures';
import { makeCharacter } from '../domain/character/characterFixtures';
import { createFakeSpendReserver } from '../fakes/fakeSpendReserver';
import { createFakeTelemetry } from '../fakes/fakeTelemetry';
import { noCreatures, noText } from '../server/ai/noDossier';

const USER = 'd0000000-0000-4000-8000-000000000001';
const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const BOARD = 'b0000000-0000-4000-8000-000000000001';
const PROPOSAL = '33333333-3333-4333-8333-333333333333';
const COMBAT = 'f0000000-0000-4000-8000-000000000001';
const TOKEN = 'a0000000-0000-4000-8000-000000000001';
const COMPANION_SCENE = {
  tokenId: TOKEN,
  characterId: 'ch1',
  blocks: [{ kind: 'rules' as const, content: 'Your personality: "Refunfuña".', cacheable: false }],
};
const JWT = 'aaa.bbb.ccc';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const PRICES: PriceTable = {
  takenOn: '2026-12-13',
  source: 'test',
  models: { 'test-model': { input: 1_000_000, output: 2_000_000, cacheRead: 0, cacheWrite: 0 } },
};

const usage = { inputTokens: 3, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };

const answer = (over: Record<string, unknown>): GameMasterResult => ({
  ok: true,
  turn: {
    narration: [{ kind: 'narration', text: 'La puerta cruje.' }],
    toolCalls: [],
    usage: { ...usage, model: 'test-model' },
    ...over,
  },
});

const { schemaVersion, data } = toColumns(makeCharacter({ id: 'ch1', name: 'Kaela' }));
const SHEET = { id: 'ch1', schema_version: schemaVersion, data, updated_at: 't' };

function fakeAdmin(profileId: string, hiddenFoe = false, inCombat = false) {
  const tables: string[] = [];
  const rolls: Record<string, unknown>[] = [];
  const hidden: { roll: Record<string, unknown>; secret: Record<string, unknown> }[] = [];
  const moves: Record<string, unknown>[] = [];
  const patches: Record<string, unknown>[] = [];
  const events: Record<string, unknown>[] = [];
  const effects: Record<string, unknown>[] = [];
  const applied: Record<string, unknown>[] = [];
  const searches: Record<string, unknown>[] = [];
  const gifts: Record<string, Record<string, unknown>>[] = [];
  const proposal = {
    id: PROPOSAL,
    campaign_id: CAMPAIGN,
    board_id: BOARD,
    requested_by: USER,
    input: null,
    blocks: [],
    calls: [] as unknown[],
    names: {},
    status: 'pending',
    created_at: '2026-12-13T00:00:00+00:00',
    decided_at: null,
  };
  const done = <T>(data: T) => Promise.resolve({ data, error: null });
  const row = {
    id: BOARD,
    campaign_id: CAMPAIGN,
    version: 4,
    schema_version: 3,
    background_asset_id: null,
    board_secrets: { data: JSON.parse(JSON.stringify(packMap(openMap(8, 5)))) },
    campaigns: { profile_id: profileId },
  };
  const token = {
    id: TOKEN,
    side: 'foe',
    owner_id: null,
    character_id: null,
    x: 1,
    y: 1,
    size: 1,
    category: 'medium',
    label: 'Ogro',
    speed_feet: 30,
    light: null,
    visible_to_party: !hiddenFoe,
    hidden: hiddenFoe,
    hp_current: 20,
    hp_max: 20,
  };
  const query = (maybe: unknown, inner?: () => unknown) => {
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: (column: string) => (inner && column === 'board_id' ? inner() : chain),
      maybeSingle: () => done(maybe),
    };
    return chain;
  };
  const admin = {
    from(table: string) {
      tables.push(table);
      if (table === 'campaign_members') return query({ role: 'gm' });
      if (table === 'boards') return query(row);
      if (table === 'campaigns') {
        return query({ owner_id: USER, profile_id: profileId, active_board_id: BOARD });
      }
      if (table === 'seat_characters') {
        const campaigns = { title: 'La mina', profile_id: profileId };
        return query({ campaign_seats: { campaigns } });
      }
      if (table === 'characters') return query({ profile_id: profileId, ...SHEET });
      if (table === 'gm_proposals') return query(proposal);
      if (table === 'campaign_days') return query({ day: 4 });
      if (table === 'game_events') {
        const chain: Record<string, unknown> = {
          select: () => chain,
          eq: () => chain,
          limit: () => done([]),
        };
        return chain;
      }
      if (table === 'tokens') return query(null, () => done([token]));
      if (table === 'fog') return query(null);
      if (table === 'board_secret_marks') return query(null, () => done([]));
      if (table === 'combats') {
        return query(
          inCombat
            ? {
                id: COMBAT,
                campaign_id: CAMPAIGN,
                board_id: BOARD,
                round: 2,
                turn_position: 1,
                version: 3,
              }
            : null,
        );
      }
      if (table === 'combatants') {
        const chain: Record<string, unknown> = {
          select: () => chain,
          eq: () => chain,
          order: () =>
            done([
              {
                token_id: TOKEN,
                position: 1,
                initiative: 12,
                initiative_bonus: 0,
                surprised: false,
                controller: 'gm',
                seat_id: null,
                moved_feet: 10,
                dashes: 0,
                action_used: false,
                bonus_used: false,
                attacks_made: 0,
                disengaged: false,
                dodging: false,
                reaction_used: false,
              },
            ]),
        };
        return chain;
      }
      if (table === 'rolls') {
        return {
          ...query(null),
          insert: (roll: Record<string, unknown>) => {
            rolls.push(roll);
            return {
              select: () => ({
                single: () => done({ ...roll, id: 'roll-1', created_at: '2026-12-13T00:00:00Z' }),
              }),
            };
          },
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
    rpc(fn: string, args: Record<string, Record<string, unknown>>) {
      if (fn === 'board_apply_move') {
        moves.push(args);
        return done(5);
      }
      if (fn === 'board_apply_patch') {
        patches.push(args);
        return done(5);
      }
      if (fn === 'board_apply_effects') {
        effects.push(args);
        return done({ applied: true });
      }
      if (fn === 'combat_apply') {
        applied.push(args);
        return done({ applied: true });
      }
      if (fn === 'board_search') {
        searches.push(args);
        return done({ applied: true, board_version: 5 });
      }
      if (fn === 'homebrew_give') {
        gifts.push(args);
        return done(null);
      }
      if (fn === 'approve_gm_proposal') return done(true);
      if (fn === 'append_game_event') {
        events.push(args);
        return done({ seq: events.length });
      }
      hidden.push({ roll: args.p_roll as Record<string, unknown>, secret: args.p_secret as never });
      return done({ ...args.p_roll, created_at: '2026-12-13T00:00:00Z' });
    },
  };
  return {
    admin: admin as unknown as GmCompositionDeps['admin'],
    tables,
    rolls,
    hidden,
    moves,
    patches,
    events,
    effects,
    applied,
    searches,
    gifts,
    proposal,
  };
}

function setup(options: {
  inCombat?: boolean;
  profile?: string;
  steps: GameMasterResult[];
  ledgerFails?: boolean;
  hiddenFoe?: boolean;
  withRules?: boolean;
}) {
  const world = fakeAdmin(options.profile ?? 'srd-5.2', options.hiddenFoe, options.inCombat);
  const requests: GameMasterRequest[] = [];
  const spent: Parameters<SpendReserver['reserve']>[0][] = [];
  const inserted: NewAiCall[] = [];
  const logs: string[] = [];
  const queue = [...options.steps];
  const gm: GameMasterAI = {
    takeTurn: async (request) => {
      requests.push(request);
      return queue.shift() as GameMasterResult;
    },
  };
  const base = createFakeSpendReserver({ settleFails: options.ledgerFails === true });
  const reserver: SpendReserver = {
    async reserve(request) {
      spent.push(request);
      return base.reserve(request);
    },
    async settle(id, call) {
      inserted.push(call);
      return base.settle(id, call);
    },
  };
  const telemetry = createFakeTelemetry();
  const deps: GmCompositionDeps = {
    admin: world.admin,
    gm,
    text: noText,
    creatures: noCreatures,
    profiles: { load: async () => (options.withRules ? full : null) },
    scenes: { load: async () => ({ blocks: [], speakerIds: [], gmMode: 'ia' as const }) },
    companionScenes: { load: async () => COMPANION_SCENE },
    reserver,
    prices: PRICES,
    log: (code) => logs.push(code),
    telemetry,
    authApiFor: () => ({ getUser: async () => ({ data: { user: { id: USER } }, error: null }) }),
    allowedOrigin: 'https://app.example',
    leaseSeconds: 150,
    ambientScripts: [],
    modelConfigured: true,
  };
  const handle = composeGm(deps);
  const play = async () => {
    const before = Date.now();
    const response = await handle(
      new Request('http://gm.local/', {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify({ campaignId: CAMPAIGN, boardId: BOARD }),
      }),
    );
    return { response, before, after: Date.now() };
  };
  return { ...world, deps, requests, spent, inserted, logs, telemetry, play };
}

const move = { id: 'm', name: 'move_token', arguments: { tokenId: TOKEN, x: 2, y: 1 } };
const roll = (id: string, over: Record<string, unknown>) => ({
  id,
  name: 'request_roll',
  arguments: { characterId: 'ch1', dice: '20d20', reason: 'Prueba', ...over },
});

describe('a whole turn through the composition', () => {
  test('asks the model with the catalogue and an empty scene, and ends when it only narrates', async () => {
    const { play, requests } = setup({ steps: [answer({})] });
    const { response } = await play();
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({
      actor: 'ia',
      steps: 1,
      stop: 'done',
      blocks: [{ kind: 'narration', text: 'La puerta cruje.' }],
      spoke: [],
      tools: [],
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]?.context).toStrictEqual([]);
    expect(requests[0]?.tools).toBe(GM_TOOLS_IN_PLAY);
  });

  test('keeps the scene free of speakers: a speech block is refused and the model is told', async () => {
    const speech = [{ kind: 'speech', speakerId: 'npc-1', text: 'Hola.' }];
    const { play, requests } = setup({ steps: [answer({ narration: speech }), answer({})] });
    const { response } = await play();
    expect((await response.json()).steps).toBe(2);
    expect(requests[1]?.context).toStrictEqual([
      {
        kind: 'turns',
        content: expect.stringMatching(
          /Step 1:\n- narration refused: block 0: speaker is not in the scene$/,
        ),
        cacheable: false,
      },
    ]);
  });

  test('moves a token under the rules of the SRD profile and saves the sight it gives', async () => {
    const { play, moves, tables } = setup({ steps: [answer({ toolCalls: [move] }), answer({})] });
    const { response } = await play();
    const body = await response.json();
    expect(body.tools).toStrictEqual([
      { id: 'm', name: 'move_token', ok: true, data: { version: 5, cost: 5 } },
    ]);
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({
      p_board_id: BOARD,
      p_token_id: TOKEN,
      p_x: 2,
      p_y: 1,
      p_version: 4,
    });
    expect(tables.filter((table) => table === 'boards')).toHaveLength(3);
  });

  test('has a token look on purpose through the search of the table, as the game master', async () => {
    const { play, searches, rolls } = setup({
      withRules: true,
      steps: [
        answer({ toolCalls: [{ id: 's', name: 'search', arguments: { tokenId: TOKEN } }] }),
        answer({}),
      ],
    });
    const { response } = await play();
    const [search] = (await response.json()).tools;
    expect(search).toMatchObject({ id: 's', name: 'search', ok: true });
    expect(Object.keys(search.data).sort()).toStrictEqual(['found', 'total']);
    expect(search.data.found).toBe(false);
    expect(searches).toHaveLength(1);
    expect(searches[0]).toMatchObject({
      p_board: BOARD,
      p_token_id: TOKEN,
      p_board_version: 4,
      p_bump: false,
    });
    expect(searches[0]?.p_events).toMatchObject([
      { actor_kind: 'ai_gm', kind: 'combat_roll', body: { what: 'check', label: 'Buscar' } },
    ]);
    expect(rolls).toHaveLength(1);
  });

  test('makes an item for a character, dated today', async () => {
    const give = {
      id: 'g',
      name: 'give_homebrew',
      arguments: {
        characterId: 'ch1',
        name: 'Colmillo',
        baseItemId: 'scimitar',
        attackBonus: 1,
        purpose: 'La forjó Brom.',
      },
    };
    const { play, gifts } = setup({
      withRules: true,
      steps: [answer({ toolCalls: [give] }), answer({})],
    });
    const { response, before, after } = await play();
    expect((await response.json()).tools).toStrictEqual([
      {
        id: 'g',
        name: 'give_homebrew',
        ok: true,
        data: { item: 'Colmillo', character: 'Kaela' },
      },
    ]);
    const [gift] = gifts;
    expect(gift).toMatchObject({ p_campaign: CAMPAIGN, p_character: 'ch1' });
    const days = [before, after].map((at) => new Date(at).toISOString().slice(0, 10));
    expect(days).toContain(gift?.p_item?.madeOn);
  });

  test('spends the feet of the turn when the token it moves is in a combat', async () => {
    const { play, moves } = setup({
      inCombat: true,
      steps: [answer({ toolCalls: [move] }), answer({})],
    });
    const { response } = await play();
    expect((await response.json()).tools).toStrictEqual([
      { id: 'm', name: 'move_token', ok: true, data: { version: 5, cost: 5 } },
    ]);
    expect(moves[0]).toMatchObject({ p_combat: COMBAT, p_round: 2, p_position: 1, p_feet: 5 });
  });

  test('shows a hidden foe through the patch handler and saves it', async () => {
    const { play, patches } = setup({
      hiddenFoe: true,
      steps: [
        answer({ toolCalls: [{ id: 'v', name: 'reveal', arguments: { tokenId: TOKEN } }] }),
        answer({}),
      ],
    });
    const { response } = await play();
    expect((await response.json()).tools).toStrictEqual([
      { id: 'v', name: 'reveal', ok: true, data: { version: 5 } },
    ]);
    expect(patches).toHaveLength(1);
    expect(patches[0]).toMatchObject({
      p_board_id: BOARD,
      p_token_id: TOKEN,
      p_hidden: false,
      p_version: 4,
    });
  });

  test('stops at a profile it has no rules for, before the move handler is reached', async () => {
    const { play, moves, tables } = setup({
      profile: 'house-rules',
      steps: [answer({ toolCalls: [move] }), answer({})],
    });
    const { response } = await play();
    expect((await response.json()).tools).toStrictEqual([
      { id: 'm', name: 'move_token', ok: false, code: 'unavailable', data: {} },
    ]);
    expect(moves).toStrictEqual([]);
    expect(tables.filter((table) => table === 'boards')).toHaveLength(2);
  });

  test('rolls from the secure source: twenty d20 do not all come up 1', async () => {
    const { play, rolls, events } = setup({
      steps: [answer({ toolCalls: [roll('r', {})] }), answer({})],
    });
    const { response } = await play();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      p_campaign: CAMPAIGN,
      p_actor_user: USER,
      p_kind: 'roll',
      p_visibility: 'all',
    });
    const [report] = (await response.json()).tools;
    expect(report).toMatchObject({ id: 'r', name: 'request_roll', ok: true });
    expect(report.data.visibility).toBe('public');
    expect(report.data.total).toBeGreaterThan(20);
    expect(report.data.total).toBeLessThanOrEqual(400);
    expect(rolls).toHaveLength(1);
    expect(rolls[0]?.request_key).toMatch(UUID);
    expect(rolls[0]?.actor_id).toBe(USER);
    expect(rolls[0]?.campaign_id).toBe(CAMPAIGN);
    expect(rolls[0]?.anim_seed).toBeGreaterThan(0);
  });

  test('seals a roll for the gm with a SHA-256 commitment and an id of its own', async () => {
    const { play, hidden, events } = setup({
      steps: [answer({ toolCalls: [roll('r', { visibility: 'gm' })] }), answer({})],
    });
    await play();
    expect(hidden).toHaveLength(1);
    expect(events[0]).toMatchObject({ p_kind: 'roll', p_body: { sealed: true } });
    const { roll: sealed, secret } = hidden[0] as (typeof hidden)[number];
    expect(sealed.id).toMatch(UUID);
    expect(secret.roll_id).toBe(sealed.id);
    const sha256 = async (data: Uint8Array) =>
      new Uint8Array(createHash('sha256').update(data).digest());
    expect(sealed.commitment).toBe(
      await computeCommitment(
        sha256,
        sealed.id as string,
        '20d20',
        secret.outcome as never,
        secret.salt as string,
      ),
    );
    expect(sealed.commitment).toMatch(/^[0-9a-f]{64}$/);
  });

  test('records every call under the prices it was given, with the person and the campaign', async () => {
    const { play, inserted, logs } = setup({ steps: [answer({})] });
    await play();
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({
      userId: USER,
      campaignId: CAMPAIGN,
      role: 'gm',
      model: 'test-model',
      inputTokens: 3,
      outputTokens: 5,
      costMicrousd: 13,
    });
    expect(logs).toStrictEqual([]);
  });

  test('says through the log, with a code, that a call could not be recorded, and goes on', async () => {
    const { play, logs, telemetry } = setup({ steps: [answer({})], ledgerFails: true });
    const { response } = await play();
    expect(response.status).toBe(200);
    expect(logs).toStrictEqual(['ledger_unavailable']);
    expect(telemetry.events).toMatchObject([
      { kind: 'ai_call', task: 'gm', model: 'test-model' },
      { kind: 'notice', code: 'ledger_unavailable' },
    ]);
  });

  test('tells the telemetry when the model does not answer', async () => {
    const { play, telemetry } = setup({ steps: [{ ok: false, error: 'timeout' }] });
    await play();
    expect(telemetry.events).toStrictEqual([{ kind: 'ai_failure', task: 'gm', code: 'timeout' }]);
  });

  test('books the estimate of the turn for the person and the table, and settles it as the game master', async () => {
    const { play, spent, inserted } = setup({ steps: [answer({})] });
    await play();
    expect(spent).toStrictEqual([
      {
        userId: USER,
        campaignId: CAMPAIGN,
        estimateMicrousd: DEFAULT_TURN_LIMITS.estimateMicrousd,
        limits: DEFAULT_LIMITS,
      },
    ]);
    expect(inserted.map((call) => [call.userId, call.campaignId, call.role])).toStrictEqual([
      [USER, CAMPAIGN, 'gm'],
    ]);
  });
});

describe('the rule profiles', () => {
  test('the SRD one has its movement, its sight, its perception and its combat, any other has none', () => {
    expect(movementFor('srd-5.2')).toBe(srdMovement);
    expect(visionFor('srd-5.2')).toBe(srdVision);
    expect(movementFor('house-rules')).toBeNull();
    expect(visionFor('house-rules')).toBeNull();
    expect(movementFor('')).toBeNull();
    expect(visionFor('')).toBeNull();
    expect(perceptionFor('srd-5.2')).toBe(srdPerception);
    expect(perceptionFor('house-rules')).toBeNull();
    expect(combatFor('srd-5.2')).toBe(srdCombat);
    expect(combatFor('house-rules')).toBeNull();
    expect(maxHitPointsFor('srd-5.2')).toBe(srdMaxHitPoints);
    expect(maxHitPointsFor('house-rules')).toBeNull();
    expect(combatStatsFor('srd-5.2')).toBe(srdCombatStats);
    expect(combatStatsFor('house-rules')).toBeNull();
    expect(homebrewFor('srd-5.2')).toBe(srdHomebrew);
    expect(homebrewFor('house-rules')).toBeNull();
  });
});

describe('the tools of a fight through the composition', () => {
  const call = (name: string, args: Record<string, unknown>) => ({
    id: 'f1',
    name,
    arguments: { tokenId: TOKEN, ...args },
  });

  test('rolls for a creature with the dice of the table and writes the line in one go', async () => {
    const { play, rolls, effects } = setup({
      steps: [
        answer({ toolCalls: [call('creature_roll', { dice: '1d20', reason: 'Sigilo' })] }),
        answer({}),
      ],
    });
    const { response } = await play();
    const [report] = (await response.json()).tools;
    expect(report).toMatchObject({ id: 'f1', name: 'creature_roll', ok: true });
    expect(rolls).toHaveLength(1);
    expect(effects).toHaveLength(1);
    expect(effects[0]).toMatchObject({
      p_campaign: CAMPAIGN,
      p_board: BOARD,
      p_board_version: 4,
      p_tokens: [],
      p_events: [{ kind: 'combat_roll', actor_kind: 'ai_gm' }],
    });
  });

  test('hurts a creature in a combat through the turn of the combat', async () => {
    const { play, applied, effects } = setup({
      inCombat: true,
      steps: [answer({ toolCalls: [call('apply_damage', { amount: 5 })] }), answer({})],
    });
    const { response } = await play();
    expect((await response.json()).tools).toMatchObject([
      { id: 'f1', ok: true, data: { hitPoints: 15 } },
    ]);
    expect(effects).toHaveLength(0);
    expect(applied).toHaveLength(1);
    expect(applied[0]).toMatchObject({
      p_combat: COMBAT,
      p_round: 2,
      p_position: 1,
      p_tokens: [{ id: TOKEN, hp_current: 15 }],
    });
  });

  test('has an approved proposal ask the rest use case, which refuses a rest in a combat', async () => {
    const world = setup({ inCombat: true, steps: [] });
    world.proposal.calls = [{ id: 'z1', name: 'rest', args: { kind: 'long', day: 4 } }];
    const handle = composeGm({ ...world.deps });
    const response = await handle(
      new Request('http://gm.local/', {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify({
          action: 'approve_proposal',
          campaignId: CAMPAIGN,
          proposalId: PROPOSAL,
        }),
      }),
    );
    expect(await response.json()).toMatchObject({
      tools: [{ id: 'z1', name: 'rest', ok: false, code: 'combat_running' }],
    });
    expect(world.tables).toContain('combats');
  });

  test('has an approved proposal act in the turn of the combat', async () => {
    const world = setup({ inCombat: true, steps: [] });
    world.proposal.calls = [call('take_action', { action: 'dodge' })].map(
      ({ id, name, arguments: args }) => ({ id, name, args }),
    );
    const handle = composeGm({ ...world.deps });
    const response = await handle(
      new Request('http://gm.local/', {
        method: 'POST',
        headers: { Authorization: `Bearer ${JWT}` },
        body: JSON.stringify({
          action: 'approve_proposal',
          campaignId: CAMPAIGN,
          proposalId: PROPOSAL,
        }),
      }),
    );
    expect(await response.json()).toMatchObject({
      tools: [{ id: 'f1', name: 'take_action', ok: true, data: { round: 2, position: 1 } }],
    });
    expect(world.applied).toHaveLength(1);
    expect(world.applied[0]).toMatchObject({
      p_combat: COMBAT,
      p_events: [{ actor_kind: 'ai_gm', kind: 'combat_effect' }],
      p_spent: [{ dodging: true }],
    });
  });
});
