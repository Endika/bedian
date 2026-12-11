import { describe, expect, it } from 'vitest';
import { MissingTranslationError } from '../../../../src/content/srd-5.2/mapping/glossary';
import type { RawSpecies, RawTrait } from '../../../../src/content/srd-5.2/mapping/raw';
import {
  assertSpeciesSpellsUsed,
  mapSpecies,
} from '../../../../src/content/srd-5.2/mapping/species';
import { makeGlossary, without } from './glossaryFixture';
import { realFixes } from './realFixes';
import { realGlossary } from './realGlossary';

const glossary = makeGlossary();

const ref = (index: string) => ({ index });

const dwarf: RawSpecies = {
  index: 'dwarf',
  size: 'Medium',
  speed: 30,
  traits: [ref('darkvision-120')],
};

const noTraits: RawTrait[] = [];

const fixes = {
  lineageSpells: {
    'elven-lineage-drow': [
      { level: 1, spellId: 'dancing-lights' },
      { level: 3, spellId: 'faerie-fire' },
      { level: 5, spellId: 'darkness' },
    ],
    'gnomish-lineage-rock-gnome': [
      { level: 1, spellId: 'mending' },
      { level: 1, spellId: 'prestidigitation' },
    ],
    'fiendish-legacy-abyssal': [
      { level: 1, spellId: 'poison-spray' },
      { level: 3, spellId: 'ray-of-sickness' },
      { level: 5, spellId: 'hold-person' },
    ],
  },
  speciesSpells: { tiefling: [{ level: 1, spellId: 'thaumaturgy' }] },
};

