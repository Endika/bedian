// Generated from src/application/character/castSpell.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import { deriveStats } from '../../domain/character/deriveStats.ts';
import { freeKey, slotFor, slotsOf, withSpentSlots } from '../../domain/character/spellSlots.ts';
import type { AwardLine } from '../../domain/gamelog/award.ts';
import { standardMechanics } from '../../domain/mechanics/MechanicsRegistry.ts';
import type { FreeSpell, SheetFacts } from '../../domain/mechanics/SheetLayout.ts';
import type { RuleProfile, Spell } from '../../domain/rules/RuleProfile.ts';

export type CastRefusal = 'spell_not_ready' | 'no_slot_needed' | 'no_slots_left' | 'armor_blocks';

export type Cast =
  | { readonly ok: true; readonly character: Character; readonly line: AwardLine }
  | { readonly ok: false; readonly code: CastRefusal };

/** What the rules say of a character for its sheet. */
export const factsOf = (character: Character, profile: RuleProfile): SheetFacts =>
  standardMechanics
    .forProfile(profile)
    .sheet.facts(character, profile, deriveStats(character, profile));

/** The spells a character has ready, whatever gives them, each once. */
export function readySpells(character: Character, profile: RuleProfile): Spell[] {
  const { spellSources } = factsOf(character, profile);
  const ids = new Set(
    spellSources.flatMap(({ cantripIds, preparedIds, grantedIds }) => [
      ...cantripIds,
      ...preparedIds,
      ...grantedIds,
    ]),
  );
  return profile.spells.filter(({ id }) => ids.has(id));
}

export type FreeSpellLeft = FreeSpell & { readonly left: number | null };

/** The spells a character casts without a slot, with how many times are left of those that are counted. */
export const freeSpellsLeft = (character: Character, profile: RuleProfile): FreeSpellLeft[] =>
  factsOf(character, profile).freeSpells.map((spell) => ({
    ...spell,
    left:
      spell.uses === null
        ? null
        : Math.max(0, spell.uses - (character.spentSlots?.[freeKey(spell.spellId)] ?? 0)),
  }));

/** The character after it casts a spell, without a slot when its class lets it and none higher is asked for, and the line that tells it; or why it cannot. */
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
  const free = freeSpellsLeft(character, profile).find((one) => one.spellId === spellId);
  if (free !== undefined && free.left !== 0 && level <= spell.level) {
    const line = { of: 'free-spell', what: spell.name, amount: spell.level } as const;
    if (free.uses === null) return { ok: true, character, line };
    const spent = character.spentSlots?.[freeKey(spellId)] ?? 0;
    return { ok: true, character: withSpentSlots(character, freeKey(spellId), spent + 1), line };
  }
  const slot = slotFor(slotsOf(stats, character.spentSlots), Math.max(spell.level, level));
  if (slot === undefined) return refused('no_slots_left');
  return {
    ok: true,
    character: withSpentSlots(character, slot.key, slot.total - slot.left + 1),
    line: { of: 'spell', what: spell.name, amount: slot.level },
  };
}
