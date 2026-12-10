import type {
  Background,
  CharacterClass,
  Feat,
  FeatCategory,
  Money,
  Species,
} from '../../domain/rules/RuleProfile';
import type {
  EquipmentBook,
  Lookups,
  MagicItemBook,
  MonsterBook,
  RuleBook,
  SpellBook,
} from './CompendiumRepository';
import { pathFor } from './categories';
import type { Facet, Searchable } from './criteria';
import {
  FEAT_CATEGORY_NAMES,
  formatChallengeRating,
  formatMetres,
  formatMoney,
  joinNames,
  nameOf,
  primaryAbilitiesText,
  spellSubtitle,
} from './format';
import { compareNames } from './normalize';
import { sectionPath } from './rules';

export interface ListEntry extends Searchable {
  readonly summary: string;
  readonly path: string;
}

export interface Listing<E extends ListEntry> {
  readonly entries: readonly E[];
  readonly facets: readonly Facet<E>[];
}

function sorted<E extends ListEntry>(entries: E[]): E[] {
  return entries.sort(compareNames);
}

function byLabel(options: { value: string; label: string }[]): { value: string; label: string }[] {
  return options.sort((a, b) => a.label.localeCompare(b.label, 'es'));
}

function dotted(parts: readonly (string | null)[]): string {
  return parts.filter((part) => part !== null).join(' · ');
}

export interface SpellEntry extends ListEntry {
  readonly level: number;
  readonly school: string;
  readonly classes: readonly string[];
  readonly concentration: boolean;
  readonly ritual: boolean;
}

const SPELL_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function spellListing(book: SpellBook): Listing<SpellEntry> {
  const entries = book.spells.map<SpellEntry>((spell) => ({
    id: spell.id,
    name: spell.name,
    path: pathFor('spells', spell.id),
    level: spell.level,
    school: spell.school,
    classes: spell.classes,
    concentration: spell.concentration,
    ritual: spell.ritual,
    summary: dotted([
      spellSubtitle(spell, nameOf(book.schools, spell.school)),
      joinNames(book.classes, spell.classes),
    ]),
  }));
  return {
    entries: sorted(entries),
    facets: [
      {
        key: 'nivel',
        label: 'Nivel',
        options: SPELL_LEVELS.map((level) => ({
          value: String(level),
          label: level === 0 ? 'Trucos' : `Nivel ${level}`,
        })),
        matches: (entry, value) => entry.level === Number(value),
      },
      {
        key: 'escuela',
        label: 'Escuela',
        options: byLabel(book.schools.map((school) => ({ value: school.id, label: school.name }))),
        matches: (entry, value) => entry.school === value,
      },
      {
        key: 'clase',
        label: 'Clase',
        options: byLabel(book.classes.map((c) => ({ value: c.id, label: c.name }))),
        matches: (entry, value) => entry.classes.includes(value),
      },
      {
        key: 'concentracion',
        label: 'Concentración',
        options: [],
        matches: (entry) => entry.concentration,
      },
      { key: 'ritual', label: 'Ritual', options: [], matches: (entry) => entry.ritual },
    ],
  };
}

export interface MonsterEntry extends ListEntry {
  readonly rating: number;
  readonly type: string;
  readonly sizes: readonly string[];
}

const CHALLENGE_RATINGS = [
  0, 0.125, 0.25, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
  22, 23, 24, 25, 26, 27, 28, 29, 30,
] as const;

const ratingOptions = CHALLENGE_RATINGS.map((rating) => ({
  value: String(rating),
  label: formatChallengeRating(rating),
}));

export function monsterListing(book: MonsterBook): Listing<MonsterEntry> {
  const entries = book.entries.map<MonsterEntry>((monster) => ({
    id: monster.id,
    name: monster.name,
    path: pathFor('monsters', monster.id),
    rating: monster.challengeRating,
    type: monster.type,
    sizes: monster.sizes,
    summary: dotted([
      `VD ${formatChallengeRating(monster.challengeRating)}`,
      `${nameOf(book.types, monster.type)} ${joinNames(book.sizes, monster.sizes, ' o ')}`,
    ]),
  }));
  return {
    entries: sorted(entries),
    facets: [
      {
        key: 'vdmin',
        label: 'VD desde',
        options: ratingOptions,
        matches: (entry, value) => entry.rating >= Number(value),
      },
      {
        key: 'vdmax',
        label: 'VD hasta',
        options: ratingOptions,
        matches: (entry, value) => entry.rating <= Number(value),
      },
      {
        key: 'tipo',
        label: 'Tipo',
        options: byLabel(book.types.map((type) => ({ value: type.id, label: type.name }))),
        matches: (entry, value) => entry.type === value,
      },
      {
        key: 'tamano',
        label: 'Tamaño',
        options: book.sizes.map((size) => ({ value: size.id, label: size.name })),
        matches: (entry, value) => entry.sizes.includes(value),
      },
    ],
  };
}

