import type { LevelUpOptions } from '../../../domain/character/Advancement';
import type { Character, Personality } from '../../../domain/character/Character';
import type { SkillProficiency } from '../../../domain/character/DerivedStats';
import { deriveStats } from '../../../domain/character/deriveStats';
import { levelUpOptions } from '../../../domain/character/levelUp';
import {
  characterAtTable,
  type HomebrewTable,
  homebrewStanding,
} from '../../../domain/mechanics/homebrewAtTable';
import {
  type MechanicsRegistry,
  standardMechanics,
} from '../../../domain/mechanics/MechanicsRegistry';
import type { SheetBlockId } from '../../../domain/mechanics/SheetLayout';
import type { Item, RuleProfile } from '../../../domain/rules/RuleProfile';
import { abilityAbbreviation, formatMetres, formatSigned, nameOf } from '../../compendium/format';
import { PERSONALITY_FIELDS } from '../personality';
import { catalogueOf, disambiguate } from '../wizard/catalogue';
import { type HomebrewCard, homebrewCards } from './homebrew';
import { type Identity, identityOf } from './identity';
import { featureGroups, type SheetFeatureGroup } from './sheetFeatures';
import { proficiencyRows, type SheetProficiency } from './sheetProficiencies';
import { type SheetSpellcasting, spellcastingOf } from './sheetSpells';

export interface SheetAbility {
  readonly id: string;
  readonly name: string;
  readonly abbreviation: string;
  readonly score: number;
  readonly modifier: string;
}

export interface SheetSave {
  readonly id: string;
  readonly name: string;
  readonly bonus: string;
  readonly proficient: boolean;
}

export interface SheetSkill {
  readonly id: string;
  readonly name: string;
  readonly ability: string;
  readonly bonus: string;
  readonly proficiency: SkillProficiency;
}

export interface SheetCombat {
  readonly maxHitPoints: number;
  readonly armorClass: number;
  readonly armorSource: string;
  readonly initiative: string;
  readonly speed: string;
  readonly hitDice: string;
  readonly proficiencyBonus: string;
  readonly passivePerception: number;
  /** Set when the armor worn is one the character is not trained with. */
  readonly armorWarning: string | null;
  /** Set when the armor worn gives disadvantage on Stealth checks. */
  readonly stealthWarning: string | null;
}

export interface SheetItem {
  readonly itemId: string;
  readonly name: string;
  readonly quantity: number;
  readonly equipped: boolean;
  /** Whether wearing or wielding it means something: armor, shields and weapons. */
  readonly wearable: boolean;
  /** Whether it is a pack that holds other items, which the sheet opens. */
  readonly openable: boolean;
}

export interface SheetCoin {
  readonly currencyId: string;
  readonly name: string;
  readonly abbreviation: string;
  readonly amount: number;
}

export interface SheetPersonalityField {
  readonly field: keyof Personality;
  readonly label: string;
  readonly hint: string;
  readonly text: string;
}

/** Whether the character can take its next level now, needs more experience, or has reached the last one. */
export type SheetProgress =
  | { readonly kind: 'ready' }
  | { readonly kind: 'needs-experience'; readonly missing: number }
  | { readonly kind: 'max-level' };

export interface SheetModel {
  readonly name: string;
  readonly identity: Identity;
  readonly experience: { readonly current: number; readonly next: number | null };
  readonly progress: SheetProgress;
  readonly blocks: readonly SheetBlockId[];
  readonly abilities: readonly SheetAbility[];
  readonly savingThrows: readonly SheetSave[];
  readonly skills: readonly SheetSkill[];
  readonly combat: SheetCombat;
  readonly features: readonly SheetFeatureGroup[];
  readonly proficiencies: readonly SheetProficiency[];
  readonly equipment: readonly SheetItem[];
  readonly homebrew: readonly HomebrewCard[];
  readonly coins: readonly SheetCoin[];
  readonly spellcasting: SheetSpellcasting;
  readonly personality: readonly SheetPersonalityField[];
  readonly notes: string;
}

const ARMOR_SOURCES = {
  armor: 'Armadura',
  unarmored: 'Sin armadura',
  'unarmored-defense': 'Defensa sin armadura',
} as const;

export const UNTRAINED_ARMOR =
  'Llevas una armadura que no sabes usar: no puedes lanzar conjuros y tienes desventaja en las pruebas de Fuerza y Destreza.';

export const STEALTH_DISADVANTAGE =
  'Tu armadura es ruidosa: tienes desventaja en las pruebas de Sigilo.';

