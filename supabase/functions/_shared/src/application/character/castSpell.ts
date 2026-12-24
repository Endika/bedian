// Generated from src/application/character/castSpell.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import { deriveStats } from '../../domain/character/deriveStats.ts';
import { slotFor, slotsOf, withSpentSlots } from '../../domain/character/spellSlots.ts';
import type { AwardLine } from '../../domain/gamelog/award.ts';
import { standardMechanics } from '../../domain/mechanics/MechanicsRegistry.ts';
import type { RuleProfile, Spell } from '../../domain/rules/RuleProfile.ts';

export type CastRefusal = 'spell_not_ready' | 'no_slot_needed' | 'no_slots_left' | 'armor_blocks';

export type Cast =
  | { readonly ok: true; readonly character: Character; readonly line: AwardLine }
  | { readonly ok: false; readonly code: CastRefusal };

/** The spells a character has ready, whatever gives them, each once. */
export function readySpells(character: Character, profile: RuleProfile): Spell[] {
  const stats = deriveStats(character, profile);
  const { spellSources } = standardMechanics
    .forProfile(profile)
    .sheet.facts(character, profile, stats);
  const ids = new Set(
    spellSources.flatMap(({ cantripIds, preparedIds, grantedIds }) => [
      ...cantripIds,
      ...preparedIds,
      ...grantedIds,
    ]),
  );
  return profile.spells.filter(({ id }) => ids.has(id));
}

/** The character after it casts a spell with a slot, and the line that tells it; or why it cannot. */
export function castSpell(
  character: Character,
  profile: RuleProfile,
  { spellId, level = 1 }: { readonly spellId: string; readonly level?: number | undefined },
): Cast {
  const refused = (code: CastRefusal): Cast => ({ ok: false, code });
  const spell = readySpells(character, profile).find(({ id }) => id === spellId);
  if (spell === undefined) return refused('spell_not_ready');
  if (spell.level === 0) return refused('no_slot_needed');
  const stats = deriveStats(character, profile);
  if (stats.spellcastingBlocked) return refused('armor_blocks');
  const slot = slotFor(slotsOf(stats, character.spentSlots), Math.max(spell.level, level));
  if (slot === undefined) return refused('no_slots_left');
  return {
    ok: true,
    character: withSpentSlots(character, slot.key, slot.total - slot.left + 1),
    line: { of: 'spell', what: spell.name, amount: slot.level },
  };
}
