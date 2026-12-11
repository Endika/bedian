import { describe, expect, it } from 'vitest';
import {
  buildCoreContent,
  renderCoreFiles,
  type SrdSource,
  stringifySorted,
} from '../../../../src/content/srd-5.2/mapping/build';
import { makeGlossary } from './glossaryFixture';
import { noFixes } from './realFixes';

const source: SrdSource = {
  abilities: [{ index: 'str' }],
  skills: [{ index: 'athletics', ability_score: { index: 'str' } }],
  languages: [{ index: 'common' }],
  classes: [],
  features: [],
  levels: Array.from({ length: 20 }, (_, index) => ({
    level: index + 1,
    prof_bonus: 2,
    class: { index: 'x' },
  })),
  traits: [],
  species: [{ index: 'dwarf', size: 'Medium', speed: 30, traits: [{ index: 'darkvision-120' }] }],
  backgrounds: [],
  feats: [{ index: 'alert', type: 'origin' }],
  equipment: [
    {
      index: 'rope',
      equipment_categories: [{ index: 'adventuring-gear' }],
      cost: { quantity: 1, unit: 'gp' },
      weight: 5,
    },
  ],
  weaponProperties: [{ index: 'finesse' }],
  weaponMasteries: [{ index: 'sap' }],
  spells: [
    {
      index: 'guidance',
      level: 0,
      school: { index: 'divination' },
      classes: [{ index: 'cleric' }],
      casting_time: 'Action',
      ritual: false,
      range: 'Touch',
      components: ['V', 'S'],
      duration: 'up to 1 minute',
      concentration: true,
    },
    {
      index: 'wish',
      level: 9,
      school: { index: 'conjuration' },
      classes: [],
      casting_time: 'Action',
      ritual: false,
      range: 'Self',
      components: ['V'],
      duration: 'Instantaneous',
      concentration: false,
    },
  ],
  magicSchools: [{ index: 'divination' }],
  magicItems: [
    {
      index: 'bag-of-holding',
      variant: false,
      variants: [],
      attunement: false,
      rarity: { name: 'Uncommon' },
      desc: ['Wondrous Item', 'This bag has an interior space considerably larger.'],
    },
    {
      index: 'vorpal-sword',
      variant: false,
      variants: [],
      attunement: false,
      rarity: { name: 'Legendary' },
      desc: ['Weapon (Rope)', 'A sword.'],
    },
  ],
  poisons: [{ index: 'torpor', cost: 600, type: 'ingested' }],
  monsters: [
    {
      index: 'goblin',
      size: 'Small',
      type: 'humanoid',
      armor_class: [{ value: 15 }],
      hit_points: 10,
      hit_points_roll: '3d6',
      speed: { walk: '30 ft.' },
      strength: 8,
      dexterity: 15,
      constitution: 10,
      intelligence: 10,
      wisdom: 8,
      charisma: 8,
      proficiencies: [],
      damage_vulnerabilities: [],
      damage_resistances: [],
      damage_immunities: [],
      condition_immunities: [],
      senses: { passive_perception: 9 },
      languages: 'Common, Goblin',
      challenge_rating: 0.25,
      proficiency_bonus: 2,
      xp: 50,
    },
  ],
};
const fixes = { ...noFixes, monsterInitiatives: { goblin: [2, 12] as const } };

