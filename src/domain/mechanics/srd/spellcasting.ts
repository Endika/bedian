import type { PactMagicStats, SpellcastingStats } from '../../character/DerivedStats';
import type { Spellcasting } from '../../rules/RuleProfile';
import type { AbilityModifiers } from './abilityScores';
import { multiclassEntry } from './multiclass';
import type { ResolvedCharacter } from './resolveCharacter';

const SAVE_DC_BASE = 8;

export const saveDc = (proficiencyBonus: number, modifier: number): number =>
  SAVE_DC_BASE + proficiencyBonus + modifier;

export const attackBonus = (proficiencyBonus: number, modifier: number): number =>
  proficiencyBonus + modifier;

interface Caster {
  readonly classId: string;
  readonly level: number;
  readonly spellcasting: Spellcasting;
  /** What the class adds to the spellcaster level of multiclassing; null when it does not cast with shared slots. */
  readonly sharedLevel: number | null;
}

function casters(resolved: ResolvedCharacter): Caster[] {
  return resolved.classes.flatMap(({ levels, definition }) => {
    const { spellcasting } = definition;
    if (spellcasting === null) {
      return [];
    }
    const { casterShare } = multiclassEntry(resolved.profile, definition.id);
    const half = Math.ceil(levels.level / 2);
    return {
      classId: definition.id,
      level: levels.level,
      spellcasting,
      sharedLevel: casterShare === null ? null : casterShare === 'full' ? levels.level : half,
    };
  });
}

export function classSpellcasting(
  resolved: ResolvedCharacter,
  modifiers: AbilityModifiers,
  proficiencyBonus: number,
): SpellcastingStats[] {
  return casters(resolved).map(({ classId, level, spellcasting }) => {
    const modifier = modifiers[spellcasting.ability];
    return {
      classId,
      abilityId: spellcasting.ability,
      saveDc: saveDc(proficiencyBonus, modifier),
      attackBonus: attackBonus(proficiencyBonus, modifier),
      cantripsKnown: spellcasting.cantripsKnown[level - 1] as number,
      spellsPrepared: spellcasting.spellsPrepared[level - 1] as number,
    };
  });
}

/** Spell slots by spell level - 1: the class table for one caster, the multiclass table for several; Pact Magic is apart. */
export function spellSlots(resolved: ResolvedCharacter): number[] {
  const sharing = casters(resolved).filter(({ sharedLevel }) => sharedLevel !== null);
  const [only, second] = sharing;
  if (only === undefined) {
    return Array.from({ length: 9 }, () => 0);
  }
  if (second === undefined) {
    return [...(only.spellcasting.spellSlots[only.level - 1] as readonly number[])];
  }
  const total = sharing.reduce((sum, { sharedLevel }) => sum + (sharedLevel as number), 0);
  return [...(resolved.profile.multiclassing.casterSpellSlots[total - 1] as readonly number[])];
}

export function pactMagic(resolved: ResolvedCharacter): PactMagicStats | null {
  const pact = casters(resolved).find(({ spellcasting }) => spellcasting.recoversOnShortRest);
  if (pact === undefined) {
    return null;
  }
  const row = pact.spellcasting.spellSlots[pact.level - 1] as readonly number[];
  const slotLevel = row.reduce((last, slots, index) => (slots > 0 ? index : last), -1) + 1;
  return slotLevel === 0 ? null : { slotLevel, slots: row[slotLevel - 1] as number };
}
