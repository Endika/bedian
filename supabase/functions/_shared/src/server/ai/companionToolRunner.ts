// Generated from src/server/ai/companionToolRunner.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CompanionSelf } from './companionPorts.ts';
import type { ToolCall } from './gmPorts.ts';
import type { ToolResult, ToolRunner } from './gmToolRunner.ts';

const refuse = (call: ToolCall, code: string, detail: string): ToolResult => ({
  id: call.id,
  name: call.name,
  ok: false,
  code,
  data: {},
  detail,
});

/**
 * Lets through only moves and searches of the companion's own token, rolls for its own character and, in a combat, its own
 * attacks with a weapon of its sheet and plain actions, whatever
 * catalogue the turn was given; the rest never reach the use cases. What
 * passes is run as it is for the game master, so the rules still decide whether a move is legal.
 */
export function restrictToCompanion(
  run: ToolRunner,
  self: CompanionSelf,
  inCombat = false,
): ToolRunner {
  return async (context, call) => {
    if (inCombat && (call.name === 'attack' || call.name === 'take_action')) {
      if (call.args.tokenId !== self.tokenId) {
        return refuse(call, 'not_own_token', 'you may only act with your own token');
      }
      if (call.name === 'attack' && typeof call.args.weaponId !== 'string') {
        return refuse(call, 'not_a_weapon', 'you may only attack with a weapon of your sheet');
      }
    } else if (call.name === 'search') {
      if (call.args.tokenId !== self.tokenId) {
        return refuse(call, 'not_own_token', 'you may only look with your own token');
      }
    } else if (call.name === 'move_token') {
      if (call.args.tokenId !== self.tokenId) {
        return refuse(call, 'not_own_token', 'you may only move your own token');
      }
      if (call.args.free !== undefined) {
        return refuse(call, 'not_a_walk', 'you may only walk, not reposition a token');
      }
    } else if (call.name === 'request_roll') {
      if (call.args.characterId !== self.characterId) {
        return refuse(call, 'not_own_character', 'you may only roll for your own character');
      }
    } else {
      return refuse(
        call,
        'not_a_companion_tool',
        'you may only move your token, look around and roll for yourself',
      );
    }
    return run(context, call);
  };
}
