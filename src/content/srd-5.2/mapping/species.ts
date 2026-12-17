import type {
  FeatCategory,
  LineageOption,
  Size,
  Species,
  SpeciesChoice,
} from '../../../domain/rules/RuleProfile.ts';
import { feetToMeters } from '../../../domain/shared/units.ts';
import type { ClassFixes } from './fixes.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawRef, RawSpecies, RawTrait } from './raw.ts';

/** The trait of each species that opens its lineage, ancestry or legacy choice. */
const LINEAGE_TRAITS: Readonly<Record<string, string>> = {
  dragonborn: 'draconic-ancestry',
  elf: 'elven-lineage',
  gnome: 'gnomish-lineage',
  goliath: 'giant-ancestry',
  tiefling: 'fiendish-legacy',
};

/**
 * The 5e-bits data splits these two traits per dragon type; the Spanish SRD
 * has one of each, so they are added here, right after the trait they follow.
 */
const EXTRA_TRAITS: Readonly<Record<string, { after: string; ids: readonly string[] }>> = {
  dragonborn: {
    after: 'draconic-ancestry',
    ids: ['draconic-breath-weapon', 'draconic-damage-resistance'],
  },
};

/** Traits that grant a feat of a category to pick. */
const FEAT_CHOICE_TRAITS: Readonly<Record<string, FeatCategory>> = { versatile: 'origin' };

const SIZES: readonly Size[] = ['small', 'medium'];

function toSize(value: string): Size {
  const size = SIZES.find((candidate) => candidate === value.toLowerCase());
  if (size === undefined) {
    throw new Error(`Unsupported species size "${value}"`);
  }
  return size;
}

function mapSizes(species: RawSpecies): Size[] {
  const options = species.size_options?.from.options.map((option) => option.size);
  return (options ?? [species.size ?? '']).map(toSize);
}

function traitIds(species: RawSpecies): string[] {
  const ids = species.traits.map((trait) => trait.index);
  const extra = EXTRA_TRAITS[species.index];
  if (extra === undefined) {
    return ids;
  }
  const position = ids.indexOf(extra.after) + 1;
  return [...ids.slice(0, position), ...extra.ids, ...ids.slice(position)];
}

type SpeciesFixes = Pick<ClassFixes, 'lineageSpells' | 'speciesSpells'>;

function mapChoice(
  speciesId: string,
  subspecies: readonly RawRef[],
  id: string,
  rawTrait: RawTrait | undefined,
  glossary: Glossary,
  lineageSpells: SpeciesFixes['lineageSpells'],
): SpeciesChoice | null {
  const name = translate(glossary, 'traits', id).name;
  if (LINEAGE_TRAITS[speciesId] === id) {
    const options: LineageOption[] = subspecies.map(({ index }) => ({
      id: index,
      ...translate(glossary, 'lineages', index),
      spells: lineageSpells[index] ?? [],
    }));
    return { kind: 'lineage', id, name, options };
  }
  const skillOptions = rawTrait?.proficiency_choices?.from.options;
  if (skillOptions !== undefined) {
    return { kind: 'skill', id, name, skillIds: skillOptions.map((option) => option.item.index) };
  }
  const category = FEAT_CHOICE_TRAITS[id];
  return category === undefined ? null : { kind: 'feat', id, name, category };
}

export function mapSpecies(
  rawSpecies: readonly RawSpecies[],
  rawTraits: readonly RawTrait[],
  glossary: Glossary,
  fixes: SpeciesFixes,
): Species[] {
  const traitsById = new Map(rawTraits.map((trait) => [trait.index, trait]));
  return rawSpecies.map((species) => {
    const ids = traitIds(species);
    const subspecies = species.subspecies ?? [];
    const choices = ids.flatMap((id) => {
      const choice = mapChoice(
        species.index,
        subspecies,
        id,
        traitsById.get(id),
        glossary,
        fixes.lineageSpells,
      );
      return choice === null ? [] : [choice];
    });
    if (subspecies.length > 0 && !choices.some((choice) => choice.kind === 'lineage')) {
      throw new Error(`Species "${species.index}" has subspecies but no lineage trait`);
    }
    return {
      id: species.index,
      name: translate(glossary, 'species', species.index).name,
      forms: translate(glossary, 'species', species.index).forms,
      sizes: mapSizes(species),
      speed: feetToMeters(species.speed),
      traits: ids.map((id) => ({ id, ...translate(glossary, 'traits', id) })),
      spells: fixes.speciesSpells[species.index] ?? [],
      choices,
    };
  });
}

/** Spells given to a species or lineage the data no longer has: the data changed. */
export function assertSpeciesSpellsUsed(
  rawSpecies: readonly RawSpecies[],
  { lineageSpells, speciesSpells }: SpeciesFixes,
): void {
  const speciesIds = new Set(rawSpecies.map(({ index }) => index));
  for (const id of Object.keys(speciesSpells)) {
    if (!speciesIds.has(id)) {
      throw new Error(`The spells of species "${id}" match no species`);
    }
  }
  for (const id of Object.keys(lineageSpells)) {
    if (!rawSpecies.some(({ subspecies }) => subspecies?.some(({ index }) => index === id))) {
      throw new Error(`The spells of lineage "${id}" match no lineage`);
    }
  }
}
