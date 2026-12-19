import { describe, expect, test } from 'vitest';
import { GM_COMBAT_TOOLS, GM_TOOLS } from '../../../src/application/ai/gmTools';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { RawToolCall } from '../../../src/server/ai/gmPorts';
import type { AiSettleReply } from '../../../src/server/combat/aiCombat';
import { uuidFromKey } from '../../../src/server/combat/uuidFromKey';
import type { AdvanceReply } from '../../../src/server/turn/advanceHandler';
import type { ClaimedCombat, CombatStepKind, TurnClaim } from '../../../src/server/turn/turnPorts';
import { T1, T2 } from '../board/boardFixtures';
import {
  body,
  CAMPAIGN,
  companionClaim,
  gmClaim,
  LEASE,
  NOW,
  type Options,
  ok,
  players,
  position,
  rollCall,
  SEAT,
  say,
  setup,
} from './advanceSetup';

const COMBAT = 'f0000000-0000-4000-8000-000000000001';

const claimed = (kind: CombatStepKind, over: Partial<ClaimedCombat> = {}): ClaimedCombat => ({
  combatId: COMBAT,
  round: 2,
  position: 3,
  kind,
  ...over,
});
const inCombat = (claim: TurnClaim, kind: CombatStepKind): TurnClaim => ({
  ...claim,
  combat: claimed(kind),
});
const foe = (mode: 'ia' | 'copiloto' = 'ia') => inCombat(gmClaim(mode), 'foe');
const answer = (mode: 'ia' | 'copiloto' = 'ia') => inCombat(gmClaim(mode), 'answer');
const close = (mode: 'ia' | 'copiloto' = 'ia') => inCombat(gmClaim(mode), 'close');
const companion = inCombat(companionClaim, 'companion');

const turnEnd = { campaignId: CAMPAIGN, combat: claimed('foe') };
const attack: RawToolCall = {
  id: 'a1',
  name: 'attack',
  arguments: { tokenId: T1, targetId: T2, entry: 'Garras' },
};
const onAi = position({ phase: 'gm', gmStep: 'ai' });
const onReview = position({ phase: 'gm', gmStep: 'review' });
const later = position({ phase: 'gm', gmStep: 'ai', retryAt: NOW + 10_000 });

const toolsOf = (requests: unknown[]) => (requests[0] as { tools: unknown }).tools;

const run = (options: Options) => {
  const harness = setup(options);
  return { ...harness, call: () => harness.handler('u1', body) };
};
const endTurnCalls = (calls: { method: string; args: unknown[] }[]) =>
  calls.filter(({ method }) => method === 'endTurn').map(({ args }) => args);
const THIS_TURN = [
  CAMPAIGN,
  `end:${COMBAT}:2:3`,
  { combatId: COMBAT, round: 2, position: 3, kind: 'foe' },
];

