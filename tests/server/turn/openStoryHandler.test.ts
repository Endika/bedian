import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { GmScene } from '../../../src/server/ai/gmPorts';
import { DEFAULT_TURN_LIMITS } from '../../../src/server/ai/gmTurnHandler';
import { uuidFromKey } from '../../../src/server/combat/uuidFromKey';
import type { GameEventStore, NewGameEvent } from '../../../src/server/gamelog/ports';
import {
  ARRIVAL_INSTRUCTION,
  createOpenStoryHandler,
  OPENING_AUTHOR,
  OPENING_INSTRUCTION,
} from '../../../src/server/turn/openStoryHandler';
import { T1 } from '../board/boardFixtures';
import { CAMPAIGN, OWNER, rollCall, say, setup, voice, walk } from './advanceSetup';

const BOARD = 'b0000000-0000-4000-8000-000000000001';
const body = { action: 'open', campaignId: CAMPAIGN };

type Options = Parameters<typeof setup>[0] & {
  begun?: boolean;
  begunThrows?: boolean;
  asked?: number | null;
  appendFails?: number;
  modelConfigured?: boolean;
};

function build(options: Options = {}) {
  const base = setup(options);
  const lookups: string[] = [];
  const appended: NewGameEvent[] = [];
  const events: GameEventStore = {
    async append(event) {
      if (options.appendFails !== undefined && appended.length === options.appendFails) {
        return { ok: false, error: 'unavailable' };
      }
      appended.push(event);
      return {
        ok: true,
        event: {
          seq: appended.length,
          actor_kind: 'ai_gm',
          actor_user_id: null,
          actor_seat_id: null,
          kind: event.kind,
          visibility: 'all',
          body: event.body,
          created_at: '2026-12-20T00:00:00Z',
        },
      };
    },
  };
  const handler = createOpenStoryHandler({
    roles: base.deps.roles,
    turns: base.deps.turns,
    story: {
      async begun(campaignId) {
        lookups.push(campaignId);
        if (options.begunThrows) throw new Error('lookup failed');
        return options.begun ?? false;
      },
      async mapAsked(campaignId) {
        lookups.push(`map:${campaignId}`);
        return options.asked ?? null;
      },
    },
    roundLog: base.deps.roundLog,
    scenes: base.deps.scenes,
    boards: base.deps.boards,
    events,
    gm: base.deps.gm,
    modelConfigured: options.modelConfigured ?? true,
  });
  return { ...base, handler, lookups, appended };
}

