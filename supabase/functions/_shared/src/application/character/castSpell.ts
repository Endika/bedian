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

/** `was` counts those spent before. */
export type SpentSlot = { readonly key: string; readonly was: number };

export type Cast =
  | {
      readonly ok: true;
      readonly character: Character;
      readonly line: AwardLine;
      /** Set for a concentration spell. */
      readonly concentrates?: { readonly spellId: string; readonly level: number };
      /** What it took, when it took something. */
      readonly slot?: SpentSlot;
    }
  | { readonly ok: false; readonly code: CastRefusal };

export const factsOf = (character: Character, profile: RuleProfile): SheetFacts =>
  standardMechanics
    .forProfile(profile)
    .sheet.facts(character, profile, deriveStats(character, profile));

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

export const diceOf = ({ description }: Pick<Spell, 'description'>): string[] => [
  ...new Set(description.match(/\d+d\d+/g) ?? []),
];

/** The dice of a cantrip grow with the level of whoever casts it, as its text lists: "5 (2d8), 11 (3d8)". */
export function diceAt(
  spell: Pick<Spell, 'level' | 'description' | 'higherLevel'>,
  characterLevel: number,
): string[] {
  const dice = diceOf(spell);
  if (spell.level > 0 || spell.higherLevel === null || dice.length === 0) return dice;
  const grown = [...spell.higherLevel.matchAll(/(\d+) \((\S+)\)/g)]
    .filter(([, level]) => Number(level) <= characterLevel)
    .map(([, , more]) => more as string);
  return grown.length > 0 ? grown.slice(-1) : dice;
}

export const rollsOf = ({ description }: Pick<Spell, 'description'>): ('attack' | 'save')[] => [
  ...(/ataques? de conjuro/.test(description) ? (['attack'] as const) : []),
  ...(/tiradas? de salvación/.test(description) ? (['save'] as const) : []),
];

/**
 * By its text: damage dice aimed at a target or whoever fails; a teleport mishap does not count.
 */
export const isHarmful = (spell: Pick<Spell, 'castingTime' | 'description'>): boolean =>
  spell.castingTime.startsWith('Acción') &&
  (rollsOf(spell).length > 0
    ? diceOf(spell).length > 0 && spell.description.includes('daño')
    : /\dd\d[^.]* de daño[^.]* al objetivo/.test(spell.description));

export type FreeSpellLeft = FreeSpell & { readonly left: number | null };

export const freeSpellsLeft = (character: Character, profile: RuleProfile): FreeSpellLeft[] =>
  factsOf(character, profile).freeSpells.map((spell) => ({
    ...spell,
    left:
      spell.uses === null
        ? null
        : Math.max(0, spell.uses - (character.spentSlots?.[freeKey(spell.spellId)] ?? 0)),
  }));

export type CastChoice = { readonly level: number; readonly slot: boolean };

/** By spell id; a cantrip that keeps nothing up needs none. */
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

/** No slot when the class allows it and no higher level is asked; or why it cannot. */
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
    /** A harmful spell before combat would come to nothing. */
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
    const slot = { key: freeKey(spellId), was: character.spentSlots?.[freeKey(spellId)] ?? 0 };
    return {
      ok: true,
      character: withSpentSlots(character, slot.key, slot.was + 1),
      line,
      slot,
      ...held(spell.level),
    };
  }
  const pool = slotFor(slotsOf(stats, character.spentSlots), Math.max(spell.level, level));
  if (pool === undefined) return refused('no_slots_left');
  const slot = { key: pool.key, was: pool.total - pool.left };
  return {
    ok: true,
    character: withSpentSlots(character, slot.key, slot.was + 1),
    line: { of: 'spell', what: spell.name, amount: pool.level },
    slot,
    ...held(pool.level),
  };
}
