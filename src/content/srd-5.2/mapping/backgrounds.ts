import type { AbilityId, Background, ItemReference } from '../../../domain/rules/RuleProfile.ts';
import { SKILL_PREFIX } from './core.ts';
import { type Glossary, translate } from './glossary.ts';
import { mapPackages } from './packages.ts';
import type { RawBackground, RawEquipment } from './raw.ts';

const TOOL_PREFIX = 'tool-';
const GENERIC_TOOL_CATEGORY = 'tools';

function mapToolProficiency(
  raw: RawBackground,
  equipment: ReadonlyMap<string, RawEquipment>,
): ItemReference {
  const tool = raw.proficiencies.find(({ index }) => index.startsWith(TOOL_PREFIX));
  if (tool !== undefined) {
    return { itemId: tool.index.slice(TOOL_PREFIX.length) };
  }
  const candidates = (raw.proficiency_choices?.[0]?.from.options ?? []).map(({ item }) => {
    const found = equipment.get(item.index.slice(TOOL_PREFIX.length));
    return new Set(found?.equipment_categories.map(({ index }) => index));
  });
  const [first = new Set<string>(), ...rest] = candidates;
  const shared = [...first].filter(
    (category) => category !== GENERIC_TOOL_CATEGORY && rest.every((set) => set.has(category)),
  );
  const [category, ...others] = shared;
  if (category === undefined || others.length > 0) {
    throw new Error(`Background "${raw.index}" has no single tool category to choose from`);
  }
  return { categoryId: category };
}

function mapSkills(raw: RawBackground): [string, string] {
  const skills = raw.proficiencies
    .filter(({ index }) => index.startsWith(SKILL_PREFIX))
    .map(({ index }) => index.slice(SKILL_PREFIX.length));
  if (skills.length !== 2) {
    throw new Error(`Background "${raw.index}" must have exactly two skill proficiencies`);
  }
  return skills as [string, string];
}

function mapAbilities(raw: RawBackground): [AbilityId, AbilityId, AbilityId] {
  const abilities = raw.ability_scores.map(({ index }) => index as AbilityId);
  if (abilities.length !== 3) {
    throw new Error(`Background "${raw.index}" must offer exactly three abilities`);
  }
  return abilities as [AbilityId, AbilityId, AbilityId];
}

export function mapBackgrounds(
  rawBackgrounds: readonly RawBackground[],
  rawEquipment: readonly RawEquipment[],
  glossary: Glossary,
): Background[] {
  const equipment = new Map(rawEquipment.map((item) => [item.index, item]));
  return rawBackgrounds.map((raw) => ({
    id: raw.index,
    name: translate(glossary, 'backgrounds', raw.index).name,
    forms: translate(glossary, 'backgrounds', raw.index).forms,
    abilityOptions: mapAbilities(raw),
    originFeat: raw.feat.index,
    originFeatOption: raw.feat.note === undefined ? null : raw.feat.note.toLowerCase(),
    skillProficiencies: mapSkills(raw),
    toolProficiency: mapToolProficiency(raw, equipment),
    equipment: mapPackages(raw.equipment_options[0]?.from.options ?? [], 'Background', glossary),
  }));
}