describe('buildCoreContent', () => {
  // Built inside each test: what runs while the file loads belongs to no test, and no mutant is held to it.
  const buildContent = () => buildCoreContent(source, makeGlossary(), fixes);

  it('builds the game tables from the fixes and the glossary', () => {
    const content = buildContent();
    expect(content['game-tables']).toStrictEqual({
      alignments: [
        { id: 'lawful-good', name: 'Legal bueno' },
        { id: 'neutral', name: 'Neutral' },
      ],
      abilityScoreGeneration: {
        standardArray: [],
        random: { rolls: 6, dice: 4, sides: 6, keepHighest: 3, description: 'Tira 4d6.' },
        pointBuy: { budget: 0, costs: [] },
        standardArrayByClass: [],
      },
      languageTables: noFixes.languageTables,
      levelAdvancement: {
        levelOneHitPoints: {},
        fixedHitPoints: {},
        spellbooks: {},
        replacements: {},
        meleeMasteryClassIds: [],
        steps: [],
      },
      startingAtHigherLevels: [],
      multiclassing: noFixes.multiclassing,
      travel: { paces: [], terrains: [] },
      encounterXpBudget: [],
      abbreviations: [
        { id: 'ac', abbreviation: 'CA', meaning: 'Clase de armadura' },
        { id: 'cha', abbreviation: 'Car', meaning: 'Carisma' },
        { id: 'xp', abbreviation: 'PX', meaning: 'Punto(s) de experiencia' },
      ],
      trinkets: [
        { id: '1', roll: 1, description: 'Una piedra.' },
        { id: '2', roll: 2, description: 'Una pluma.' },
        { id: '10', roll: 10, description: 'Un botón.' },
      ],
      traps: [],
    });
  });

  it('has one entry per generated file', () => {
    const content = buildContent();
    expect(Object.keys(content)).toEqual([
      'profile',
      'abilities',
      'skills',
      'languages',
      'currencies',
      'xp',
      'species',
      'backgrounds',
      'classes',
      'feats',
      'effects',
      'spells',
      'magic-items',
      'magic-item-tables',
      'poisons',
      'terms',
      'rules',
      'game-tables',
      'monsters-1',
      'monsters-2',
      'monsters-3',
      'monsters-4',
      'monster-index',
      'equipment',
    ]);
  });

  it('gathers the rules terms in one file', () => {
    const content = buildContent();
    expect(Object.keys(content.terms as object)).toEqual([
      'damageTypes',
      'conditions',
      'creatureTypes',
      'creatureSizes',
      'speedModes',
      'senses',
    ]);
  });

  it('gathers the rules glossary and its chapters in one file', () => {
    const content = buildContent();
    expect(Object.keys(content.rules as object)).toEqual(['ruleEntries', 'ruleSections']);
  });

  it('describes the profile', () => {
    const content = buildContent();
    expect(content.profile).toEqual({
      id: 'srd-5.2',
      name: 'D&D · SRD 5.2',
      mechanicsId: 'srd-5.2',
      baseCurrencyId: 'cp',
      maxLevel: 20,
    });
  });

  it('maps each source into its file', () => {
    const content = buildContent();
    expect(content.abilities).toEqual([{ id: 'str', name: 'Fuerza', abbreviation: 'Fue' }]);
    expect(content.skills).toEqual([{ id: 'athletics', name: 'Atletismo', ability: 'str' }]);
    expect(content.languages).toEqual([{ id: 'common', name: 'Común', rare: false }]);
    expect(content.currencies).toHaveLength(5);
    expect(content.species).toEqual([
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
    expect(content.backgrounds).toEqual([]);
    expect(content.classes).toEqual([]);
    expect(content.effects).toEqual([]);
    expect(content.feats).toEqual([
      {
        id: 'alert',
        name: 'Alerta',
        description: 'Iniciativa.',
        category: 'origin',
        prerequisite: null,
        repeatable: false,
        abilityIncrease: null,
        choices: null,
      },
    ]);
  });

  it('keeps every spell, whatever its level, with their schools in one file', () => {
    const content = buildContent();
    expect(content.spells).toEqual({
      spells: [
        {
          id: 'guidance',
          name: 'Guía',
          level: 0,
          school: 'divination',
          classes: ['cleric'],
          castingTime: 'Acción',
          range: 'Toque',
          components: { verbal: true, somatic: true, material: null },
          duration: 'Concentración, hasta 1 minuto',
          concentration: true,
          ritual: false,
          description: 'Un toque.',
          higherLevel: null,
        },
        {
          id: 'wish',
          name: 'Deseo',
          level: 9,
          school: 'conjuration',
          classes: [],
          castingTime: 'Acción',
          range: 'Lanzador',
          components: { verbal: true, somatic: false, material: null },
          duration: 'Instantáneo',
          concentration: false,
          ritual: false,
          description: 'Un deseo.',
          higherLevel: null,
        },
      ],
      spellSchools: [{ id: 'divination', name: 'Adivinación' }],
    });
  });

  it('keeps the magic items apart from their categories and rarities, which every profile needs', () => {
    const content = buildContent();
    expect(content['magic-items']).toStrictEqual({
      magicItems: [
        {
          id: 'bag-of-holding',
          name: 'Bolsa de contención',
          category: 'wondrous-item',
          rarity: 'uncommon',
          variants: [],
          attunement: null,
          base: null,
          description: 'Un espacio mayor.',
        },
        {
          id: 'vorpal-sword',
          name: 'Espada vorpal',
          category: 'weapon',
          rarity: 'legendary',
          variants: [],
          attunement: null,
          base: { itemIds: ['rope'], description: null },
          description: 'Una espada.',
        },
      ],
    });
    expect(content['magic-item-tables']).toStrictEqual({
      magicItemCategories: [
        { id: 'armor', name: 'Armadura' },
        { id: 'weapon', name: 'Arma' },
        { id: 'potion', name: 'Poción' },
        { id: 'ring', name: 'Anillo' },
        { id: 'rod', name: 'Vara' },
        { id: 'scroll', name: 'Pergamino' },
        { id: 'staff', name: 'Bastón' },
        { id: 'wand', name: 'Varita' },
        { id: 'wondrous-item', name: 'Objeto maravilloso' },
      ],
      magicItemRarities: [
        { id: 'common', name: 'Común' },
        { id: 'uncommon', name: 'Infrecuente' },
        { id: 'rare', name: 'Rara' },
        { id: 'very-rare', name: 'Muy rara' },
        { id: 'legendary', name: 'Legendaria' },
        { id: 'artifact', name: 'Artefacto' },
        { id: 'varies', name: 'Rareza variable' },
      ],
    });
  });

  it('keeps the poisons with their types in one file', () => {
    const content = buildContent();
    expect(content.poisons).toEqual({
      poisons: [
        {
          id: 'torpor',
          name: 'Letargo',
          type: 'ingested',
          cost: { currencyId: 'gp', amount: 600 },
          description: 'Otro veneno.',
        },
      ],
      poisonTypes: [
        { id: 'contact', name: 'De contacto' },
        { id: 'ingested', name: 'Ingerido' },
        { id: 'inhaled', name: 'Inhalado' },
        { id: 'injury', name: 'Por herida' },
      ],
    });
  });

  it('keeps the experience and proficiency tables in one file', () => {
    const content = buildContent();
    expect(content.xp).toEqual({
      xpByLevel: [
        0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000,
        165000, 195000, 225000, 265000, 305000, 355000,
      ],
      proficiencyBonusByLevel: Array.from({ length: 20 }, () => 2),
    });
  });

  it('keeps the equipment, its categories and weapon terms in one file', () => {
    const content = buildContent();
    expect(content.equipment).toEqual({
      items: [
        {
          id: 'rope',
          name: 'Cuerda',
          categories: ['adventuring-gear'],
          cost: { currencyId: 'gp', amount: 1 },
          weight: 2.5,
          bundleSize: 1,
        },
      ],
      itemCategories: [{ id: 'adventuring-gear', name: 'Equipo de aventureros' }],
      weapons: [],
      armors: [],
      weaponProperties: [{ id: 'finesse', name: 'Sutil', description: 'Fuerza o Destreza.' }],
      weaponMasteries: [{ id: 'sap', name: 'Debilitar', description: 'Desventaja.' }],
    });
  });
});

describe('stringifySorted', () => {
  it('sorts keys at every depth, keeps array order and ends with a newline', () => {
    const text = stringifySorted({ b: 1, a: { d: [3, { z: 1, y: 2 }], c: null } });
    expect(text).toBe(
      `${JSON.stringify({ a: { c: null, d: [3, { y: 2, z: 1 }] }, b: 1 }, null, 2)}\n`,
    );
    expect(text.indexOf('"a"')).toBeLessThan(text.indexOf('"b"'));
    expect(text.indexOf('"c"')).toBeLessThan(text.indexOf('"d"'));
    expect(text.indexOf('"y"')).toBeLessThan(text.indexOf('"z"'));
  });

  it('keeps scalars as they are', () => {
    expect(stringifySorted('a')).toBe('"a"\n');
    expect(stringifySorted(null)).toBe('null\n');
    expect(stringifySorted([2, 1])).toBe('[\n  2,\n  1\n]\n');
  });
});

describe('renderCoreFiles', () => {
  it('names each file after its entry', () => {
    const files = renderCoreFiles(source, makeGlossary(), fixes);
    expect(Object.keys(files)).toEqual([
      'profile.json',
      'abilities.json',
      'skills.json',
      'languages.json',
      'currencies.json',
      'xp.json',
      'species.json',
      'backgrounds.json',
      'classes.json',
      'feats.json',
      'effects.json',
      'spells.json',
      'magic-items.json',
      'magic-item-tables.json',
      'poisons.json',
      'terms.json',
      'rules.json',
      'game-tables.json',
      'monsters-1.json',
      'monsters-2.json',
      'monsters-3.json',
      'monsters-4.json',
      'monster-index.json',
      'equipment.json',
    ]);
    expect(files['profile.json']).toBe(
      '{\n  "baseCurrencyId": "cp",\n  "id": "srd-5.2",\n  "maxLevel": 20,\n  "mechanicsId": "srd-5.2",\n  "name": "D&D · SRD 5.2"\n}\n',
    );
    expect(files['backgrounds.json']).toBe('[]\n');
  });
});