export interface MagicItemEntry extends ListEntry {
  readonly category: string;
  readonly rarities: readonly string[];
  readonly attunement: boolean;
}

export function magicItemListing(book: MagicItemBook): Listing<MagicItemEntry> {
  const entries = book.items.map<MagicItemEntry>((item) => ({
    id: item.id,
    name: item.name,
    path: pathFor('magic-items', item.id),
    category: item.category,
    rarities: [item.rarity, ...item.variants.map((variant) => variant.rarity)],
    attunement: item.attunement !== null,
    summary: dotted([
      nameOf(book.categories, item.category),
      nameOf(book.rarities, item.rarity),
      item.attunement === null ? null : 'Requiere sintonización',
    ]),
  }));
  return {
    entries: sorted(entries),
    facets: [
      {
        key: 'rareza',
        label: 'Rareza',
        options: book.rarities.map((rarity) => ({ value: rarity.id, label: rarity.name })),
        matches: (entry, value) => entry.rarities.includes(value),
      },
      {
        key: 'categoria',
        label: 'Categoría',
        options: byLabel(book.categories.map((c) => ({ value: c.id, label: c.name }))),
        matches: (entry, value) => entry.category === value,
      },
      {
        key: 'sintonizacion',
        label: 'Sintonización',
        options: [
          { value: 'si', label: 'La requieren' },
          { value: 'no', label: 'No la requieren' },
        ],
        matches: (entry, value) => entry.attunement === (value === 'si'),
      },
    ],
  };
}

export type EquipmentKind = 'weapon' | 'armor' | 'gear' | 'poison';

export interface EquipmentEntry extends ListEntry {
  readonly kind: EquipmentKind;
  readonly categories: readonly string[];
}

const POISONS_CATEGORY = 'poisons';

export function equipmentListing(book: EquipmentBook): Listing<EquipmentEntry> {
  const price = (cost: Money | null): string | null =>
    cost === null ? null : formatMoney(cost, book.currencies);
  const weapons = book.weapons.map<EquipmentEntry>((weapon) => ({
    id: weapon.id,
    name: weapon.name,
    kind: 'weapon',
    categories: weapon.categories,
    path: pathFor('equipment', weapon.id),
    summary: dotted([
      weapon.category === 'martial' ? 'Arma marcial' : 'Arma sencilla',
      `${weapon.damage} ${nameOf(book.damageTypes, weapon.damageType).toLowerCase()}`,
      price(weapon.cost),
    ]),
  }));
  const armors = book.armors.map<EquipmentEntry>((armor) => ({
    id: armor.id,
    name: armor.name,
    kind: 'armor',
    categories: armor.categories,
    path: pathFor('equipment', armor.id),
    summary: dotted([
      armor.category === 'shield' ? 'Escudo' : 'Armadura',
      `CA ${armor.baseAc}`,
      price(armor.cost),
    ]),
  }));
  const gear = book.items.map<EquipmentEntry>((item) => ({
    id: item.id,
    name: item.name,
    kind: 'gear',
    categories: item.categories,
    path: pathFor('equipment', item.id),
    summary: dotted([joinNames(book.categories, item.categories.slice(0, 1)), price(item.cost)]),
  }));
  const poisons = book.poisons.map<EquipmentEntry>((poison) => ({
    id: poison.id,
    name: poison.name,
    kind: 'poison',
    categories: [POISONS_CATEGORY],
    path: pathFor('equipment', poison.id),
    summary: dotted([
      `Veneno (${nameOf(book.poisonTypes, poison.type).toLowerCase()})`,
      price(poison.cost),
    ]),
  }));
  return {
    entries: sorted([...weapons, ...armors, ...gear, ...poisons]),
    facets: [
      {
        key: 'categoria',
        label: 'Categoría',
        options: byLabel([
          ...book.categories.map((c) => ({ value: c.id, label: c.name })),
          { value: POISONS_CATEGORY, label: 'Venenos' },
        ]),
        matches: (entry, value) => entry.categories.includes(value),
      },
    ],
  };
}

