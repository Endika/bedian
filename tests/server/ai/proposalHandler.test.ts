import { describe, expect, test } from 'vitest';
import { GM_TOOLS } from '../../../src/application/ai/gmTools';
import { validateNarration } from '../../../src/application/ai/narration';
import { validateToolCall } from '../../../src/application/ai/validateToolCall';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import type { ToolCall } from '../../../src/server/ai/gmPorts';
import { createToolRunner } from '../../../src/server/ai/gmToolRunner';
import { createProposalHandler } from '../../../src/server/ai/proposalHandler';
import { createMoveHandler } from '../../../src/server/board/moveHandler';
import { createPatchHandler } from '../../../src/server/board/patchHandler';
import { uuidFromKey } from '../../../src/server/combat/uuidFromKey';
import { createRollHandler } from '../../../src/server/dice/rollHandler';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';
import { createFakeProposalStore } from '../../fakes/fakeProposalStore';
import { createFakeRollStore } from '../../fakes/fakeRollStore';
import { createFakeSearch } from '../../fakes/fakeSearch';
import { noTravel } from '../../fakes/fakeTravel';
import { noGift } from '../../fakes/noGift';
import { noRollEvents } from '../../fakes/rollEvents';
import { sequenceRng } from '../../fakes/sequenceRng';
import { board, T1, table } from '../board/boardFixtures';

const CAMPAIGN = board().campaignId;
const BOARD = board().id;
const GM = 'gm';

const noWalk = {
  walkAmbient: async () => undefined,
  fighting: async () => false,
  log: () => undefined,
};

const move = (x: number, y: number): ToolCall => ({
  id: 'm1',
  name: 'move_token',
  args: { tokenId: T1, x, y },
});
const roll: ToolCall = {
  id: 'r1',
  name: 'request_roll',
  args: { characterId: 'ch1', dice: '1d20+5>=15', reason: 'Oír', visibility: 'gm' },
};

function setup(over: { fighting?: boolean; walkFails?: boolean } = {}) {
  const boards = table();
  const events: string[] = [];
  const rested: unknown[] = [];
  const logs: string[] = [];
  const rolls = createFakeRollStore();
  rolls.addMember(CAMPAIGN, GM, 'gm');
  rolls.addMember(CAMPAIGN, 'u1', 'player');
  const proposals = createFakeProposalStore(
    (campaign, user) => campaign === CAMPAIGN && user === GM,
  );
  const combat = createFakeAiCombat();
  const run = createToolRunner({
    boards,
    search: createFakeSearch(),
    move: createMoveHandler({
      store: boards,
      roles: boards,
      movementFor: () => srdMovement,
      visionFor: () => srdVision,
    }),
    patch: createPatchHandler({ store: boards, roles: boards, visionFor: () => srdVision }),
    roll: createRollHandler({
      store: rolls,
      membership: rolls,
      settings: rolls,
      events: noRollEvents,
      rng: sequenceRng([14, 123456, 14, 123456]),
      sha256: webCryptoSha256,
      newId: () => 'e0000000-0000-4000-8000-000000000002',
    }),
    travel: noTravel,
    giveHomebrew: noGift,
    award: noGift,
    rest: async (userId, body) => {
      rested.push({ userId, body });
      return { ok: true, day: 4 };
    },
    combat,
    sha256: webCryptoSha256,
    movementFor: () => srdMovement,
    newId: () => 'e0000000-0000-4000-8000-000000000001',
  });
  const handler = createProposalHandler({
    roles: boards,
    proposals,
    combat,
    tools: GM_TOOLS,
    validateNarration,
    validateToolCall,
    run: async (context, call) => {
      events.push(`run:${call.name}`);
      return run(context, call);
    },
    async walkAmbient(boardId) {
      events.push(`walk:${boardId}`);
      if (over.walkFails) throw new Error('no walk');
    },
    fighting: async (campaignId) => {
      events.push(`fighting:${campaignId}`);
      return over.fighting ?? false;
    },
    log: (code) => logs.push(code),
  });
  const propose = (
    calls: ToolCall[] = [],
    blocks: object[] = [{ kind: 'narration', text: 'La puerta cruje.' }],
  ) =>
    proposals.create({
      campaignId: CAMPAIGN,
      boardId: BOARD,
      requestedBy: GM,
      input: null,
      blocks: blocks as never,
      calls,
      names: { npc1: 'Mara' },
    });
  return { handler, proposals, boards, rolls, propose, combat, events, logs, rested };
}

