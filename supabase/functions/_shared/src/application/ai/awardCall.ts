// Generated from src/application/ai/awardCall.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import type { AwardLine } from '../../domain/gamelog/award.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import { type Award, type AwardRefusal, awarded } from '../character/award.ts';
import { type CastRefusal, castSpell } from '../character/castSpell.ts';
import type { ToolCall } from './toolSpec.ts';

const DETAILS: Readonly<Record<AwardRefusal | CastRefusal, string>> = {
  unknown_id:
    'that is no id of the rules: send the lowercase English name with hyphens, such as "rope", or "name" for a thing of the story that is in no book of rules',
  not_enough_coins: 'the character has not enough coins, counting all of them: narrate that',
  not_carried: 'the character does not carry that many: its sheet lists what it carries',
  spell_not_ready:
    'that is not among the spells its sheet lists as ready: narrate that the character cannot cast it',
  no_slot_needed: 'a cantrip takes no slot: go on without this call',
  no_slots_left:
    'no slot that serves is left until a rest: narrate that. Only a spell its species or a feat gives can still be cast, once between long rests',
  armor_blocks: 'the character cannot cast in armor it is not trained with: narrate that',
  bag_full: 'the character cannot carry any more of it',
};

function awardOf({ name, args }: Pick<ToolCall, 'name' | 'args'>): Award {
  if (name === 'change_coins') {
    return { of: 'coins', currencyId: args.currency as string, amount: args.amount as number };
  }
  const quantity = (args.quantity as number | undefined) ?? 1;
  const amount = name === 'take_item' ? -quantity : quantity;
  return args.itemId === undefined
    ? { of: 'keepsake', name: (args.name as string).trim(), amount }
    : { of: 'item', itemId: args.itemId as string, amount };
}

export type AwardCallReading =
  | { readonly ok: true; readonly character: Character; readonly line: AwardLine }
  | { readonly ok: false; readonly code: string; readonly detail: string };

/** What a call of the game master that gives, takes or spends something makes of the sheet it is about. */
export function awardOfCall(
  call: Pick<ToolCall, 'name' | 'args'>,
  character: Character,
  profile: RuleProfile,
): AwardCallReading {
  if (call.name === 'cast_spell') {
    const cast = castSpell(character, profile, {
      spellId: call.args.spellId as string,
      level: call.args.level as number | undefined,
    });
    return cast.ok ? cast : { ...cast, detail: DETAILS[cast.code] };
  }
  const award = awardOf(call);
  if (award.amount === 0) {
    return { ok: false, code: 'no_change', detail: 'the amount cannot be zero' };
  }
  const done = awarded(character, profile, award);
  return done.ok ? done : { ...done, detail: DETAILS[done.code] };
}