describe('a foe', () => {
  test('plays its slot with the tools of a combat, finishes, and passes the turn in the same request', async () => {
    const { call, combat, order, requests, turns } = run({
      claim: foe(),
      steps: [{ narration: say('El orco ruge.') }],
      after: onAi,
      position: players,
    });
    combat.answers.endTurn = { ok: true, ended: false, round: 2, position: 4 };
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'idle' });
    expect(toolsOf(requests)).toBe(GM_COMBAT_TOOLS);
    expect(order).toStrictEqual(['finish', 'endTurn']);
    expect(endTurnCalls(combat.calls)).toStrictEqual([THIS_TURN]);
    expect(turns.finished).toHaveLength(1);
    expect(turns.positions).toStrictEqual([CAMPAIGN]);
  });

  test('acts only with the creatures of its slot, under the keys of its step', async () => {
    const { call, combat } = run({
      claim: foe(),
      steps: [{ toolCalls: [attack] }, { narration: say('Falla.') }],
      after: onAi,
    });
    combat.answers.turn = { combatId: COMBAT, round: 2, position: 3, tokenIds: [T2] };
    await call();
    expect(combat.calls.map(({ method }) => method)).toStrictEqual(['turn', 'endTurn', 'turn']);
  });

  test('is refused an act once a person has moved the turn', async () => {
    const { call, combat, order } = run({
      claim: foe(),
      steps: [{ toolCalls: [attack] }, { narration: say('Nada.') }],
      after: null,
      position: players,
    });
    combat.answers.turn = { combatId: COMBAT, round: 3, position: 1, tokenIds: [T1] };
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'idle' });
    expect(combat.calls.map(({ method }) => method)).toStrictEqual(['turn', 'turn']);
    expect(order).toStrictEqual(['finish']);
  });

  test('names its calls after the table, the turn of the table and its kind', async () => {
    const { call, combat } = run({
      claim: foe(),
      steps: [{ toolCalls: [attack] }, { narration: say('Falla.') }],
      after: onAi,
    });
    combat.answers.turn = { combatId: COMBAT, round: 2, position: 3, tokenIds: [T1] };
    combat.answers.act = { ok: true, round: 2, position: 3 };
    await call();
    expect(combat.calls.find(({ method }) => method === 'act')?.args[1]).toBe(
      `step:${CAMPAIGN}:3:foe:1:0`,
    );
  });

  test('is tried again after a model error, and the turn is not passed', async () => {
    const { call, combat, turns } = run({
      claim: foe(),
      steps: [{ error: 'timeout' }],
      after: later,
    });
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'wait' });
    expect(turns.failed).toStrictEqual([
      { campaignId: CAMPAIGN, leaseId: LEASE, error: 'timeout', retryable: true },
    ]);
    expect(endTurnCalls(combat.calls)).toStrictEqual([]);
  });

  test('loses the turn with no tries left and the next request closes it', async () => {
    const { call, combat, turns } = run({ claim: foe(), spent: 5_000_000, after: onAi });
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'run' });
    expect(turns.failed[0]).toMatchObject({ error: 'out_of_budget', retryable: false });
    expect(endTurnCalls(combat.calls)).toStrictEqual([]);
  });

  test('does not pass a turn it no longer holds the lease of', async () => {
    const { call, combat, turns } = run({
      claim: foe(),
      steps: [{ narration: say('Tarde.') }],
      after: null,
      position: onAi,
    });
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'run' });
    expect(endTurnCalls(combat.calls)).toStrictEqual([]);
    expect(turns.positions).toStrictEqual([CAMPAIGN]);
  });

  test('leaves the table with the players when the combat ended in the middle', async () => {
    const { call, combat } = run({
      claim: foe(),
      steps: [{ narration: say('Huyen.') }],
      after: players,
    });
    combat.answers.endTurn = { ok: true, ended: true };
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'idle' });
  });

  test('leaves the turn done when passing it throws, and says what the round does next', async () => {
    const { call, combat, logs } = run({
      claim: foe(),
      steps: [{ narration: say('Ruge.') }],
      after: onAi,
      position: onAi,
    });
    combat.endTurn = async () => {
      throw new Error('down');
    };
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'run' });
    expect(logs).toStrictEqual(['advance_end_turn_threw']);
  });

  test('leaves the turn done when passing it is refused', async () => {
    const { call, combat } = run({
      claim: foe(),
      steps: [{ narration: say('Ruge.') }],
      after: onAi,
      position: onAi,
    });
    combat.answers.endTurn = { ok: false, error: 'unavailable' };
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'run' });
  });

  test('fails without a model, without trying, and does not pass the turn', async () => {
    const { call, combat, turns, requests } = run({
      claim: foe(),
      modelConfigured: false,
      after: onAi,
    });
    await call();
    expect(turns.failed[0]).toMatchObject({ error: 'not_configured', retryable: false });
    expect(requests).toStrictEqual([]);
    expect(endTurnCalls(combat.calls)).toStrictEqual([]);
  });

  test('is a proposal with the copilot, and the turn waits for it', async () => {
    const { call, combat, turns, requests } = run({
      claim: foe('copiloto'),
      steps: [{ narration: say('Propongo.') }],
      after: onReview,
    });
    expect(await call()).toStrictEqual({ ok: true, ran: 'proposal', next: 'wait' });
    expect(toolsOf(requests)).toBe(GM_COMBAT_TOOLS);
    expect(turns.finished[0]?.proposalId).not.toBeNull();
    expect(endTurnCalls(combat.calls)).toStrictEqual([]);
  });
});

describe('an answer', () => {
  test('talks without the turn: it may act with anyone and the table is given back by the database', async () => {
    const { call, combat, order, requests } = run({
      claim: answer(),
      steps: [{ toolCalls: [attack] }, { narration: say('Cae.') }],
      after: players,
    });
    combat.answers.act = { ok: true, round: 2, position: 3 };
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'idle' });
    expect(toolsOf(requests)).toBe(GM_COMBAT_TOOLS);
    expect(combat.calls.map(({ method }) => method)).toStrictEqual(['act', 'turn']);
    expect(order).toStrictEqual(['finish']);
  });

  test('is a proposal with the copilot', async () => {
    const { call, combat } = run({
      claim: answer('copiloto'),
      steps: [{ narration: say('Propongo.') }],
      after: onReview,
    });
    expect(await call()).toStrictEqual({ ok: true, ran: 'proposal', next: 'wait' });
    expect(endTurnCalls(combat.calls)).toStrictEqual([]);
  });

  test('fails with a retry, and gives the turn back with the error when the database says so', async () => {
    const { call, turns } = run({
      claim: answer(),
      steps: [{ error: 'unavailable' }],
      after: players,
    });
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'idle' });
    expect(turns.failed[0]).toMatchObject({ error: 'unavailable', retryable: true });
  });
});

