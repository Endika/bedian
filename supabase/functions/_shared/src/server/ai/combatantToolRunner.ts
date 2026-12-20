// Generated from src/server/ai/combatantToolRunner.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AiCombat } from '../combat/aiCombat.ts';
import type { ToolCall } from './gmPorts.ts';
import type { ToolResult, ToolRunner } from './gmToolRunner.ts';

/** The tools that act with a creature, named in `tokenId`: what is played in a turn is the turn of one slot. */
const ACTS_WITH_A_CREATURE = [
  'move_token',
  'search',
  'attack',
  'force_save',
  'take_action',
  'creature_roll',
];

/** Which turn of the combat a step plays. */
export type PlayedTurn = { combatId: string; round: number; position: number };

const refuse = (call: ToolCall, code: string, detail: string): ToolResult => ({
  id: call.id,
  name: call.name,
  ok: false,
  code,
  data: {},
  detail,
});

/**
 * In a step that plays the turn of a slot of the combat, lets the tools that act with a creature act only with the
 * creatures of that slot, and only while the combat is still on that turn; the rest (damage, healing, conditions, the
 * end of the combat) reach whoever they are about. What passes is run as it is, so the rules still decide whether
 * the act is legal.
 */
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