export interface FeatEntry extends ListEntry {
  readonly category: FeatCategory;
}

const FEAT_CATEGORIES = Object.keys(FEAT_CATEGORY_NAMES) as FeatCategory[];

export function featListing(feats: readonly Feat[]): Listing<FeatEntry> {
  const entries = feats.map<FeatEntry>((feat) => ({
    id: feat.id,
    name: feat.name,
    path: pathFor('feats', feat.id),
    category: feat.category,
    summary: FEAT_CATEGORY_NAMES[feat.category],
  }));
  return {
    entries: sorted(entries),
    facets: [
      {
        key: 'categoria',
        label: 'Categoría',
        options: FEAT_CATEGORIES.map((value) => ({ value, label: FEAT_CATEGORY_NAMES[value] })),
        matches: (entry, value) => entry.category === value,
      },
    ],
  };
}

export function classListing(
  classes: readonly CharacterClass[],
  lookups: Pick<Lookups, 'abilities'>,
): Listing<ListEntry> {
  const entries = classes.map<ListEntry>((characterClass) => ({
    id: characterClass.id,
    name: characterClass.name.masculine,
    path: pathFor('classes', characterClass.id),
    summary: dotted([
      `Dado de golpe d${characterClass.hitDie}`,
      primaryAbilitiesText(characterClass, lookups.abilities),
    ]),
  }));
  return { entries: sorted(entries), facets: [] };
}

export function speciesListing(
  species: readonly Species[],
  lookups: Pick<Lookups, 'creatureSizes'>,
): Listing<ListEntry> {
  const entries = species.map<ListEntry>((one) => ({
    id: one.id,
    name: one.name,
    path: pathFor('species', one.id),
    summary: dotted([
      joinNames(lookups.creatureSizes, one.sizes, ' o '),
      `Velocidad ${formatMetres(one.speed)}`,
    ]),
  }));
  return { entries: sorted(entries), facets: [] };
}

export function backgroundListing(
  backgrounds: readonly Background[],
  lookups: Pick<Lookups, 'skills'>,
): Listing<ListEntry> {
  const entries = backgrounds.map<ListEntry>((background) => ({
    id: background.id,
    name: background.name,
    path: pathFor('backgrounds', background.id),
    summary: joinNames(lookups.skills, background.skillProficiencies),
  }));
  return { entries: sorted(entries), facets: [] };
}

export interface RuleListEntry extends ListEntry {
  readonly kind: 'entry' | 'section';
  readonly tag: string | null;
}

export function ruleListing(book: RuleBook): Listing<RuleListEntry> {
  const glossary = book.entries.map<RuleListEntry>((entry) => ({
    id: entry.id,
    name: entry.name,
    kind: 'entry',
    tag: entry.tag,
    path: pathFor('rules', entry.id),
    summary: entry.tag === null ? 'Glosario' : nameOf(book.entries, entry.tag),
  }));
  const sections = book.sections.map<RuleListEntry>((section) => ({
    id: section.id,
    name: section.name,
    kind: 'section',
    tag: null,
    path: sectionPath(section.id),
    summary: section.parentId === null ? 'Capítulo' : nameOf(book.sections, section.parentId),
  }));
  const tags = [
    ...new Set(book.entries.flatMap((entry) => (entry.tag === null ? [] : [entry.tag]))),
  ];
  return {
    entries: sorted([...glossary, ...sections]),
    facets: [
      {
        key: 'tipo',
        label: 'Tipo',
        options: [
          { value: 'glosario', label: 'Glosario' },
          { value: 'capitulos', label: 'Capítulos' },
        ],
        matches: (entry, value) => entry.kind === (value === 'glosario' ? 'entry' : 'section'),
      },
      {
        key: 'familia',
        label: 'Familia',
        options: byLabel(tags.map((tag) => ({ value: tag, label: nameOf(book.entries, tag) }))),
        matches: (entry, value) => entry.tag === value,
      },
    ],
  };
}
