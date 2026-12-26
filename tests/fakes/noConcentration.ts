import type { EndConcentration } from '../../src/server/ai/endConcentration';
import { fail } from '../../src/server/ai/toolResult';

/** For the turns in which nobody lets go of a spell. */
export const noConcentration: EndConcentration = async (_context, call) =>
  fail(call, 'not_concentrating');
