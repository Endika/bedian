// Generated from src/server/ai/combatantToolRunner.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AiCombat } from '../combat/aiCombat.ts';
import type { ToolCall } from './gmPorts.ts';
import type { ToolResult, ToolRunner } from './toolResult.ts';

/** Tools that act with a creature, named in `tokenId`. */
const ACTS_WITH_A_CREATURE = [
  'move_token',
  'search',
  'attack',
  'force_save',
  'take_action',
  'creature_roll',
];

export type PlayedTurn = { combatId: string; round: number; position: number };

const refuse = (call: ToolCall, code: string, detail: string): ToolResult => ({
  id: call.id,
  name: call.name,
  ok: false,
  code,
  data: {},
  detail,
});

/** Damage, healing, conditions and ending the combat may reach anyone. */
export function restrictToCombatant(
  run: ToolRunner,
  combat: Pick<AiCombat, 'turn'>,
  played: PlayedTurn,
): ToolRunner {
  return async (context, call) => {
    if (ACTS_WITH_A_CREATURE.includes(call.name)) {
      const turn = await combat.turn(context.campaignId);
      if (!turn) return refuse(call, 'no_combat', 'there is no combat');
      if (
        turn.combatId !== played.combatId ||
        turn.round !== played.round ||
        turn.position !== played.position
      ) {
        return refuse(call, 'turn_moved', 'the turn of this step is over');
      }
      if (!turn.tokenIds.includes(call.args.tokenId as string)) {
        return refuse(
          call,
          'not_your_turn',
          'you may only act with the creatures whose turn it is',
        );
      }
    }
    return run(context, call);
  };
}
