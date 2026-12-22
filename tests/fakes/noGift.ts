import type { GiveHomebrew } from '../../src/server/ai/homebrewGift';
import { fail } from '../../src/server/ai/toolResult';

/** For the turns that give nothing to anybody. */
export const noGift: GiveHomebrew = async (_context, call) => fail(call, 'unavailable');
