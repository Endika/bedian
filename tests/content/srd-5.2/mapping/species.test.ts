import { describe, expect, it } from 'vitest';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import type { RawSpecies, RawTrait } from '../../../../src/content/srd-5.2/mapping/raw';
import { mapSpecies } from '../../../../src/content/srd-5.2/mapping/species';
import { makeGlossary, without } from './glossaryFixture';

const glossary = makeGlossary();

const ref = (index: string) => ({ index });

const dwarf: RawSpecies = {
  index: 'dwarf',
  size: 'Medium',
  speed: 30,
  traits: [ref('darkvision-120')],
};

const noTraits: RawTrait[] = [];

describe('mapSpecies', () => {
  it('maps a plain species with the speed in metres', () => {
    expect(mapSpecies([dwarf], noTraits, glossary)).toEqual([
      {
        id: 'dwarf',
        name: 'Enano',
        sizes: ['medium'],
        speed: 9,
        traits: [
          { id: 'darkvision-120', name: 'Visión en la oscuridad', description: 'Hasta 36 m.' },
        ],
        choices: [],
      },
    ]);
  });

  it('reads both sizes of a species that lets the player choose', () => {
    const human: RawSpecies = {
      index: 'human',
      size_options: { from: { options: [{ size: 'Small' }, { size: 'Medium' }] } },
      speed: 30,
      traits: [],
    };
    expect(mapSpecies([human], noTraits, glossary)[0]?.sizes).toEqual(['small', 'medium']);
  });

  it('maps small species', () => {
    expect(mapSpecies([{ ...dwarf, size: 'Small' }], noTraits, glossary)[0]?.sizes).toEqual([
      'small',
    ]);
  });

  it('rejects sizes it cannot represent', () => {
    expect(() => mapSpecies([{ ...dwarf, size: 'Huge' }], noTraits, glossary)).toThrow(
      'Unsupported species size "Huge"',
    );
    const sizeless: RawSpecies = { index: 'dwarf', speed: 30, traits: [] };
    expect(() => mapSpecies([sizeless], noTraits, glossary)).toThrow('Unsupported species size ""');
  });

  it('turns a trait with a skill list into a skill choice', () => {
    const elf: RawSpecies = { ...dwarf, index: 'elf', traits: [ref('keen-senses')] };
    const keenSenses: RawTrait = {
      index: 'keen-senses',
      proficiency_choices: {
        from: { options: [{ item: ref('insight') }, { item: ref('survival') }] },
      },
    };
    expect(mapSpecies([elf], [keenSenses], glossary)[0]?.choices).toEqual([
      {
        kind: 'skill',
        id: 'keen-senses',
        name: 'Sentidos agudos',
        skillIds: ['insight', 'survival'],
      },
    ]);
  });

  it('turns the versatile trait into an origin feat choice', () => {
    const human: RawSpecies = { ...dwarf, index: 'human', traits: [ref('versatile')] };
    expect(mapSpecies([human], [{ index: 'versatile' }], glossary)[0]?.choices).toEqual([
      { kind: 'feat', id: 'versatile', name: 'Versátil', category: 'origin' },
    ]);
  });

  it('makes no choice out of the other traits', () => {
    const human: RawSpecies = { ...dwarf, index: 'human', traits: [ref('luck'), ref('skillful')] };
    expect(
      mapSpecies([human], [{ index: 'luck' }, { index: 'skillful' }], glossary)[0]?.choices,
    ).toEqual([]);
  });

  it.each([
    ['dragonborn', 'draconic-ancestry', 'draconic-ancestor-black', 'Linaje dracónico', 'Negro'],
    ['elf', 'elven-lineage', 'elven-lineage-drow', 'Linaje élfico', 'Drow'],
    [
      'gnome',
      'gnomish-lineage',
      'gnomish-lineage-rock-gnome',
      'Linaje gnomo',
      'Gnomo de las rocas',
    ],
    [
      'goliath',
      'giant-ancestry',
      'giant-ancestry-fires-burn',
      'Linaje gigante',
      'Abrasión del fuego',
    ],
    ['tiefling', 'fiendish-legacy', 'fiendish-legacy-abyssal', 'Legado infernal', 'Abisal'],
  ])(
    'turns the %s lineage trait into a lineage choice',
    (speciesId, traitId, optionId, name, option) => {
      const species: RawSpecies = {
        ...dwarf,
        index: speciesId,
        traits: [ref(traitId)],
        subspecies: [ref(optionId)],
      };
      const [mapped] = mapSpecies([species], [{ index: traitId }], glossary);
      expect(mapped?.choices).toEqual([
        {
          kind: 'lineage',
          id: traitId,
          name,
          options: [
            {
              id: optionId,
              name: option,
              description: expect.any(String),
            },
          ],
        },
      ]);
    },
  );

  it('copies the description of every lineage option', () => {
    const species: RawSpecies = {
      ...dwarf,
      index: 'elf',
      traits: [ref('elven-lineage')],
      subspecies: [ref('elven-lineage-drow')],
    };
    const [mapped] = mapSpecies([species], [], glossary);
    expect(mapped?.choices[0]).toMatchObject({
      options: [{ id: 'elven-lineage-drow', name: 'Drow', description: 'Oscuridad.' }],
    });
  });

  it('rejects subspecies that no lineage trait can offer', () => {
    const fae: RawSpecies = {
      ...dwarf,
      index: 'fae',
      traits: [ref('fae-lineage')],
      subspecies: [ref('fae-lineage-dusk')],
    };
    expect(() => mapSpecies([fae], [], glossary)).toThrow(
      'Species "fae" has subspecies but no lineage trait',
    );
    const elf: RawSpecies = {
      ...dwarf,
      index: 'elf',
      traits: [ref('luck')],
      subspecies: [ref('elven-lineage-drow')],
    };
    expect(() => mapSpecies([elf], [], glossary)).toThrow(
      'Species "elf" has subspecies but no lineage trait',
    );
    const keenElf: RawSpecies = {
      ...dwarf,
      index: 'elf',
      traits: [ref('keen-senses')],
      subspecies: [ref('elven-lineage-drow')],
    };
    const keenSenses: RawTrait = {
      index: 'keen-senses',
      proficiency_choices: { from: { options: [{ item: ref('insight') }] } },
    };
    expect(() => mapSpecies([keenElf], [keenSenses], glossary)).toThrow(
      'Species "elf" has subspecies but no lineage trait',
    );
  });

  it('adds the dragonborn breath weapon and resistance right after the ancestry', () => {
    const dragonborn: RawSpecies = {
      ...dwarf,
      index: 'dragonborn',
      traits: [ref('draconic-ancestry'), ref('darkvision-60'), ref('draconic-flight')],
      subspecies: [ref('draconic-ancestor-black')],
    };
    const [mapped] = mapSpecies([dragonborn], [], glossary);
    expect(mapped?.traits.map((trait) => trait.id)).toEqual([
      'draconic-ancestry',
      'draconic-breath-weapon',
      'draconic-damage-resistance',
      'darkvision-60',
      'draconic-flight',
    ]);
    expect(mapped?.traits[1]).toEqual({
      id: 'draconic-breath-weapon',
      name: 'Ataque de aliento',
      description: 'Un cono.',
    });
  });

  it('fails when a trait or the species has no translation', () => {
    expect(() =>
      mapSpecies([dwarf], noTraits, without(glossary, 'traits', 'darkvision-120')),
    ).toThrow(MissingTranslationError);
    expect(() => mapSpecies([dwarf], noTraits, without(glossary, 'species', 'dwarf'))).toThrow(
      MissingTranslationError,
    );
    const species: RawSpecies = {
      ...dwarf,
      index: 'elf',
      traits: [ref('elven-lineage')],
      subspecies: [ref('elven-lineage-drow')],
    };
    expect(() =>
      mapSpecies([species], noTraits, without(glossary, 'lineages', 'elven-lineage-drow')),
    ).toThrow(MissingTranslationError);
  });
});
