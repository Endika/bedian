// Generated from src/application/ai/awardCall.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import { type Award, type AwardRefusal, awarded } from '../character/award.ts';
import { type Cast, type CastRefusal, castSpell } from '../character/castSpell.ts';
import {
  type MagicRefusal,
  type MagicUse,
  recoverMagic,
  type SorceryAsk,
  useSorcery,
} from '../character/spentMagic.ts';
import type { ToolCall } from './toolSpec.ts';

const DETAILS: Readonly<Record<AwardRefusal | CastRefusal | MagicRefusal, string>> = {
  unknown_id:
    'that is no id of the rules: send the lowercase English name with hyphens, such as "rope", or "name" for a thing of the story that is in no book of rules',
  not_enough_coins: 'the character has not enough coins, counting all of them: narrate that',
  not_carried: 'the character does not carry that many: its sheet lists what it carries',
  spell_not_ready:
    'that is not among the spells its sheet lists as ready: narrate that the character cannot cast it',
  no_slot_needed: 'a cantrip takes no slot: go on without this call',
  no_slots_left:
    'no slot that serves is left until a rest: narrate that. Only a spell its species or a feat gives can still be cast, once between long rests',
  combat_first:
    'no combat runs yet, and this spell is cast in a turn of one: nothing was spent. Open the fight with start_combat, and narrate that the spell is about to be cast, not that it goes off nor whom it hits',
  armor_blocks: 'the character cannot cast in armor it is not trained with: narrate that',
  no_recovery:
    'its class gives no magic back, or it has already done so since its last long rest: narrate that',
  nothing_to_recover: 'it has spent nothing that this gives back: narrate that',
  no_sorcery: 'the character has no sorcery points: narrate that',
  unknown_option:
    'that is not among the metamagic its sheet lists, nor a slot it has the level to make: narrate that it cannot',
  not_enough_points: 'it has not enough sorcery points left until a long rest: narrate that',
  points_full: 'it has all its sorcery points: narrate that there is no room for more',
  slot_not_spent: 'it has all its slots of that level: narrate that it needs no other',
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
  | (Extract<Cast, { ok: true }> & { readonly price?: string })
  | { readonly ok: false; readonly code: string; readonly detail: string };

/** What the rules ask for so many of a thing, such as "5 gp"; nothing for one that is not sold. */
function priceOf(itemId: unknown, many: number, profile: RuleProfile): { price: string } | null {
  const item = profile.items.find(({ id }) => id === itemId);
  if (!item?.cost) return null;
  const { amount, currencyId } = item.cost;
  return { price: `${(amount * many) / item.bundleSize} ${currencyId}` };
}

const told = (use: MagicUse): AwardCallReading =>
  use.ok ? use : { ...use, detail: DETAILS[use.code] };

/** What a call of the game master that gives, takes or spends something makes of the sheet it is about. */
export function awardOfCall(
  call: Pick<ToolCall, 'name' | 'args'>,
  character: Character,
  profile: RuleProfile,
  beforeCombat = false,
): AwardCallReading {
  if (call.name === 'cast_spell') {
    const cast = castSpell(character, profile, {
      spellId: call.args.spellId as string,
      level: call.args.level as number | undefined,
      beforeCombat,
    });
    return cast.ok ? cast : { ...cast, detail: DETAILS[cast.code] };
  }
  if (call.name === 'recover_magic') return told(recoverMagic(character, profile));
  if (call.name === 'use_sorcery_points') {
    const { metamagic, makeSlot, burnSlot } = call.args as Record<string, unknown>;
    const ask = [{ option: metamagic }, { makeSlot }, { burnSlot }].find(
      (one) => Object.values(one)[0] !== undefined,
    );
    return told(useSorcery(character, profile, ask as SorceryAsk));
  }
  const award = awardOf(call);
  if (award.amount === 0) {
    return { ok: false, code: 'no_change', detail: 'the amount cannot be zero' };
  }
  const done = awarded(character, profile, award);
  if (!done.ok) return { ...done, detail: DETAILS[done.code] };
  return call.name === 'give_item'
    ? { ...done, ...priceOf(call.args.itemId, award.amount, profile) }
    : done;
}
