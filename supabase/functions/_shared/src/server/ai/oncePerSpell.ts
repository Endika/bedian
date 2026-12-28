// Generated from src/server/ai/oncePerSpell.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ToolCall } from './gmPorts.ts';
import { fail, type ToolResult, type ToolRunner } from './toolResult.ts';

/** Whether the server has done all that the spell does, and not only spent its slot. */
export const wasWhole = ({ data }: Pick<ToolResult, 'data'>): boolean => data.cast !== undefined;

/** An effect with the numbers of whoever sends it, as a spell that is not whole is resolved. */
export const madeUp = ({ name, args }: Pick<ToolCall, 'name' | 'args'>): boolean =>
  (name === 'attack' && args.bonus !== undefined) ||
  (name === 'force_save' && args.dc !== undefined);

const AGAIN = ['apply_damage', 'heal', 'lasting_effect'];
const APPLIED =
  'the spell just cast has rolled and applied all of its damage or healing already, and goes on doing what it does each turn. Only if this comes from something else, send this same call again';

/** After a spell that the server resolved, doubts once the call that would do it again. */
export function oncePerSpell(run: ToolRunner): ToolRunner {
  let applied = false;
  return async (context, call) => {
    if (applied && (madeUp(call) || AGAIN.includes(call.name))) {
      applied = false;
      return fail(call, 'spell_applied', {}, APPLIED);
    }
    const result = await run(context, call);
    if (call.name === 'cast_spell') applied = wasWhole(result);
    return result;
  };
}
