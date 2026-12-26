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
    expect(toolsOf(requests)).toStrictEqual(
      GM_COMBAT_TOOLS.filter(({ name }) => name !== 'end_turn'),
    );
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

  test('is a proposal with the copilot, and the turn waits for it', async () => {
    const { call, combat, turns, requests } = run({
      claim: foe('copiloto'),
      steps: [{ narration: say('Propongo.') }],
      after: onReview,
    });
    expect(await call()).toStrictEqual({ ok: true, ran: 'proposal', next: 'wait' });
    expect(toolsOf(requests)).toStrictEqual(
      GM_COMBAT_TOOLS.filter(({ name }) => name !== 'end_turn'),
    );
    expect(turns.finished[0]?.proposalId).not.toBeNull();
    expect(endTurnCalls(combat.calls)).toStrictEqual([]);
  });
});

describe('an ally with nothing to play', () => {
  const idle = (claim: TurnClaim) => {
    const harness = run({ claim, steps: [{ narration: say('Mira.') }], after: onAi });
    harness.combat.answers.nothingToPlay = true;
    return harness;
  };

  test('has its turn passed without a model or a budget', async () => {
    const { call, combat, order, requests, reserved, turns } = idle(foe());
    combat.answers.endTurn = { ok: true, ended: false, round: 2, position: 4 };
    expect(await call()).toMatchObject({ ok: true, ran: 'gm' });
    expect(order).toStrictEqual(['finish', 'endTurn']);
    expect(endTurnCalls(combat.calls)).toStrictEqual([THIS_TURN]);
    expect(turns.finished[0]?.events).toStrictEqual([]);
    expect([requests, reserved]).toStrictEqual([[], []]);
  });

  test('is still put to whoever reviews the copilot, and never takes the turn of somebody else', async () => {
    for (const claim of [foe('copiloto'), answer(), companion]) {
      const { call, requests } = idle(claim);
      await call();
      expect(requests).not.toStrictEqual([]);
    }
  });

  test('is played when the board cannot be looked at', async () => {
    const { call, combat, logs, requests } = idle(foe());
    combat.nothingToPlay = async () => {
      throw new Error('the board is unreadable');
    };
    await call();
    expect(requests).toHaveLength(1);
    expect(logs).toContain('advance_idle_threw');
  });
});

describe('a combat with no player on its feet', () => {
  const alone = (options: Options = {}) => {
    const harness = run({
      claim: foe(),
      steps: [{ narration: say('Ríe.') }],
      after: onAi,
      ...options,
    });
    harness.combat.answers.playsAlone = true;
    return harness;
  };

  test('asks the table before the AI plays on, and takes no step', async () => {
    const { call, requests, turns } = alone();
    expect(await call()).toStrictEqual({ ok: true, ran: 'none', next: 'ask' });
    expect([requests, turns.finished]).toStrictEqual([[], []]);
  });

  test('asks too when the round has no position yet', async () => {
    expect(await alone({ position: null }).call()).toMatchObject({ next: 'ask' });
  });

  test('goes on when a person says so', async () => {
    const { handler, requests } = alone();
    expect(await handler('u1', { ...body, goOn: true })).toMatchObject({ ran: 'gm' });
    expect(requests).toHaveLength(1);
  });

  test('does not ask while a step is under way, nor where no model is wired', async () => {
    expect(await alone({ claim: null, position: { ...onAi, busy: true } }).call()).toStrictEqual({
      ok: true,
      ran: 'none',
      next: 'wait',
    });
    expect(await alone({ modelConfigured: false }).call()).not.toMatchObject({ next: 'ask' });
  });

  test('refuses an answer that is not yes or no', async () => {
    expect(await alone().handler('u1', { ...body, goOn: 'yes' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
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

  const enough = {
    toolCalls: [{ id: 'e1', name: 'end_turn', arguments: { tokenId: T1 } }],
  };

  test('passes the turn, once it is told, when the player has said that it is over', async () => {
    const { call, combat, order, turns } = run({
      claim: answer(),
      steps: [enough, { narration: say('Las ranas saltan.') }],
      after: players,
      position: onAi,
    });
    combat.answers.turn = { combatId: COMBAT, round: 2, position: 3, tokenIds: [T1] };
    expect(await call()).toStrictEqual({ ok: true, ran: 'gm', next: 'run' });
    expect(turns.finished).toHaveLength(1);
    expect(order).toStrictEqual(['finish', 'endTurn']);
    expect(endTurnCalls(combat.calls)).toStrictEqual([
      [CAMPAIGN, `end:${COMBAT}:2:3`, { ...turnEnd.combat, kind: 'answer' }],
    ]);
  });

  test.each([
    ['in the lines nobody has answered', [], ['Golpeo.', 'Termino mi turno.'], 1],
    ['only before the last answer', ['Termino mi turno.'], ['Corro.'], 0],
  ])(
    'looks for the words that give the turn up in what was just written: %s',
    async (_where, old, now, passes) => {
      const { call, combat, roundLog } = run({
        claim: answer(),
        steps: [enough, { narration: say('Las ranas saltan.') }],
        after: players,
        position: onAi,
      });
      const typed = (text: string) => ({ author: 'Ana', text, written: 'player' as const });
      roundLog.lines = [
        ...old.map(typed),
        { author: 'GM', text: 'La rana espera.' },
        ...now.map(typed),
        { author: 'GM', text: 'Lía asiente.' },
      ];
      combat.answers.turn = { combatId: COMBAT, round: 2, position: 3, tokenIds: [T1] };
      await call();
      expect(endTurnCalls(combat.calls)).toHaveLength(passes);
    },
  );

  test('does not pass it when the step lost its lease', async () => {
    const { call, combat } = run({
      claim: answer(),
      steps: [enough, { narration: say('Tarde.') }],
      after: null,
    });
    combat.answers.turn = { combatId: COMBAT, round: 2, position: 3, tokenIds: [T1] };
    await call();
    expect(endTurnCalls(combat.calls)).toStrictEqual([]);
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

  test.each([
    ['the round moved on', { ok: true, ended: false, round: 3, position: 3 }, 'run'],
    ['the turn did not move', { ok: true, ended: false, round: 2, position: 3 }, 'wait'],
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
  test.each([['a foe', foe()]])('stay where they are in the step of %s', async (_, claim) => {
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