const approve = (id: string, extra: object = {}) => ({
  action: 'approve_proposal',
  campaignId: CAMPAIGN,
  proposalId: id,
  ...extra,
});

describe('a proposal that lets the party rest', () => {
  const rest: ToolCall = { id: 'z1', name: 'rest', args: { kind: 'long', day: 3 } };

  test('rests nobody while it waits, and the party once it is approved, under the key of its call', async () => {
    const { handler, propose, rested } = setup();
    const made = await propose([rest]);
    if (!made.ok) throw new Error('no proposal');
    expect(rested).toStrictEqual([]);
    expect(await handler(GM, approve(made.id))).toStrictEqual({
      ok: true,
      tools: [{ id: 'z1', name: 'rest', ok: true, data: { day: 4 } }],
    });
    expect(rested).toStrictEqual([
      {
        userId: GM,
        body: {
          campaignId: CAMPAIGN,
          requestKey: await uuidFromKey(webCryptoSha256, `${made.id}:0:0`, 0),
          day: 3,
          kind: 'long',
        },
      },
    ]);
  });
});

describe('a proposal that begins a combat', () => {
  const begin: ToolCall = { id: 'b1', name: 'start_combat', args: { tokenIds: [T1] } };

  test('settles the first turn once its calls have run', async () => {
    const { handler, combat, propose } = setup();
    combat.answers.start = { ok: true, combatId: 'k1' };
    const made = await propose([begin]);
    if (!made.ok) throw new Error('no proposal');
    expect(await handler(GM, approve(made.id))).toMatchObject({ ok: true });
    expect(combat.calls.map(({ method, args }) => [method, args[1]])).toStrictEqual([
      ['start', `${made.id}:0:0`],
      ['settle', `settle:${made.id}`],
    ]);
  });

  test('settles it as well when the proposal does something else besides', async () => {
    const { handler, combat, propose } = setup();
    combat.answers.start = { ok: true, combatId: 'k1' };
    const made = await propose([roll, begin]);
    if (!made.ok) throw new Error('no proposal');
    await handler(GM, approve(made.id));
    expect(combat.calls.map(({ method }) => method)).toStrictEqual(['start', 'settle']);
  });

  test('settles nothing when the combat could not begin, or the proposal began none', async () => {
    const { handler, combat, propose } = setup();
    const refused = await propose([begin]);
    if (!refused.ok) throw new Error('no proposal');
    await handler(GM, approve(refused.id));
    const plain = await propose([roll]);
    if (!plain.ok) throw new Error('no proposal');
    await handler(GM, approve(plain.id));
    expect(combat.calls.map(({ method }) => method)).toStrictEqual(['start']);
  });
});

describe('the townsfolk of a proposal', () => {
  test('walk when it is approved, before its calls run', async () => {
    const { handler, events, propose } = setup();
    const made = await propose([move(2, 1)]);
    if (!made.ok) throw new Error('no proposal');
    expect(events).toStrictEqual([]);
    expect(await handler(GM, approve(made.id))).toMatchObject({ ok: true });
    expect(events).toStrictEqual([`fighting:${CAMPAIGN}`, `walk:${BOARD}`, 'run:move_token']);
  });

  test('walk once, however many times it is approved', async () => {
    const { handler, events, propose } = setup();
    const made = await propose();
    if (!made.ok) throw new Error('no proposal');
    await handler(GM, approve(made.id));
    expect(await handler(GM, approve(made.id))).toStrictEqual({ ok: false, error: 'not_found' });
    expect(events.filter((event) => event.startsWith('walk'))).toHaveLength(1);
  });

  test('do not walk when the proposal is discarded for another, nor for a refused approval', async () => {
    const { handler, events, propose } = setup();
    const first = await propose();
    const second = await propose();
    if (!first.ok || !second.ok) throw new Error('no proposal');
    expect(await handler(GM, approve(first.id))).toStrictEqual({ ok: false, error: 'not_found' });
    expect(await handler('u1', approve(second.id))).toStrictEqual({
      ok: false,
      error: 'not_found',
    });
    expect(await handler(GM, approve(second.id, { texts: [] }))).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(events).toStrictEqual([]);
  });

  test('stand still in a combat', async () => {
    const { handler, events, propose } = setup({ fighting: true });
    const made = await propose();
    if (!made.ok) throw new Error('no proposal');
    expect(await handler(GM, approve(made.id))).toMatchObject({ ok: true });
    expect(events).toStrictEqual([`fighting:${CAMPAIGN}`]);
  });

  test('are not missed: a walk that fails is logged and the approval goes on', async () => {
    const { handler, logs, proposals, propose } = setup({ walkFails: true });
    const made = await propose();
    if (!made.ok) throw new Error('no proposal');
    expect(await handler(GM, approve(made.id))).toStrictEqual({ ok: true, tools: [] });
    expect(logs).toStrictEqual(['proposal_walk_threw']);
    expect(proposals.published).toHaveLength(1);
  });
});

