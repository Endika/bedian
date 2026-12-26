// Generated from src/application/character/castSpell.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import { deriveStats } from '../../domain/character/deriveStats.ts';
import { freeKey, slotFor, slotsOf, withSpentSlots } from '../../domain/character/spellSlots.ts';
import type { AwardLine } from '../../domain/gamelog/award.ts';
import { standardMechanics } from '../../domain/mechanics/MechanicsRegistry.ts';
import type { FreeSpell, SheetFacts } from '../../domain/mechanics/SheetLayout.ts';
import type { RuleProfile, Spell } from '../../domain/rules/RuleProfile.ts';

export type CastRefusal =
  'spell_not_ready' | 'no_slot_needed' | 'no_slots_left' | 'armor_blocks' | 'combat_first';

export type Cast =
  | {
      readonly ok: true;
      readonly character: Character;
      readonly line: AwardLine;
      /** Set for a spell that lasts while its caster concentrates on it. */
      readonly concentrates?: { readonly spellId: string; readonly level: number };
    }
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

/** The dice the text of a spell names. */
export const diceOf = ({ description }: Pick<Spell, 'description'>): string[] => [
  ...new Set(description.match(/\d+d\d+/g) ?? []),
];

/** What is rolled for a spell to take effect, by its text. */
export const rollsOf = ({ description }: Pick<Spell, 'description'>): ('attack' | 'save')[] => [
  ...(/ataques? de conjuro/.test(description) ? (['attack'] as const) : []),
  ...(/tiradas? de salvación/.test(description) ? (['save'] as const) : []),
];

/**
 * Whether a spell is cast in a moment to hurt somebody, by its text: its dice of damage are for a target or for whoever
 * fails. One that only says what goes wrong with it, such as a teleport, is not.
 */
export const isHarmful = (spell: Pick<Spell, 'castingTime' | 'description'>): boolean =>
  spell.castingTime.startsWith('Acción') &&
  (rollsOf(spell).length > 0
    ? diceOf(spell).length > 0 && spell.description.includes('daño')
    : /\dd\d[^.]* de daño[^.]* al objetivo/.test(spell.description));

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

/** A way to cast a spell now: the level it is cast at, 0 for a cantrip, and whether it takes a slot. */
export type CastChoice = { readonly level: number; readonly slot: boolean };

/** The ways a character can cast now each spell it has ready, by the id of the spell; a cantrip that keeps nothing up needs none. */
export function castChoices(
  character: Character,
  profile: RuleProfile,
): ReadonlyMap<string, readonly CastChoice[]> {
  const stats = deriveStats(character, profile);
  if (stats.spellcastingBlocked) return new Map();
  const left = slotsOf(stats, character.spentSlots).filter((pool) => pool.left > 0);
  const levels = [...new Set(left.map(({ level }) => level))].sort((a, b) => a - b);
  const free = new Set(
    freeSpellsLeft(character, profile)
      .filter((spell) => spell.left !== 0)
      .map(({ spellId }) => spellId),
  );
  return new Map(
    readySpells(character, profile).map(({ id, level: own, concentration }) => {
      if (own === 0) return [id, concentration ? [{ level: 0, slot: false }] : []];
      const bySlot = levels
        .filter((level) => (free.has(id) ? level > own : level >= own))
        .map((level) => ({ level, slot: true }));
      return [id, free.has(id) ? [{ level: own, slot: false }, ...bySlot] : bySlot];
    }),
  );
}

/** The character after it casts a spell, without a slot when its class lets it and none higher is asked for, and the line that tells it; or why it cannot. */
export function castSpell(
  character: Character,
  profile: RuleProfile,
  {
    spellId,
    level = 1,
    beforeCombat = false,
  }: {
    readonly spellId: string;
    readonly level?: number | undefined;
    /** Whether foes stand in sight and no combat runs yet, when a harmful spell would come to nothing. */
    readonly beforeCombat?: boolean;
  },
): Cast {
  const refused = (code: CastRefusal): Cast => ({ ok: false, code });
  const spell = readySpells(character, profile).find(({ id }) => id === spellId);
  if (spell === undefined) return refused('spell_not_ready');
  if (spell.level === 0 && !spell.concentration) return refused('no_slot_needed');
  if (beforeCombat && isHarmful(spell)) return refused('combat_first');
  const stats = deriveStats(character, profile);
  if (stats.spellcastingBlocked) return refused('armor_blocks');
  const held = (at: number) =>
    spell.concentration ? { concentrates: { spellId, level: at } } : {};
  if (spell.level === 0) {
    return {
      ok: true,
      character,
      line: { of: 'free-spell', what: spell.name, amount: 1 },
      ...held(0),
    };
  }
  const free = freeSpellsLeft(character, profile).find((one) => one.spellId === spellId);
  if (free !== undefined && free.left !== 0 && level <= spell.level) {
    const line = { of: 'free-spell', what: spell.name, amount: spell.level } as const;
    if (free.uses === null) return { ok: true, character, line, ...held(spell.level) };
    const spent = character.spentSlots?.[freeKey(spellId)] ?? 0;
    return {
      ok: true,
      character: withSpentSlots(character, freeKey(spellId), spent + 1),
      line,
      ...held(spell.level),
    };
  }
  const slot = slotFor(slotsOf(stats, character.spentSlots), Math.max(spell.level, level));
  if (slot === undefined) return refused('no_slots_left');
  return {
    ok: true,
    character: withSpentSlots(character, slot.key, slot.total - slot.left + 1),
    line: { of: 'spell', what: spell.name, amount: slot.level },
    ...held(slot.level),
  };
}
