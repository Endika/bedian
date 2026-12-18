import type { CompanionSelf } from './companionPorts';
import type { ToolCall } from './gmPorts';
import type { ToolResult, ToolRunner } from './gmToolRunner';

const refuse = (call: ToolCall, code: string, detail: string): ToolResult => ({
  id: call.id,
  name: call.name,
  ok: false,
  code,
  data: {},
  detail,
});

/**
 * Lets through only moves of the companion's own token and rolls for its own character, whatever
 * catalogue the turn was given; the rest never reach the use cases. What
 * passes is run as it is for the game master, so the rules still decide whether a move is legal.
 */
export function restrictToCompanion(run: ToolRunner, self: CompanionSelf): ToolRunner {
  return async (context, call) => {
    if (call.name === 'move_token') {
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
        'you may only move your token and roll for yourself',
      );
    }
    return run(context, call);
  };
}