describe('approving a proposal', () => {
  test('publishes the narration as proposed and says nothing was edited', async () => {
    const { handler, proposals, propose } = setup();
    const made = await propose();
    if (!made.ok) throw new Error('no proposal');
    expect(await handler(GM, approve(made.id))).toStrictEqual({ ok: true, tools: [] });
    expect(proposals.published).toStrictEqual([
      {
        campaignId: CAMPAIGN,
        blocks: [{ kind: 'narration', text: 'La puerta cruje.' }],
        names: {},
        edited: false,
      },
    ]);
  });

  test('checks the corrected texts against the speakers of the proposal, and only those', async () => {
    const { proposals, boards, propose } = setup();
    const made = await propose(
      [],
      [
        { kind: 'narration', text: 'La puerta cruje.' },
        { kind: 'speech', speakerId: 'npc1', text: 'Alto.' },
        { kind: 'speech', speakerId: 'npc2', text: 'Quieto.' },
      ],
    );
    if (!made.ok) throw new Error('no proposal');
    const asked: (readonly string[])[] = [];
    const handler = createProposalHandler({
      roles: boards,
      proposals,
      combat: createFakeAiCombat(),
      tools: GM_TOOLS,
      validateNarration: (raw, speakerIds) => {
        asked.push(speakerIds);
        return validateNarration(raw, speakerIds);
      },
      validateToolCall,
      run: async () => {
        throw new Error('nothing should run');
      },
      ...noWalk,
    });
    await handler(GM, approve(made.id, { texts: ['a', 'b', 'c'] }));
    expect(asked).toStrictEqual([['npc1', 'npc2']]);
  });

  test('publishes the text the gm settled on, block by block, marked as edited', async () => {
    const { handler, proposals, propose } = setup();
    const made = await propose(
      [],
      [
        { kind: 'narration', text: 'La puerta cruje.' },
        { kind: 'speech', speakerId: 'npc1', text: 'Alto.' },
      ],
    );
    if (!made.ok) throw new Error('no proposal');
    const reply = await handler(
      GM,
      approve(made.id, { texts: ['La puerta se abre.', ' Alto ahí. '] }),
    );
    expect(reply.ok).toBe(true);
    expect(proposals.published[0]).toStrictEqual({
      campaignId: CAMPAIGN,
      blocks: [
        { kind: 'narration', text: 'La puerta se abre.' },
        { kind: 'speech', speakerId: 'npc1', text: 'Alto ahí.' },
      ],
      names: { npc1: 'Mara' },
      edited: true,
    });
  });

  test('texts equal to the proposed ones are not an edit', async () => {
    const { handler, proposals, propose } = setup();
    const made = await propose();
    if (!made.ok) throw new Error('no proposal');
    await handler(GM, approve(made.id, { texts: ['La puerta cruje.'] }));
    expect(proposals.published[0]?.edited).toBe(false);
  });

  test('refuses texts that are not as many as the blocks, or that the narration rules refuse', async () => {
    const { handler, proposals, propose } = setup();
    const made = await propose();
    if (!made.ok) throw new Error('no proposal');
    for (const texts of [[], ['a', 'b'], [''], ['   '], ['a'.repeat(2001)], ['a\u0007b']]) {
      expect(await handler(GM, approve(made.id, { texts }))).toStrictEqual({
        ok: false,
        error: 'invalid_request',
      });
    }
    expect(proposals.published).toHaveLength(0);
    expect(proposals.kept[0]?.status).toBe('pending');
  });

  test('drops the blocks the gm removed, publishes the rest as edited and checks only their speakers', async () => {
    const { proposals, boards, propose } = setup();
    const made = await propose(
      [],
      [
        { kind: 'narration', text: 'La puerta cruje.' },
        { kind: 'speech', speakerId: 'npc1', text: 'Alto.' },
        { kind: 'speech', speakerId: 'npc2', text: 'Quieto.' },
      ],
    );
    if (!made.ok) throw new Error('no proposal');
    const asked: (readonly string[])[] = [];
    const handler = createProposalHandler({
      roles: boards,
      proposals,
      combat: createFakeAiCombat(),
      tools: GM_TOOLS,
      validateNarration: (raw, speakerIds) => {
        asked.push(speakerIds);
        return validateNarration(raw, speakerIds);
      },
      validateToolCall,
      run: async () => {
        throw new Error('nothing should run');
      },
      ...noWalk,
    });
    const reply = await handler(
      GM,
      approve(made.id, { texts: ['La puerta cruje.', null, 'Quieto.'] }),
    );
    expect(reply).toStrictEqual({ ok: true, tools: [] });
    expect(asked).toStrictEqual([['npc2']]);
    expect(proposals.published[0]?.blocks).toStrictEqual([
      { kind: 'narration', text: 'La puerta cruje.' },
      { kind: 'speech', speakerId: 'npc2', text: 'Quieto.' },
    ]);
    expect(proposals.published[0]?.edited).toBe(true);
  });

  test('the blocks that stay are still checked, and a list that is too short is refused', async () => {
    const { handler, proposals, propose } = setup();
    const made = await propose(
      [],
      [
        { kind: 'narration', text: 'La puerta cruje.' },
        { kind: 'narration', text: 'Hace frío.' },
      ],
    );
    if (!made.ok) throw new Error('no proposal');
    expect(await handler(GM, approve(made.id, { texts: [null, '  '] }))).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await handler(GM, approve(made.id, { texts: [null] }))).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(proposals.published).toHaveLength(0);
  });

  test('removing every block of a proposal with no calls publishes nothing and leaves it waiting', async () => {
    const { handler, proposals, propose } = setup();
    const made = await propose(
      [],
      [
        { kind: 'narration', text: 'La puerta cruje.' },
        { kind: 'narration', text: 'Hace frío.' },
      ],
    );
    if (!made.ok) throw new Error('no proposal');
    expect(await handler(GM, approve(made.id, { texts: [null, null] }))).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(proposals.published).toHaveLength(0);
    expect(proposals.kept[0]?.status).toBe('pending');
  });

  test('removing every block of a proposal with calls approves it with no narration and runs the calls', async () => {
    const { handler, proposals, propose } = setup();
    const made = await propose([move(3, 1)]);
    if (!made.ok) throw new Error('no proposal');
    expect(await handler(GM, approve(made.id, { texts: [null] }))).toStrictEqual({
      ok: true,
      tools: [{ id: 'm1', name: 'move_token', ok: true, data: { version: 8, cost: 10 } }],
    });
    expect(proposals.published).toHaveLength(0);
    expect(proposals.kept[0]?.status).toBe('approved');
  });

  test('runs the calls that came with it, through the use cases, and reports each one', async () => {
    const { handler, boards, rolls, propose } = setup();
    const made = await propose([move(3, 1), roll], []);
    if (!made.ok) throw new Error('no proposal');
    const reply = await handler(GM, approve(made.id));
    expect(reply).toStrictEqual({
      ok: true,
      tools: [
        { id: 'm1', name: 'move_token', ok: true, data: { version: 8, cost: 10 } },
        {
          id: 'r1',
          name: 'request_roll',
          ok: true,
          data: {
            rollId: 'e0000000-0000-4000-8000-000000000002',
            visibility: 'gm',
            total: null,
            success: null,
          },
        },
      ],
    });
    expect((await boards.load(BOARD))?.tokens.find((token) => token.id === T1)?.x).toBe(3);
    expect(rolls.rows).toHaveLength(1);
  });

  test('a call that fails is reported with its code and the narration still stands', async () => {
    const { handler, proposals, propose } = setup();
    const made = await propose([move(1, 1)]);
    if (!made.ok) throw new Error('no proposal');
    const reply = await handler(GM, approve(made.id));
    expect(reply).toStrictEqual({
      ok: true,
      tools: [{ id: 'm1', name: 'move_token', ok: false, code: 'already_there', data: {} }],
    });
    expect(proposals.published).toHaveLength(1);
  });

  test('a stored call that no longer fits the catalogue is reported, not run', async () => {
    const { handler, propose } = setup();
    const odd: ToolCall = { id: 'x1', name: 'move_token', args: { tokenId: T1 } };
    const made = await propose([odd]);
    if (!made.ok) throw new Error('no proposal');
    const reply = await handler(GM, approve(made.id));
    expect(reply.ok && reply.tools).toStrictEqual([
      { id: 'x1', name: null, ok: false, code: 'invalid_call', data: {} },
    ]);
  });

  test('a proposal can only be approved once', async () => {
    const { handler, proposals, propose } = setup();
    const made = await propose([move(3, 1)]);
    if (!made.ok) throw new Error('no proposal');
    expect((await handler(GM, approve(made.id))).ok).toBe(true);
    expect(await handler(GM, approve(made.id))).toStrictEqual({ ok: false, error: 'not_found' });
    expect(proposals.published).toHaveLength(1);
  });

  test('a player, a stranger and a gm of another table get not_found and nothing runs', async () => {
    const { handler, proposals, boards, propose } = setup();
    const made = await propose([move(3, 1)]);
    if (!made.ok) throw new Error('no proposal');
    for (const user of ['u1', 'nobody']) {
      expect(await handler(user, approve(made.id))).toStrictEqual({
        ok: false,
        error: 'not_found',
      });
    }
    const elsewhere = { ...approve(made.id), campaignId: 'c9000000-0000-4000-8000-000000000009' };
    expect(await handler(GM, elsewhere)).toStrictEqual({ ok: false, error: 'not_found' });
    expect(proposals.published).toHaveLength(0);
    expect((await boards.load(BOARD))?.tokens.find((token) => token.id === T1)?.x).toBe(1);
  });

  test('a proposal that someone else approved in the meantime publishes nothing and runs nothing', async () => {
    const { boards, proposals, propose } = setup();
    const made = await propose([move(3, 1)]);
    if (!made.ok) throw new Error('no proposal');
    const stored = await proposals.loadPending(made.id, CAMPAIGN);
    const racing = {
      ...proposals,
      loadPending: async () => stored,
      approve: async () => false,
    };
    const loser = createProposalHandler({
      roles: boards,
      proposals: racing,
      combat: createFakeAiCombat(),
      tools: GM_TOOLS,
      validateNarration,
      validateToolCall,
      run: async () => {
        throw new Error('nothing should run');
      },
      ...noWalk,
    });
    expect(await loser(GM, approve(made.id))).toStrictEqual({ ok: false, error: 'not_found' });
  });

  test('a body that is not an approval is invalid_request before anything is read', async () => {
    const { handler } = setup();
    expect(await handler(GM, { action: 'approve_proposal', campaignId: 'x' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });
});

describe('approving the calls of a fight', () => {
  test('runs them through the combat as the AI, under keys of the proposal, so an approval acts once', async () => {
    const { handler, propose, combat } = setup();
    combat.answers.act = { ok: true, round: 1, position: 1 };
    const made = await propose([
      { id: 'a1', name: 'attack', args: { tokenId: T1, targetId: 't2', entry: 'Garras' } },
      { id: 'a2', name: 'take_action', args: { tokenId: T1, action: 'dash' } },
    ]);
    if (!made.ok) throw new Error('no proposal');
    expect(await handler(GM, approve(made.id))).toMatchObject({
      ok: true,
      tools: [
        { id: 'a1', name: 'attack', ok: true },
        { id: 'a2', name: 'take_action', ok: true },
      ],
    });
    expect(combat.calls.map(({ method, args }) => [method, args[1]])).toStrictEqual([
      ['act', `${made.id}:0:0`],
      ['act', `${made.id}:0:1`],
    ]);
  });
});
