import type {
  AbilityId,
  Background,
  EquipmentPackage,
  ItemReference,
  ItemStack,
  Money,
} from '../../../domain/rules/RuleProfile.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawBackground, RawEquipment, RawEquipmentOption } from './raw.ts';

const CATEGORY_URL = '/equipment-categories/';
const TOOL_PREFIX = 'tool-';
const SKILL_PREFIX = 'skill-';
const GENERIC_TOOL_CATEGORY = 'tools';

type SingleOption = Exclude<RawEquipmentOption, { option_type: 'multiple' }>;

function mapStack(option: Exclude<SingleOption, { option_type: 'money' }>, glossary: Glossary) {
  if (option.option_type === 'choice') {
    return {
      categoryId: option.choice.from.equipment_category.index,
      quantity: option.choice.choose,
    };
  }
  const { of, count } = option;
  const reference: ItemReference = of.url?.includes(CATEGORY_URL)
    ? { categoryId: of.index }
    : { itemId: of.index };
  const note =
    of.note === undefined ? {} : { note: translate(glossary, 'itemNotes', of.note).name };
  return { ...reference, quantity: count, ...note };
}

function mapPackage(option: RawEquipmentOption, id: string, glossary: Glossary): EquipmentPackage {
  const parts = option.option_type === 'multiple' ? option.items : [option];
  const items: ItemStack[] = [];
  let money: Money | null = null;
  for (const part of parts) {
    if (part.option_type === 'multiple') {
      throw new Error(`Background equipment package "${id}" nests a group inside a group`);
    }
    if (part.option_type === 'money') {
      money = { currencyId: part.unit, amount: part.count };
    } else {
      items.push(mapStack(part, glossary));
    }
  }
  return { id, items, money };
}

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
  const [first, second, ...rest] = skills;
  if (first === undefined || second === undefined || rest.length > 0) {
    throw new Error(`Background "${raw.index}" must have exactly two skill proficiencies`);
  }
  return [first, second];
}

function mapAbilities(raw: RawBackground): [AbilityId, AbilityId, AbilityId] {
  const abilities = raw.ability_scores.map(({ index }) => index as AbilityId);
  const [first, second, third, ...rest] = abilities;
  if (first === undefined || second === undefined || third === undefined || rest.length > 0) {
    throw new Error(`Background "${raw.index}" must offer exactly three abilities`);
  }
  return [first, second, third];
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
    abilityOptions: mapAbilities(raw),
    originFeat: raw.feat.index,
    originFeatOption: raw.feat.note === undefined ? null : raw.feat.note.toLowerCase(),
    skillProficiencies: mapSkills(raw),
    toolProficiency: mapToolProficiency(raw, equipment),
    equipment: (raw.equipment_options[0]?.from.options ?? []).map((option, index) =>
      mapPackage(option, String.fromCharCode(97 + index), glossary),
    ),
  }));
}
