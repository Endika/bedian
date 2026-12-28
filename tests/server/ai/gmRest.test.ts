import { describe, expect, test } from 'vitest';
import type { ToolCall } from '../../../src/application/ai/toolSpec';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { createToolRunner } from '../../../src/server/ai/gmToolRunner';
import type { ToolContext } from '../../../src/server/ai/toolResult';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';
import { createFakeSearch } from '../../fakes/fakeSearch';
import { noBoardYet, noTravel } from '../../fakes/fakeTravel';
import { noConcentration, noLastingEffect } from '../../fakes/noConcentration';
import { noDoors } from '../../fakes/noDoors';
import { noGift } from '../../fakes/noGift';
import { table } from '../board/boardFixtures';
import { CAMPAIGN, GM, KEY } from '../rest/restFixtures';
import { world } from '../rest/restWorld';

/** The rest tool wired to the real rest use case, as the game master's turn wires it. */
function setup() {
  const rest = world();
  const run = createToolRunner({
    boards: table(),
    combat: createFakeAiCombat(),
    sha256: webCryptoSha256,
    ...noDoors,
    movementFor: () => null,
    newId: () => KEY,
    move: async () => ({ ok: false, error: 'unavailable' }),
    patch: async () => ({ ok: false, error: 'unavailable' }),
    roll: async () => ({ ok: false, error: 'unavailable' }),
    travel: noTravel,
    boardOfPlace: noBoardYet,
    search: createFakeSearch(),
    touch: async () => ({ ok: true, trap: null }),
    rest: rest.apply,
    giveHomebrew: noGift,
    award: noGift,
    endConcentration: noConcentration,
    keepEffect: noLastingEffect,
    lostSpells: () => [],
  });
  const context = (callKey?: string): ToolContext => ({
    userId: GM,
    campaignId: CAMPAIGN,
    boardId: 'b',
    callKey,
  });
  const call = (args: ToolCall['args']) => ({ id: 'c1', name: 'rest', args });
  return { rest, run, context, call };
}

describe('the game master rests the party', () => {
  test('a long rest ends the day for the party, as the button of the game master does', async () => {
    const { rest, run, context, call } = setup();
    const result = await run(context('turn:1:0'), call({ kind: 'long', day: 4 }));
    expect(result).toMatchObject({ ok: true, data: { day: 5 } });
    expect(rest.state.writes).toHaveLength(1);
    expect(rest.state.writes[0]).toMatchObject({ campaignId: CAMPAIGN, day: 4 });
    expect(rest.state.writes[0]?.event.body).toMatchObject({ what: 'long', day: 4 });
  });

  test('a second night in the same turn is refused, for the day the model saw is over', async () => {
    const { rest, run, context, call } = setup();
    await run(context('turn:1:0'), call({ kind: 'long', day: 4 }));
    rest.state.dayNumber = 5;
    const again = await run(context('turn:1:1'), call({ kind: 'long', day: 4 }));
    expect(again).toMatchObject({ ok: false, code: 'day_moved' });
    expect(rest.state.writes).toHaveLength(1);
  });

  test.each([{ kind: 'long', day: 4, days: 2, interrupted: true }])(
    'a rest that does not end the day is no journey: %o',
    async (args) => {
      const { rest, run, context, call } = setup();
      const result = await run(context('turn:1:0'), call(args));
      expect(result).toMatchObject({ ok: false, code: 'invalid_request' });
      expect(rest.state.writes).toHaveLength(0);
    },
  );

  test('a short rest keeps the day and opens the window of whoever can spend hit dice', async () => {
    const { rest, run, context, call } = setup();
    const result = await run(context('turn:1:0'), call({ kind: 'short', day: 4 }));
    expect(result).toMatchObject({ ok: true, data: { day: 4 } });
    expect(rest.state.shorts).toHaveLength(1);
    expect(rest.state.writes).toHaveLength(0);
  });
});
