import type { EndConcentration } from '../../src/server/ai/endConcentration';
import type { KeepEffect } from '../../src/server/ai/lastingEffectTool';
import { fail } from '../../src/server/ai/toolResult';

/** For the turns in which nobody lets go of a spell. */
export const noConcentration: EndConcentration = async (_context, call) =>
  fail(call, 'not_concentrating');

/** Keeps up no effect either. */
export const noLastingEffect: KeepEffect = async (call) => ({
  id: call.id,
  name: call.name,
  ok: false,
  code: 'not_concentrating',
  data: {},
});
