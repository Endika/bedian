import type {
  AbilityId,
  ArmorCategory,
  ItemReference,
  SkillChoices,
  ToolChoice,
  ToolProficiencies,
  WeaponCategory,
  WeaponProficiencies,
} from '../../../domain/rules/RuleProfile.ts';
import { SKILL_PREFIX } from './core.ts';
import type { RawClass } from './raw.ts';

const SAVING_THROW_PREFIX = 'saving-throw-';

const ARMOR: Readonly<Record<string, readonly ArmorCategory[]>> = {
  'light-armor': ['light'],
  'medium-armor': ['medium'],
  'heavy-armor': ['heavy'],
  'all-armor': ['light', 'medium', 'heavy'],
  shields: ['shield'],
};

const WEAPON_CATEGORIES: Readonly<Record<string, WeaponCategory>> = {
  'simple-weapons': 'simple',
  'martial-weapons': 'martial',
};

/** The tools a class is proficient with, by the id the source gives them. */
const TOOL_ITEMS: Readonly<Record<string, string>> = {
  'herbalism-kit': 'herbalism-kit',
  'tool-thieves-tools': 'thieves-tools',
};

/**
 * What the tool choices of a class pick from. The source nests them in a way that
 * does not map to a category; these follow the Spanish SRD: three instruments for the
 * bard, one type of artisan's tools or one instrument for the monk.
 */
const TOOL_CHOICE_CATEGORIES: Readonly<Record<string, readonly string[]>> = {
  bard: ['musical-instruments'],
  monk: ['artisans-tools', 'musical-instruments'],
};

export interface MappedProficiencies {
  readonly armor: ArmorCategory[];
  readonly weapons: WeaponProficiencies;
  readonly tools: ItemReference[];
}

export function mapSavingThrows(raw: RawClass): [AbilityId, AbilityId] {
  if (raw.saving_throws.length !== 2) {
    throw new Error(`Class "${raw.index}" must have exactly two saving throws`);
  }
  return raw.saving_throws.map(({ index }) => index as AbilityId) as [AbilityId, AbilityId];
}

export function mapPrimaryAbilities(raw: RawClass): AbilityId[] {
  const { ability_scores, ability_score_options } = raw.primary_ability;
  const refs = ability_scores ?? ability_score_options?.from.options.map(({ item }) => item) ?? [];
  if (refs.length === 0) {
    throw new Error(`Class "${raw.index}" has no primary ability`);
  }
  return refs.map(({ index }) => index as AbilityId);
}

/** The weapon ids by the plural the source uses to list them as proficiencies. */
export function indexWeaponsByPlural(
  weapons: readonly { readonly id: string }[],
): Map<string, string> {
  return new Map(weapons.map(({ id }) => [`${id}s`, id]));
}

/**
 * Sorts what the source lists as proficiencies and refuses what it cannot place. The weapons
 * the source lists one by one (rogue and monk) are the SRD's martial Finesse or Light weapons,
 * and stay fixed ids in the profile.
 */
export function mapProficiencies(
  raw: RawClass,
  weaponsByPlural: ReadonlyMap<string, string>,
): MappedProficiencies {
  const savingThrows = mapSavingThrows(raw);
  const armor = new Set<ArmorCategory>();
  const categories = new Set<WeaponCategory>();
  const weapons: string[] = [];
  const tools: ItemReference[] = [];
  for (const { index } of raw.proficiencies) {
    const toolItem = TOOL_ITEMS[index];
    const weapon = weaponsByPlural.get(index);
    if (index.startsWith(SAVING_THROW_PREFIX)) {
      if (!savingThrows.includes(index.slice(SAVING_THROW_PREFIX.length) as AbilityId)) {
        throw new Error(
          `Class "${raw.index}" is proficient in "${index}" but does not save with it`,
        );
      }
    } else if (ARMOR[index] !== undefined) {
      for (const category of ARMOR[index]) {
        armor.add(category);
      }
    } else if (WEAPON_CATEGORIES[index] !== undefined) {
      categories.add(WEAPON_CATEGORIES[index]);
    } else if (weapon !== undefined) {
      weapons.push(weapon);
    } else if (toolItem !== undefined) {
      tools.push({ itemId: toolItem });
    } else {
      throw new Error(`Class "${raw.index}" has an unmapped proficiency "${index}"`);
    }
  }
  return {
    armor: [...armor],
    weapons: { categories: [...categories], weaponIds: weapons },
    tools,
  };
}

const isSkillChoice = (choice: RawClass['proficiency_choices'][number]): boolean =>
  choice.from.options[0]?.item?.index.startsWith(SKILL_PREFIX) === true;

export function mapSkillChoices(raw: RawClass): SkillChoices {
  const [choice, ...others] = raw.proficiency_choices.filter(isSkillChoice);
  if (choice === undefined || others.length > 0) {
    throw new Error(`Class "${raw.index}" must have exactly one skill choice`);
  }
  return {
    count: choice.choose,
    options: choice.from.options.map(({ item }) => {
      if (item === undefined || !item.index.startsWith(SKILL_PREFIX)) {
        throw new Error(`Class "${raw.index}" mixes skills and other options in a skill choice`);
      }
      return item.index.slice(SKILL_PREFIX.length);
    }),
  };
}

export function mapToolProficiencies(
  raw: RawClass,
  granted: readonly ItemReference[],
): ToolProficiencies {
  const choices = raw.proficiency_choices
    .filter((choice) => !isSkillChoice(choice))
    .map((choice): ToolChoice => {
      const categories = TOOL_CHOICE_CATEGORIES[raw.index];
      if (categories === undefined) {
        throw new Error(`Class "${raw.index}" has an unmapped tool choice`);
      }
      return { count: choice.choose, from: categories.map((categoryId) => ({ categoryId })) };
    });
  return { granted: [...granted], choices };
}

/** The tool choice categories of a class the data has no tool choice for: the data changed. */
export function assertToolCategoriesUsed(classes: readonly RawClass[]): void {
  for (const classId of Object.keys(TOOL_CHOICE_CATEGORIES)) {
    const raw = classes.find(({ index }) => index === classId);
    if (raw === undefined || !raw.proficiency_choices.some((choice) => !isSkillChoice(choice))) {
      throw new Error(`The tool choice of class "${classId}" matches nothing in the data`);
    }
  }
}