describe('mapSpecies', () => {
  it('maps a plain species with the speed in metres', () => {
    expect(mapSpecies([dwarf], noTraits, glossary, fixes)).toEqual([
      {
        id: 'dwarf',
        name: 'Enano',
        forms: { masculine: 'Enano', feminine: 'Enano', neutral: 'Enano' },
        sizes: ['medium'],
        speed: 9,
        traits: [
          { id: 'darkvision-120', name: 'Visión en la oscuridad', description: 'Hasta 36 m.' },
        ],
        spells: [],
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
    expect(mapSpecies([human], noTraits, glossary, fixes)[0]?.sizes).toEqual(['small', 'medium']);
  });

  it('maps small species', () => {
    expect(mapSpecies([{ ...dwarf, size: 'Small' }], noTraits, glossary, fixes)[0]?.sizes).toEqual([
      'small',
    ]);
  });

  it('rejects sizes it cannot represent', () => {
    expect(() => mapSpecies([{ ...dwarf, size: 'Huge' }], noTraits, glossary, fixes)).toThrow(
      'Unsupported species size "Huge"',
    );
    const sizeless: RawSpecies = { index: 'dwarf', speed: 30, traits: [] };
    expect(() => mapSpecies([sizeless], noTraits, glossary, fixes)).toThrow(
      'Unsupported species size ""',
    );
  });

  it('turns a trait with a skill list into a skill choice', () => {
    const elf: RawSpecies = { ...dwarf, index: 'elf', traits: [ref('keen-senses')] };
    const keenSenses: RawTrait = {
      index: 'keen-senses',
      proficiency_choices: {
        from: { options: [{ item: ref('insight') }, { item: ref('survival') }] },
      },
    };
    expect(mapSpecies([elf], [keenSenses], glossary, fixes)[0]?.choices).toEqual([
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
    expect(mapSpecies([human], [{ index: 'versatile' }], glossary, fixes)[0]?.choices).toEqual([
      { kind: 'feat', id: 'versatile', name: 'Versátil', category: 'origin' },
    ]);
  });

  it('makes no choice out of the other traits', () => {
    const human: RawSpecies = { ...dwarf, index: 'human', traits: [ref('luck'), ref('skillful')] };
    expect(
      mapSpecies([human], [{ index: 'luck' }, { index: 'skillful' }], glossary, fixes)[0]?.choices,
    ).toEqual([]);
  });

  it.each([
    ['dragonborn', 'draconic-ancestry', 'draconic-ancestor-black', 'Linaje dracónico', 'Negro', []],
    [
      'elf',
      'elven-lineage',
      'elven-lineage-drow',
      'Linaje élfico',
      'Drow',
      [
        { level: 1, spellId: 'dancing-lights' },
        { level: 3, spellId: 'faerie-fire' },
        { level: 5, spellId: 'darkness' },
      ],
    ],
    [
      'gnome',
      'gnomish-lineage',
      'gnomish-lineage-rock-gnome',
      'Linaje gnomo',
      'Gnomo de las rocas',
      [
        { level: 1, spellId: 'mending' },
        { level: 1, spellId: 'prestidigitation' },
      ],
    ],
    [
      'goliath',
      'giant-ancestry',
      'giant-ancestry-fires-burn',
      'Linaje gigante',
      'Abrasión del fuego',
      [],
    ],
    [
      'tiefling',
      'fiendish-legacy',
      'fiendish-legacy-abyssal',
      'Legado infernal',
      'Abisal',
      [
        { level: 1, spellId: 'poison-spray' },
        { level: 3, spellId: 'ray-of-sickness' },
        { level: 5, spellId: 'hold-person' },
      ],
    ],
  ])(
    'turns the %s lineage trait into a lineage choice',
    (speciesId, traitId, optionId, name, option, spells) => {
      const species: RawSpecies = {
        ...dwarf,
        index: speciesId,
        traits: [ref(traitId)],
        subspecies: [ref(optionId)],
      };
      const [mapped] = mapSpecies([species], [{ index: traitId }], glossary, fixes);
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
              spells,
            },
          ],
        },
      ]);
    },
  );

  it('gives the tiefling its cantrip whatever the legacy', () => {
    const tiefling: RawSpecies = { ...dwarf, index: 'tiefling' };
    expect(mapSpecies([tiefling], noTraits, glossary, fixes)[0]?.spells).toEqual([
      { level: 1, spellId: 'thaumaturgy' },
    ]);
    expect(mapSpecies([dwarf], noTraits, glossary, fixes)[0]?.spells).toEqual([]);
  });

  it('gives the gnome lineages their cantrips and the forest gnome its prepared spell', () => {
    const gnome = (optionId: string): RawSpecies => ({
      ...dwarf,
      index: 'gnome',
      traits: [ref('gnomish-lineage')],
      subspecies: [ref(optionId)],
    });
    const [forest] = mapSpecies(
      [gnome('gnomish-lineage-forest-gnome')],
      [],
      {
        ...glossary,
        lineages: {
          'gnomish-lineage-forest-gnome': { name: 'Gnomo de los bosques', description: 'Magia.' },
        },
      },
      realFixes,
    );
    expect(forest?.choices[0]).toMatchObject({
      options: [
        {
          spells: [
            { level: 1, spellId: 'minor-illusion' },
            { level: 1, spellId: 'speak-with-animals' },
          ],
        },
      ],
    });
  });

  it('copies the description of every lineage option', () => {
    const species: RawSpecies = {
      ...dwarf,
      index: 'elf',
      traits: [ref('elven-lineage')],
      subspecies: [ref('elven-lineage-drow')],
    };
    const [mapped] = mapSpecies([species], [], glossary, fixes);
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
    expect(() => mapSpecies([fae], [], glossary, fixes)).toThrow(
      'Species "fae" has subspecies but no lineage trait',
    );
    const elf: RawSpecies = {
      ...dwarf,
      index: 'elf',
      traits: [ref('luck')],
      subspecies: [ref('elven-lineage-drow')],
    };
    expect(() => mapSpecies([elf], [], glossary, fixes)).toThrow(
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
    expect(() => mapSpecies([keenElf], [keenSenses], glossary, fixes)).toThrow(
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
    const [mapped] = mapSpecies([dragonborn], [], glossary, fixes);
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
      mapSpecies([dwarf], noTraits, without(glossary, 'traits', 'darkvision-120'), fixes),
    ).toThrow(MissingTranslationError);
    expect(() =>
      mapSpecies([dwarf], noTraits, without(glossary, 'species', 'dwarf'), fixes),
    ).toThrow(MissingTranslationError);
    const species: RawSpecies = {
      ...dwarf,
      index: 'elf',
      traits: [ref('elven-lineage')],
      subspecies: [ref('elven-lineage-drow')],
    };
    expect(() =>
      mapSpecies([species], noTraits, without(glossary, 'lineages', 'elven-lineage-drow'), fixes),
    ).toThrow(MissingTranslationError);
  });
});

describe('the spells of every lineage', () => {
  const lineages = (speciesId: string, traitId: string, optionIds: readonly string[]) => {
    const species: RawSpecies = {
      ...dwarf,
      index: speciesId,
      traits: [ref(traitId)],
      subspecies: optionIds.map(ref),
    };
    const [mapped] = mapSpecies([species], [], realGlossary, realFixes);
    const choice = mapped?.choices[0];
    return choice?.kind === 'lineage'
      ? choice.options.map(({ id, spells }) => [id, spells.map((s) => `${s.level}:${s.spellId}`)])
      : [];
  };

  it('gives each elf lineage its three spells', () => {
    expect(
      lineages('elf', 'elven-lineage', [
        'elven-lineage-drow',
        'elven-lineage-high-elf',
        'elven-lineage-wood-elf',
      ]),
    ).toEqual([
      ['elven-lineage-drow', ['1:dancing-lights', '3:faerie-fire', '5:darkness']],
      ['elven-lineage-high-elf', ['1:prestidigitation', '3:detect-magic', '5:misty-step']],
      ['elven-lineage-wood-elf', ['1:druidcraft', '3:longstrider', '5:pass-without-trace']],
    ]);
  });

  it('gives each gnome lineage its spells at level 1', () => {
    expect(
      lineages('gnome', 'gnomish-lineage', [
        'gnomish-lineage-forest-gnome',
        'gnomish-lineage-rock-gnome',
      ]),
    ).toEqual([
      ['gnomish-lineage-forest-gnome', ['1:minor-illusion', '1:speak-with-animals']],
      ['gnomish-lineage-rock-gnome', ['1:mending', '1:prestidigitation']],
    ]);
  });

  it('gives each tiefling legacy its three spells', () => {
    expect(
      lineages('tiefling', 'fiendish-legacy', [
        'fiendish-legacy-abyssal',
        'fiendish-legacy-chthonic',
        'fiendish-legacy-infernal',
      ]),
    ).toEqual([
      ['fiendish-legacy-abyssal', ['1:poison-spray', '3:ray-of-sickness', '5:hold-person']],
      ['fiendish-legacy-chthonic', ['1:chill-touch', '3:false-life', '5:ray-of-enfeeblement']],
      ['fiendish-legacy-infernal', ['1:fire-bolt', '3:hellish-rebuke', '5:darkness']],
    ]);
  });
});

describe('assertSpeciesSpellsUsed', () => {
  const tiefling: RawSpecies = {
    ...dwarf,
    index: 'tiefling',
    subspecies: [ref('fiendish-legacy-abyssal')],
  };
  const tables = (
    lineageSpells: Record<string, never[]>,
    speciesSpells: Record<string, never[]>,
  ) => ({
    lineageSpells,
    speciesSpells,
  });
  const used = tables({ 'fiendish-legacy-abyssal': [] }, { tiefling: [] });

  it('accepts the species and lineages of the data', () => {
    expect(() => assertSpeciesSpellsUsed([tiefling], used)).not.toThrow();
    expect(() =>
      assertSpeciesSpellsUsed([{ index: 'tiefling', speed: 30, traits: [] }], tables({}, {})),
    ).not.toThrow();
  });

  it('refuses the spells of a species the data lacks', () => {
    expect(() =>
      assertSpeciesSpellsUsed([tiefling], tables({ 'fiendish-legacy-abyssal': [] }, { ghost: [] })),
    ).toThrow('The spells of species "ghost" match no species');
  });

  it('refuses the spells of a lineage the data lacks', () => {
    expect(() => assertSpeciesSpellsUsed([tiefling], tables({ ghost: [] }, {}))).toThrow(
      'The spells of lineage "ghost" match no lineage',
    );
  });

  it('reads the lineages of every species', () => {
    const elf: RawSpecies = { ...dwarf, index: 'elf', subspecies: [ref('elven-lineage-drow')] };
    expect(() =>
      assertSpeciesSpellsUsed([dwarf, tiefling, elf], tables({ 'elven-lineage-drow': [] }, {})),
    ).not.toThrow();
  });

  it('accepts the fix data of the repository against the SRD species', () => {
    const all: RawSpecies[] = [
      {
        ...dwarf,
        index: 'tiefling',
        subspecies: ['abyssal', 'chthonic', 'infernal'].map((n) => ref(`fiendish-legacy-${n}`)),
      },
      {
        ...dwarf,
        index: 'elf',
        subspecies: ['drow', 'high-elf', 'wood-elf'].map((n) => ref(`elven-lineage-${n}`)),
      },
      {
        ...dwarf,
        index: 'gnome',
        subspecies: ['forest-gnome', 'rock-gnome'].map((n) => ref(`gnomish-lineage-${n}`)),
      },
    ];
    expect(() => assertSpeciesSpellsUsed(all, realFixes)).not.toThrow();
    expect(() => assertSpeciesSpellsUsed(all.slice(1), realFixes)).toThrow(
      'The spells of species "tiefling" match no species',
    );
  });
});
