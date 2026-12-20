import { describe, expect, test } from 'vitest';
import { restrictToCombatant } from '../../../src/server/ai/combatantToolRunner';
import type { ToolCall } from '../../../src/server/ai/gmPorts';
import type { ToolContext, ToolResult } from '../../../src/server/ai/toolResult';
import { createFakeAiCombat } from '../../fakes/fakeAiCombat';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const T1 = 'a0000000-0000-4000-8000-000000000001';
const T2 = 'a0000000-0000-4000-8000-000000000002';
const context: ToolContext = { userId: 'gm', campaignId: CAMPAIGN, boardId: 'b1' };
const call = (name: string, args: ToolCall['args'] = { tokenId: T1 }): ToolCall => ({
  id: 'c1',
  name,
  args,
});
const PLAYED = { combatId: 'k1', round: 2, position: 3 };

function setup(
  turn: { combatId: string; round: number; position: number; tokenIds: string[] } | null,
) {
  const combat = createFakeAiCombat();
  combat.answers.turn = turn;
  const ran: ToolCall[] = [];
  const inner = async (_context: ToolContext, one: ToolCall): Promise<ToolResult> => {
    ran.push(one);
    return { id: one.id, name: one.name, ok: true, data: { ran: true } };
  };
  return { combat, ran, run: restrictToCombatant(inner, combat, PLAYED) };
}

describe.each(['move_token', 'search', 'attack', 'force_save', 'take_action', 'creature_roll'])(
  '%s',
  (name) => {
    test('goes through with a creature of the slot in turn', async () => {
      const { run, ran, combat } = setup({ ...PLAYED, tokenIds: [T1, T2] });
      expect(await run(context, call(name))).toStrictEqual({
        id: 'c1',
        name,
        ok: true,
        data: { ran: true },
      });
      expect(ran).toHaveLength(1);
      expect(combat.calls).toStrictEqual([{ method: 'turn', args: [CAMPAIGN] }]);
    });

    test('is refused for a creature that is not of the slot', async () => {
      const { run, ran } = setup({ ...PLAYED, tokenIds: [T2] });
      expect(await run(context, call(name))).toStrictEqual({
        id: 'c1',
        name,
        ok: false,
        code: 'not_your_turn',
        data: {},
        detail: 'you may only act with the creatures whose turn it is',
      });
      expect(ran).toStrictEqual([]);
    });

    test('is refused once the combat is on another turn, of the same round or of another', async () => {
      for (const moved of [
        { combatId: 'k1', round: 3, position: 3 },
        { combatId: 'k1', round: 2, position: 4 },
        { combatId: 'k2', round: 2, position: 3 },
      ]) {
        const { run, ran } = setup({ ...moved, tokenIds: [T1] });
        expect(await run(context, call(name))).toMatchObject({
          ok: false,
          code: 'turn_moved',
          detail: 'the turn of this step is over',
        });
        expect(ran).toStrictEqual([]);
      }
    });

    test('is refused when there is no combat', async () => {
      const { run, ran } = setup(null);
      expect(await run(context, call(name))).toMatchObject({
        ok: false,
        code: 'no_combat',
        detail: 'there is no combat',
      });
      expect(ran).toStrictEqual([]);
    });
  },
);

describe.each(['apply_damage', 'heal', 'set_condition', 'stabilize', 'end_combat', 'start_combat'])(
  '%s',
  (name) => {
    test('reaches whoever it is about, with no look at the turn', async () => {
      const { run, ran, combat } = setup(null);
      expect(await run(context, call(name, { tokenId: T2 }))).toMatchObject({ ok: true });
      expect(ran).toHaveLength(1);
      expect(combat.calls).toStrictEqual([]);
    });
  },
);
