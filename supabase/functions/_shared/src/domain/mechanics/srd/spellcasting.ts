// Generated from src/domain/mechanics/srd/spellcasting.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { PactMagicStats, SpellcastingStats } from '../../character/DerivedStats.ts';
import type { Effect, Spellcasting } from '../../rules/RuleProfile.ts';
import { sum } from '../../shared/lists.ts';
import type { AbilityModifiers } from './abilityScores.ts';
import { multiclassEntry } from './multiclass.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

const SAVE_DC_BASE = 8;

export const saveDc = (proficiencyBonus: number, modifier: number): number =>
  SAVE_DC_BASE + proficiencyBonus + modifier;

export const attackBonus = (proficiencyBonus: number, modifier: number): number =>
  proficiencyBonus + modifier;

export interface Caster {
  readonly classId: string;
  readonly level: number;
  readonly spellcasting: Spellcasting;
  /** What the class adds to the spellcaster level of multiclassing; null when it does not cast with shared slots. */
  readonly sharedLevel: number | null;
}

export function casters(resolved: ResolvedCharacter): Caster[] {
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

/** Cantrips an option gives: from the list of its own class, which the class counts as known, or from another. */
export interface CantripGrant {
  readonly sourceId: string;
  readonly classId: string;
  readonly listClassId: string;
  readonly count: number;
}

export function cantripGrants({ featureOptions, profile }: ResolvedCharacter): CantripGrant[] {
  return featureOptions.flatMap(({ classId, option, classLevel }) =>
    profile.effects
      .filter(({ id }) => id === option.id)
      .flatMap(({ effects }) => effects)
      .filter(({ minClassLevel }) => minClassLevel === undefined || classLevel >= minClassLevel)
      .filter(
        (effect): effect is Extract<Effect, { kind: 'extra-cantrips' }> =>
          effect.kind === 'extra-cantrips',
      )
      .map((effect) => ({
        sourceId: option.id,
        classId,
        listClassId: effect.listClassId ?? classId,
        count: effect.count,
      })),
  );
}

/** The cantrips a class knows: its table plus those options give from its own list. */
export function cantripsKnownBy(
  resolved: ResolvedCharacter,
  { classId, level, spellcasting }: Caster,
): number {
  return (
    (spellcasting.cantripsKnown[level - 1] as number) +
    sum(
      cantripGrants(resolved)
        .filter((grant) => grant.classId === classId && grant.listClassId === classId)
        .map(({ count }) => count),
    )
  );
}

export function classSpellcasting(
  resolved: ResolvedCharacter,
  modifiers: AbilityModifiers,
  proficiencyBonus: number,
): SpellcastingStats[] {
  return casters(resolved).map((caster) => {
    const { classId, level, spellcasting } = caster;
    const modifier = modifiers[spellcasting.ability];
    return {
      classId,
      abilityId: spellcasting.ability,
      saveDc: saveDc(proficiencyBonus, modifier),
      attackBonus: attackBonus(proficiencyBonus, modifier),
      cantripsKnown: cantripsKnownBy(resolved, caster),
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
