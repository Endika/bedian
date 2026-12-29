// Generated from src/server/ai/oncePerSpell.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ClassFeatureId } from '../../domain/character/ClassFeatures.ts';
import type { ToolCall } from './gmPorts.ts';
import { fail, type ToolResult, type ToolRunner } from './toolResult.ts';

/** Whether the server has done all that the spell does, and not only spent its slot. */
export const wasWhole = ({ data }: Pick<ToolResult, 'data'>): boolean => data.cast !== undefined;

/** An effect with the numbers of whoever sends it, as a spell that is not whole is resolved. */
export const madeUp = ({ name, args }: Pick<ToolCall, 'name' | 'args'>): boolean =>
  (name === 'attack' && args.bonus !== undefined) ||
  (name === 'force_save' && args.dc !== undefined);

const AGAIN = ['apply_damage', 'heal', 'lasting_effect'];
/** The features of which the server rolls and applies all that they do. */
const WHOLE_FEATURES: readonly unknown[] = [
  'second-wind',
  'lay-on-hands',
  'bonus-strike',
  'flurry-of-blows',
  'flurry-strike',
  'breath-cone',
  'breath-line',
  'fires-burn',
] satisfies ClassFeatureId[];

const APPLIED =
  'the spell just cast has rolled and applied all of its damage or healing already, and goes on doing what it does each turn. Only if this comes from something else, send this same call again';

const FEATURE_APPLIED =
  'the feature just used has rolled and applied all of its damage or healing already. Only if this comes from something else, send this same call again';

/** After a spell or a feature that the server resolved, doubts once the call that would do it again. */
export function oncePerSpell(run: ToolRunner): ToolRunner {
  let applied: string | null = null;
  return async (context, call) => {
    if (applied !== null && (madeUp(call) || AGAIN.includes(call.name))) {
      const detail = applied;
      applied = null;
      return fail(call, 'spell_applied', {}, detail);
    }
    const result = await run(context, call);
    if (call.name === 'cast_spell') applied = wasWhole(result) ? APPLIED : null;
    if (result.ok && WHOLE_FEATURES.includes(call.args.action)) applied = FEATURE_APPLIED;
    return result;
  };
}