function equipmentOf(character: Character, profile: RuleProfile): SheetItem[] {
  const catalogue = catalogueOf(profile);
  const held = character.equipment.flatMap((entry) =>
    catalogue.filter(({ id }) => id === entry.itemId).map((item) => ({ entry, item })),
  );
  const names = disambiguate(
    held.map(({ item }) => item),
    profile.itemCategories,
  );
  const wearable = new Set<Item['id']>([
    ...profile.armors.map(({ id }) => id),
    ...profile.weapons.map(({ id }) => id),
  ]);
  return held.map(({ entry, item }) => ({
    itemId: entry.itemId,
    name: names.get(item.id) as string,
    quantity: entry.quantity,
    equipped: entry.equipped,
    wearable: wearable.has(entry.itemId),
    openable: (item.contents ?? []).length > 0,
  }));
}

function progressOf({ blocked, xpRequired }: LevelUpOptions, xp: number): SheetProgress {
  if (blocked === null) return { kind: 'ready' };
  return blocked === 'max-level'
    ? { kind: 'max-level' }
    : { kind: 'needs-experience', missing: (xpRequired as number) - xp };
}

/**
 * Everything the sheet shows, worked out from the character by the rules of its profile. A
 * character the profile cannot work out is refused with a `CharacterRulesError`. At a `table`, its homebrew items
 * count as its game master decided.
 */
export function buildSheet(
  character: Character,
  profile: RuleProfile,
  mechanics: MechanicsRegistry = standardMechanics,
  table: HomebrewTable | null = null,
): SheetModel {
  const policies = mechanics.forProfile(profile);
  const played = table ? characterAtTable(character, table, policies.homebrew, profile) : character;
  const stats = deriveStats(played, profile, mechanics);
  const facts = policies.sheet.facts(played, profile, stats);
  const { abilities } = profile;
  const nextLevelXp = profile.xpByLevel.at(stats.totalLevel);
  const options = levelUpOptions(character, profile, mechanics);
  return {
    name: character.name,
    identity: identityOf(
      {
        classes: character.classes,
        speciesId: character.speciesId,
        backgroundId: character.backgroundId,
        gender: character.grammaticalGender,
      },
      profile,
    ),
    experience: { current: character.xp, next: nextLevelXp === undefined ? null : nextLevelXp },
    progress: progressOf(options, character.xp),
    blocks: policies.sheet.blocks(stats),
    abilities: stats.abilities.map(({ id, score, modifier }) => ({
      id,
      name: nameOf(abilities, id),
      abbreviation: abilityAbbreviation(abilities, id),
      score,
      modifier: formatSigned(modifier),
    })),
    savingThrows: stats.savingThrows.map(({ abilityId, proficient, bonus }) => ({
      id: abilityId,
      name: nameOf(abilities, abilityId),
      bonus: formatSigned(bonus),
      proficient,
    })),
    skills: stats.skills.map(({ skillId, abilityId, proficiency, bonus }) => ({
      id: skillId,
      name: nameOf(profile.skills, skillId),
      ability: abilityAbbreviation(abilities, abilityId),
      bonus: formatSigned(bonus),
      proficiency,
    })),
    combat: {
      maxHitPoints: stats.maxHitPoints,
      armorClass: stats.armorClass.value,
      armorSource: ARMOR_SOURCES[stats.armorClass.source],
      initiative: formatSigned(stats.initiative),
      speed: formatMetres(stats.speed),
      hitDice: facts.hitDice.map(({ level, die }) => `${level}d${die}`).join(' + '),
      proficiencyBonus: formatSigned(stats.proficiencyBonus),
      passivePerception: stats.passivePerception,
      armorWarning: stats.armorTrained ? null : UNTRAINED_ARMOR,
      stealthWarning: facts.stealthDisadvantage ? STEALTH_DISADVANTAGE : null,
    },
    features: featureGroups(facts.featureGroups, character.grammaticalGender),
    proficiencies: proficiencyRows(facts.training, profile),
    equipment: equipmentOf(character, profile),
    homebrew: homebrewCards(character, profile, (item) =>
      table === null
        ? 'counts'
        : homebrewStanding(item, stats.totalLevel, table, policies.homebrew, profile),
    ),
    coins: [...profile.currencies]
      .sort((a, b) => b.valueInBase - a.valueInBase)
      .map(({ id, name, abbreviation }) => ({
        currencyId: id,
        name,
        abbreviation,
        amount: Object.hasOwn(character.coins, id) ? (character.coins[id] as number) : 0,
      })),
    spellcasting: spellcastingOf(facts.spellSources, stats, profile, character.grammaticalGender),
    personality: PERSONALITY_FIELDS.map(({ field, label, hint }) => ({
      field,
      label,
      hint,
      text: character.personality === null ? '' : character.personality[field],
    })),
    notes: character.notes,
  };
}