describe('a companion', () => {
  test('plays its slot with the tools of a combat and passes the turn after finishing', async () => {
    const { call, combat, order, requests } = run({
      claim: companion,
      steps: [{ narration: [] }],
      after: onAi,
    });
    expect(await call()).toStrictEqual({ ok: true, ran: 'companion', next: 'idle' });
    expect(toolsOf(requests)).toBe(GM_COMBAT_TOOLS);
    expect(order).toStrictEqual(['finish', 'endTurn']);
    expect(endTurnCalls(combat.calls)).toStrictEqual([
      [CAMPAIGN, `end:${COMBAT}:2:3`, { ...turnEnd.combat, kind: 'companion' }],
    ]);
  });

  test('is skipped without a character and does not pass the turn', async () => {
    const { call, combat, turns } = run({ claim: companion, companion: null, after: onAi });
    await call();
    expect(turns.failed[0]).toMatchObject({ error: 'no_board', retryable: false });
    expect(endTurnCalls(combat.calls)).toStrictEqual([]);
  });
});

describe('a close', () => {
  test('passes the turn without a model, a scene or a budget', async () => {
    const { call, combat, order, requests, gmLoads, reserved, turns } = run({
      claim: close(),
      modelConfigured: false,
      position: onAi,
    });
    combat.answers.endTurn = { ok: true, ended: false, round: 2, position: 4 };
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'run' });
    expect(order).toStrictEqual(['finish', 'endTurn']);
    expect(turns.finished).toStrictEqual([
      { campaignId: CAMPAIGN, leaseId: LEASE, events: [], proposalId: null },
    ]);
    expect([requests, gmLoads, reserved]).toStrictEqual([[], [], []]);
    expect(endTurnCalls(combat.calls)).toStrictEqual([
      [CAMPAIGN, `end:${COMBAT}:2:3`, { ...turnEnd.combat, kind: 'close' }],
    ]);
  });

  test('says what the round does next from where the turn went', async () => {
    const { call, combat } = run({ claim: close('copiloto'), position: players });
    combat.answers.endTurn = { ok: true, ended: false, round: 3, position: 1 };
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'idle' });
  });

  test.each([
    ['the round moved on', { ok: true, ended: false, round: 3, position: 3 }, 'run'],
    ['the position moved on', { ok: true, ended: false, round: 2, position: 4 }, 'run'],
    ['the combat ended', { ok: true, ended: true }, 'run'],
    ['the combat ended on that very turn', { ok: true, ended: true, round: 2, position: 3 }, 'run'],
    ['the turn did not move', { ok: true, ended: false, round: 2, position: 3 }, 'wait'],
    ['it was refused', { ok: false, error: 'conflict' }, 'wait'],
  ] as const)('answers next %s: %s', async (_name, reply, next) => {
    const { call, combat } = run({ claim: close(), position: onAi });
    combat.answers.endTurn = reply as AiSettleReply;
    const said = ok((await call()) as AdvanceReply);
    expect([said.ran, said.next]).toStrictEqual([next === 'run' ? 'gm' : 'none', next]);
  });

  test('waits when passing the turn throws, so that no browser asks again at once', async () => {
    const { call, combat, logs } = run({ claim: close(), position: onAi });
    combat.endTurn = async () => {
      throw new Error('down');
    };
    expect(await call()).toStrictEqual({ ok: true, ran: 'none', next: 'wait' });
    expect(logs).toStrictEqual(['advance_end_turn_threw']);
  });

  test('does not pass a turn when it no longer holds the lease', async () => {
    const { call, combat, turns } = run({ claim: close(), after: null, position: onAi });
    expect(await call()).toStrictEqual({ ok: true, ran: 'none', next: 'run' });
    expect(endTurnCalls(combat.calls)).toStrictEqual([]);
    expect(turns.positions).toStrictEqual([CAMPAIGN]);
  });
});