describe('the request', () => {
  test('refuses a body that is not an open before it touches anything', async () => {
    const { handler, lookups, requests } = build();
    expect(await handler(OWNER, { action: 'open' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(lookups).toStrictEqual([]);
    expect(requests).toStrictEqual([]);
  });

  test('gives a player and a stranger the same not found, and asks the model nothing', async () => {
    const { handler, lookups, requests, appended } = build();
    for (const user of ['u1', 'stranger']) {
      expect(await handler(user, body)).toStrictEqual({ ok: false, error: 'not_found' });
    }
    expect(lookups).toStrictEqual([]);
    expect(requests).toStrictEqual([]);
    expect(appended).toStrictEqual([]);
  });

  test('says not found for a table with no active board', async () => {
    const { handler, requests } = build({ board: null });
    expect(await handler(OWNER, body)).toStrictEqual({ ok: false, error: 'not_found' });
    expect(requests).toStrictEqual([]);
  });

  test('says not found when the scene cannot be loaded', async () => {
    const { handler, requests } = build({ gmScene: null });
    expect(await handler(OWNER, body)).toStrictEqual({ ok: false, error: 'not_found' });
    expect(requests).toStrictEqual([]);
  });
});

describe('a story that has begun', () => {
  test('answers already_begun and neither reads the scene nor asks the model nor writes', async () => {
    const { handler, lookups, gmLoads, requests, reserved, appended } = build({ begun: true });
    expect(await handler(OWNER, body)).toStrictEqual({ ok: false, error: 'already_begun' });
    expect(lookups).toStrictEqual([CAMPAIGN]);
    expect(gmLoads).toStrictEqual([]);
    expect(requests).toStrictEqual([]);
    expect(reserved).toStrictEqual([]);
    expect(appended).toStrictEqual([]);
  });
});

describe('a table that is not the AI', () => {
  test.each(['copiloto'] as const)(
    'answers human_gm for %s and asks the model nothing',
    async (gmMode) => {
      const gmScene: GmScene = { blocks: [], speakerIds: [], gmMode };
      const { handler, requests, appended } = build({ gmScene });
      expect(await handler(OWNER, body)).toStrictEqual({ ok: false, error: 'human_gm' });
      expect(requests).toStrictEqual([]);
      expect(appended).toStrictEqual([]);
    },
  );

  test('answers unavailable with no model wired, before reading the scene', async () => {
    const { handler, gmLoads } = build({ modelConfigured: false });
    expect(await handler(OWNER, body)).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(gmLoads).toStrictEqual([]);
  });
});

describe('the opening', () => {
  test('reads the scene with the instruction as the only line, and pays as the game master', async () => {
    const { handler, gmLoads, reserved, actors } = build({ steps: [{ narration: say('Hola.') }] });
    await handler(OWNER, body);
    expect(gmLoads).toStrictEqual([
      {
        campaignId: CAMPAIGN,
        boardId: BOARD,
        userId: OWNER,
        input: null,
        turns: [{ author: OPENING_AUTHOR, text: OPENING_INSTRUCTION }],
      },
    ]);
    expect(reserved).toStrictEqual([OWNER]);
    expect(actors).toStrictEqual([{ kind: 'ai_gm' }]);
  });

  test('reads the scene again once somebody has walked', async () => {
    const { handler, gmLoads } = build({
      steps: [{ toolCalls: [walk] }, { narration: say('Hecho.') }],
    });
    await handler(OWNER, body);
    expect(gmLoads).toHaveLength(2);
    expect(gmLoads[1]).toStrictEqual(gmLoads[0]);
  });

  test('keys the rolls of the opening by the campaign', async () => {
    const { handler, rolls } = build({
      steps: [{ toolCalls: [rollCall] }, { narration: say('Hecho.') }],
    });
    await handler(OWNER, body);
    const key = await uuidFromKey(webCryptoSha256, `open:${CAMPAIGN}:1:0`, 0);
    expect(await rolls.findByKey(CAMPAIGN, key)).not.toBeNull();
  });

  test('the instruction tells to open the scene from the hook, the premise, the summary and the place', () => {
    expect(OPENING_AUTHOR).toBe('Sistema');
    for (const part of [
      'hook',
      'premise',
      'summary',
      'place',
      'greet the party',
      'asking what they do',
    ]) {
      expect(OPENING_INSTRUCTION).toContain(part);
    }
  });

  test('records the narration and the voices as the normal path does, for everybody', async () => {
    const { handler, appended } = build({
      steps: [{ narration: [...say('La puerta cruje.'), ...voice(T1, 'Quién va.')] }],
    });
    expect(await handler(OWNER, body)).toStrictEqual({ ok: true, narrated: 2 });
    expect(appended).toStrictEqual([
      {
        campaignId: CAMPAIGN,
        actor: { kind: 'ai_gm' },
        visibility: 'all',
        audienceUserId: null,
        requestKey: await uuidFromKey(webCryptoSha256, `open:${CAMPAIGN}`, 0),
        kind: 'narration',
        body: { text: 'La puerta cruje.' },
      },
      {
        campaignId: CAMPAIGN,
        actor: { kind: 'ai_gm' },
        visibility: 'all',
        audienceUserId: null,
        requestKey: await uuidFromKey(webCryptoSha256, `open:${CAMPAIGN}`, 1),
        kind: 'speech',
        body: { token_id: T1, name: 'Aldara', text: 'Quién va.' },
      },
    ]);
  });
});

describe('what goes wrong', () => {
  test.each(['invalid_reply'] as const)('a model that answers %s writes nothing', async (error) => {
    const { handler, appended } = build({ steps: [{ error }] });
    expect(await handler(OWNER, body)).toStrictEqual({ ok: false, error });
    expect(appended).toStrictEqual([]);
  });

  test('says which spend cap was hit', async () => {
    const { handler, appended } = build({ spent: 2_000_000 });
    expect(await handler(OWNER, body)).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'daily',
    });
    expect(appended).toStrictEqual([]);
  });

  test('a narration the code refuses at every step is an invalid reply', async () => {
    const { handler, appended } = build({
      steps: Array(DEFAULT_TURN_LIMITS.maxSteps).fill({ narration: 'x' }),
    });
    expect(await handler(OWNER, body)).toStrictEqual({ ok: false, error: 'invalid_reply' });
    expect(appended).toStrictEqual([]);
  });

  test('stops at a line that cannot be written', async () => {
    const { handler, appended } = build({
      appendFails: 1,
      steps: [{ narration: [...say('Uno.'), ...voice(T1, 'Dos.')] }],
    });
    expect(await handler(OWNER, body)).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(appended).toHaveLength(1);
  });
});

describe('the arrival at a place whose map was asked for', () => {
  const arrival = { ...body, arrival: 7 };

  test('is told after what was said at the table, though the story began long ago', async () => {
    const { handler, gmLoads, lookups, appended, roundLog } = build({
      begun: true,
      asked: 7,
      steps: [{ narration: say('Llegáis a la torre.') }],
    });
    expect(await handler(OWNER, arrival)).toStrictEqual({ ok: true, narrated: 1 });
    expect(lookups).toStrictEqual([`map:${CAMPAIGN}`]);
    expect(roundLog.queries).toStrictEqual([{ campaignId: CAMPAIGN, upTo: null, withGm: true }]);
    expect(gmLoads).toMatchObject([
      { turns: [{ author: 'Ana' }, { author: OPENING_AUTHOR, text: ARRIVAL_INSTRUCTION }] },
    ]);
    expect(appended).toMatchObject([
      {
        kind: 'narration',
        body: { text: 'Llegáis a la torre.' },
        requestKey: await uuidFromKey(webCryptoSha256, `arrive:${CAMPAIGN}:7`, 0),
      },
    ]);
  });

  test.each([null, 9])('is not told for a request that is not the last one: %s', async (asked) => {
    const { handler, requests } = build({ begun: true, asked });
    expect(await handler(OWNER, arrival)).toStrictEqual({ ok: false, error: 'already_begun' });
    expect(requests).toStrictEqual([]);
  });

  test('refuses a request that is no number of a line', async () => {
    const { handler } = build({ asked: 0 });
    for (const wrong of [0, 1.5, '7']) {
      expect(await handler(OWNER, { ...body, arrival: wrong })).toStrictEqual({
        ok: false,
        error: 'invalid_request',
      });
    }
  });
});
