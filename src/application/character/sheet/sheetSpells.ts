import type { Character, GrammaticalGender } from '../../../domain/character/Character';
import type { DerivedStats } from '../../../domain/character/DerivedStats';
import { type SlotPool, slotsOf } from '../../../domain/character/spellSlots';
import type { SheetSpellSource } from '../../../domain/mechanics/SheetLayout';
import type { RuleProfile, Spell } from '../../../domain/rules/RuleProfile';
import { formatSigned, nameOf, spellSubtitle } from '../../compendium/format';
import { titleText } from './sheetFeatures';

export interface SheetSpell {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly castingTime: string;
  readonly range: string;
  readonly description: string;
}

/** One source of spells: a class, the species or a feat, with the ability it casts with when it has one. */
export interface SheetSpellGroup {
  readonly id: string;
  readonly title: string;
  readonly ability: string | null;
  readonly saveDc: number | null;
  readonly attackBonus: string | null;
  readonly cantrips: readonly SheetSpell[];
  readonly prepared: readonly SheetSpell[];
  readonly spellbook: readonly SheetSpell[];
  /** Those the character always has ready, as a subclass or the species gives them. */
  readonly granted: readonly SheetSpell[];
}

export interface SheetSpellcasting {
  readonly groups: readonly SheetSpellGroup[];
  readonly slots: readonly SlotPool[];
  /** Armor the character is not trained with stops spellcasting. */
  readonly blocked: boolean;
}

const spellsOf = (profile: RuleProfile, ids: readonly string[]): SheetSpell[] =>
  ids
    .flatMap((id) => profile.spells.filter((spell) => spell.id === id))
    .map((spell) => asSheetSpell(spell, profile));

function asSheetSpell(spell: Spell, profile: RuleProfile): SheetSpell {
  return {
    id: spell.id,
    name: spell.name,
    subtitle: spellSubtitle(spell, nameOf(profile.spellSchools, spell.school)),
    castingTime: spell.ritual ? `${spell.castingTime} o ritual` : spell.castingTime,
    range: spell.range,
    description: spell.description,
  };
}

function groupOf(
  source: SheetSpellSource,
  profile: RuleProfile,
  gender: GrammaticalGender,
): SheetSpellGroup {
  const { casting } = source;
  return {
    id: source.id,
    title: titleText(source.title, gender),
    ability: casting === null ? null : nameOf(profile.abilities, casting.abilityId),
    saveDc: casting === null ? null : casting.saveDc,
    attackBonus: casting === null ? null : formatSigned(casting.attackBonus),
    cantrips: spellsOf(profile, source.cantripIds),
    prepared: spellsOf(
      profile,
      source.preparedIds.filter((id) => !source.grantedIds.includes(id)),
    ),
    spellbook: spellsOf(profile, source.spellbookIds),
    granted: spellsOf(profile, source.grantedIds),
  };
}

/** The spells of the character by source, the slots it has and whether its armor lets it cast. */
export function spellcastingOf(
  sources: readonly SheetSpellSource[],
  stats: DerivedStats,
  profile: RuleProfile,
  { grammaticalGender: gender, spentSlots }: Pick<Character, 'grammaticalGender' | 'spentSlots'>,
): SheetSpellcasting {
  return {
    groups: sources.map((source) => groupOf(source, profile, gender)),
    slots: slotsOf(stats, spentSlots),
    blocked: stats.spellcastingBlocked,
  };
}