describe('a step that begins a combat', () => {
  const NEW = 'f0000000-0000-4000-8000-0000000000bb';
  const begun = { combatId: NEW, round: 1, position: 1, tokenIds: [T1] };

  test('has its first turn settled after the step is finished, and reads the round again', async () => {
    const { call, combat, order, turns } = run({
      claim: gmClaim(),
      steps: [{ narration: say('¡A las armas!') }],
      after: onAi,
      position: players,
    });
    combat.answers.turn = begun;
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'idle' });
    expect(combat.calls.map(({ method, args }) => [method, args[1]])).toStrictEqual([
      ['turn', undefined],
      ['settle', `settle:${NEW}`],
    ]);
    expect(order).toStrictEqual(['finish']);
    expect(turns.positions).toStrictEqual([CAMPAIGN]);
  });

  test('is settled when the step failed too, because the database enters the turn then as well', async () => {
    const { call, combat } = run({
      claim: gmClaim(),
      steps: [{ error: 'unavailable' }],
      after: onAi,
    });
    combat.answers.turn = begun;
    await call();
    expect(combat.calls.map(({ method }) => method)).toStrictEqual(['turn', 'settle']);
  });

  test('is settled when the lease was lost, which the database may have entered already', async () => {
    const { call, combat } = run({
      claim: gmClaim(),
      steps: [{ narration: say('Tarde.') }],
      after: null,
      position: onAi,
    });
    combat.answers.turn = begun;
    await call();
    expect(combat.calls.map(({ method }) => method)).toStrictEqual(['turn', 'settle']);
  });

  test('is settled when a combat took the place of the one the step was claimed in', async () => {
    const { call, combat } = run({
      claim: foe(),
      steps: [{ narration: say('Otra.') }],
      after: onAi,
    });
    combat.answers.turn = begun;
    await call();
    expect(combat.calls.map(({ method }) => method)).toStrictEqual(['endTurn', 'turn', 'settle']);
  });

  test.each([
    ['there is no combat', null],
    ['it is the combat the step was claimed in', { ...begun, combatId: COMBAT }],
  ])('settles nothing when %s', async (_name, turn) => {
    const { call, combat } = run({
      claim: foe(),
      steps: [{ narration: say('Ruge.') }],
      after: onAi,
    });
    combat.answers.turn = turn;
    await call();
    expect(combat.calls.map(({ method }) => method)).toStrictEqual(['endTurn', 'turn']);
  });

  test('is not asked of a companion, who cannot begin one', async () => {
    const { call, combat } = run({
      claim: companionClaim,
      steps: [{ narration: [] }],
      after: onAi,
    });
    combat.answers.turn = begun;
    await call();
    expect(combat.calls).toStrictEqual([]);
  });

  test('does not lose the answer when the combat cannot be read', async () => {
    const { call, combat, logs } = run({
      claim: gmClaim(),
      steps: [{ narration: say('Hola.') }],
      after: onAi,
    });
    combat.turn = async () => {
      throw new Error('down');
    };
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'run' });
    expect(logs).toStrictEqual(['advance_settle_threw']);
  });
});

describe('the townsfolk in a combat', () => {
  test.each([
    ['a foe', foe()],
    ['an answer', answer()],
    ['a companion', companion],
    ['a close', close()],
  ])('stay where they are in the step of %s', async (_, claim) => {
    const { call, walked } = run({ claim, steps: [{ narration: say('Hola.') }], after: onAi });
    await call();
    expect(walked).toStrictEqual([]);
  });
});

describe('outside a combat', () => {
  test('plays with the tools of play and passes no turn', async () => {
    const { call, combat, requests } = run({
      claim: gmClaim(),
      steps: [{ narration: say('Hola.') }],
      after: onAi,
    });
    await call();
    expect(toolsOf(requests)).toBe(GM_TOOLS);
    expect(combat.calls.map(({ method }) => method)).toStrictEqual(['turn']);
  });

  test('a companion plays with the tools of play and passes no turn either', async () => {
    const { call, combat, requests } = run({
      claim: companionClaim,
      steps: [{ narration: say('Hola.') }],
      after: onAi,
    });
    await call();
    expect(toolsOf(requests)).toBe(GM_TOOLS);
    expect(endTurnCalls(combat.calls)).toStrictEqual([]);
  });

  test('names its calls after the table, the round and the step', async () => {
    const { call, combat } = run({
      claim: gmClaim(),
      steps: [{ toolCalls: [attack] }, { narration: say('Hola.') }],
      after: onAi,
    });
    await call();
    expect(combat.calls[0]?.args[1]).toBe(`step:${CAMPAIGN}:3:gm:1:0`);
  });

  test('keys the roll of a step by the step, and the roll of a companion by its seat', async () => {
    const keys = async (claim: TurnClaim, key: string) => {
      const { call, rolls } = run({
        claim,
        steps: [{ toolCalls: [rollCall] }, { narration: say('Hecho.') }],
        after: onAi,
      });
      await call();
      return rolls.findByKey(CAMPAIGN, await uuidFromKey(webCryptoSha256, key, 0));
    };
    expect(await keys(gmClaim(), `step:${CAMPAIGN}:3:gm:1:0`)).not.toBeNull();
    expect(await keys(companionClaim, `step:${CAMPAIGN}:3:companion:${SEAT}:1:0`)).not.toBeNull();
  });
});
