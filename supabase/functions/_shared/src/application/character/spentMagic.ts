// Generated from src/application/character/spentMagic.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import { deriveStats } from '../../domain/character/deriveStats.ts';
import {
  PACT_SLOTS,
  type SlotPool,
  SORCERY_POINTS,
  slotsOf,
  withSpentSlots,
} from '../../domain/character/spellSlots.ts';
import type { AwardLine } from '../../domain/gamelog/award.ts';
import type { MagicRecovery, Sorcery } from '../../domain/mechanics/SheetLayout.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import { factsOf } from './castSpell.ts';

/** The highest slot that Arcane Recovery gives back. */
const MAX_RECOVERED_LEVEL = 5;

export type MagicRefusal =
  | 'no_recovery'
  | 'nothing_to_recover'
  | 'no_sorcery'
  | 'unknown_option'
  | 'not_enough_points'
  | 'points_full'
  | 'no_slots_left'
  | 'slot_not_spent';

export type MagicUse =
  | { readonly ok: true; readonly character: Character; readonly line: AwardLine }
  | { readonly ok: false; readonly code: MagicRefusal };

const refused = (code: MagicRefusal): MagicUse => ({ ok: false, code });

const spentOf = (character: Character, key: string): number => character.spentSlots?.[key] ?? 0;

/** The features of a character that can still give back some magic before a long rest. */
export const recoveriesLeft = (character: Character, profile: RuleProfile): MagicRecovery[] =>
  factsOf(character, profile).recoveries.filter(({ id }) => spentOf(character, id) === 0);

/** The points of a sorcerer with how many are left, or null for whoever has none. */
export function sorceryLeft(
  character: Character,
  profile: RuleProfile,
): (Sorcery & { readonly left: number }) | null {
  const { sorcery } = factsOf(character, profile);
  return (
    sorcery && {
      ...sorcery,
      left: Math.max(0, sorcery.points - spentOf(character, SORCERY_POINTS)),
    }
  );
}

const poolsOf = (character: Character, profile: RuleProfile): SlotPool[] =>
  slotsOf(deriveStats(character, profile), character.spentSlots);

/** The character with the highest slots it has spent back, as many as fit in so many levels. */
function withSlotsBack(character: Character, pools: readonly SlotPool[], levels: number) {
  let budget = levels;
  let after = character;
  const able = pools.filter(({ key, level }) => key !== PACT_SLOTS && level <= MAX_RECOVERED_LEVEL);
  for (const { key, level, total, left } of [...able].reverse()) {
    const back = Math.min(total - left, Math.floor(budget / level));
    budget -= back * level;
    after = withSpentSlots(after, key, total - left - back);
  }
  return { after, amount: levels - budget };
}

function given(
  character: Character,
  profile: RuleProfile,
  { gives }: MagicRecovery,
): { after: Character; amount: number } {
  if (gives.kind === 'slots') {
    return withSlotsBack(character, poolsOf(character, profile), gives.levels);
  }
  const key = gives.kind === 'pact' ? PACT_SLOTS : SORCERY_POINTS;
  const pact = poolsOf(character, profile).find((pool) => pool.key === PACT_SLOTS)?.total ?? 0;
  const most = gives.kind === 'points' ? gives.points : gives.whole ? pact : Math.ceil(pact / 2);
  const amount = Math.min(spentOf(character, key), most);
  return { after: withSpentSlots(character, key, spentOf(character, key) - amount), amount };
}

/** The character after a feature of its class gives it back some of its magic, the first that has something to give. */
export function recoverMagic(character: Character, profile: RuleProfile): MagicUse {
  const recoveries = recoveriesLeft(character, profile);
  if (recoveries.length === 0) return refused('no_recovery');
  for (const recovery of recoveries) {
    const { after, amount } = given(character, profile, recovery);
    if (amount > 0) {
      return {
        ok: true,
        character: withSpentSlots(after, recovery.id, 1),
        line: { of: 'slots', what: recovery.name, amount },
      };
    }
  }
  return refused('nothing_to_recover');
}

/** What a sorcerer does with its points: an option of Metamagic, a slot it makes, or a slot it turns into points. */
export type SorceryAsk =
  { readonly option: string } | { readonly makeSlot: number } | { readonly burnSlot: number };

const slotName = (level: number): string => `espacio de nivel ${level}`;

const told = (what: string, amount: number): AwardLine => ({ of: 'sorcery', what, amount });

/** The character after it uses its sorcery points; a slot it makes takes the place of one it has spent. */
export function useSorcery(character: Character, profile: RuleProfile, ask: SorceryAsk): MagicUse {
  const sorcery = sorceryLeft(character, profile);
  if (sorcery === null) return refused('no_sorcery');
  const { left, points, options, slotCosts } = sorcery;
  const withPoints = (after: Character, gained: number) =>
    withSpentSlots(after, SORCERY_POINTS, points - left - gained);
  const slotAt = (wanted: number, able: (pool: SlotPool) => boolean) =>
    poolsOf(character, profile).find((pool) => pool.key === String(wanted) && able(pool));
  if ('burnSlot' in ask) {
    const slot = slotAt(ask.burnSlot, (pool) => pool.left > 0);
    if (slot === undefined) return refused('no_slots_left');
    const gained = Math.min(slot.level, points - left);
    if (gained === 0) return refused('points_full');
    return {
      ok: true,
      character: withPoints(
        withSpentSlots(character, slot.key, slot.total - slot.left + 1),
        gained,
      ),
      line: told(slotName(slot.level), gained),
    };
  }
  if ('makeSlot' in ask) {
    const cost = slotCosts[ask.makeSlot - 1];
    if (cost === undefined) return refused('unknown_option');
    if (cost > left) return refused('not_enough_points');
    const slot = slotAt(ask.makeSlot, (pool) => pool.left < pool.total);
    if (slot === undefined) return refused('slot_not_spent');
    return {
      ok: true,
      character: withPoints(withSpentSlots(character, slot.key, slot.total - slot.left - 1), -cost),
      line: told(slotName(slot.level), -cost),
    };
  }
  const option = options.find(({ id }) => id === ask.option);
  if (option === undefined) return refused('unknown_option');
  if (option.cost > left) return refused('not_enough_points');
  return {
    ok: true,
    character: withPoints(character, -option.cost),
    line: told(option.name, -option.cost),
  };
}
