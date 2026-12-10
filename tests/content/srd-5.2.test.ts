import { beforeAll, describe, expect, it } from 'vitest';
import { loadSrdLayer } from '../../src/content/srd-5.2';
import glossary from '../../src/content/srd-5.2/glossary.es.json';
import type { CharacterClass, RuleProfile } from '../../src/domain/rules/RuleProfile';
import { type ProfileLayer, resolveProfile } from '../../src/domain/rules/resolveProfile';

const levels = Array.from({ length: 20 }, () => 0);

const stubClass = (id: string): CharacterClass => ({
  id,
  name: id,
  hitDie: 8,
  primaryAbilities: ['int'],
  savingThrows: ['int', 'wis'],
  skillChoices: { count: 2, options: ['arcana'] },
  armorProficiencies: [],
  weaponProficiencies: { categories: ['simple'], weaponIds: [] },
  startingEquipment: [],
  unarmoredDefense: [],
  spellcasting: null,
  weaponMasteryByLevel: levels,
  subclassLevel: 3,
  abilityScoreImprovementLevels: [4],
  features: [],
  subclasses: [],
});

/** Classes arrive in the next task; the origin feats of two backgrounds point at these two. */
const classStubs: ProfileLayer = { classes: [stubClass('cleric'), stubClass('wizard')] };

let layer: ProfileLayer;
let profile: RuleProfile;

beforeAll(async () => {
  layer = await loadSrdLayer();
  profile = resolveProfile([layer, classStubs]);
});

const byId = <T extends { readonly id: string }>(list: readonly T[], id: string): T => {
  const found = list.find((entry) => entry.id === id);
  if (found === undefined) {
    throw new Error(`No entry "${id}"`);
  }
  return found;
};

describe('the SRD 5.2 layer', () => {
  it('has exactly the content of this task and leaves classes and spells empty', () => {
    expect(Object.keys(layer).sort()).toEqual([
      'abilities',
      'armors',
      'backgrounds',
      'baseCurrencyId',
      'classes',
      'currencies',
      'feats',
      'id',
      'itemCategories',
      'items',
      'languages',
      'maxLevel',
      'name',
      'proficiencyBonusByLevel',
      'skills',
      'species',
      'spells',
      'weaponMasteries',
      'weaponProperties',
      'weapons',
      'xpByLevel',
    ]);
    expect(layer.classes).toEqual([]);
    expect(layer.spells).toEqual([]);
  });

  it('resolves into a profile once the classes it points at exist', () => {
    expect(profile.id).toBe('srd-5.2');
    expect(profile.name).toBe('D&D · SRD 5.2');
    expect(profile.baseCurrencyId).toBe('cp');
    expect(profile.maxLevel).toBe(20);
  });

  it('is not a profile on its own before the classes arrive', () => {
    expect(() => resolveProfile([layer])).toThrow('unknown class "cleric"');
  });
});

describe('abilities and skills', () => {
  it('has the six abilities in Spanish', () => {
    expect(profile.abilities).toEqual([
      { id: 'str', name: 'Fuerza', abbreviation: 'Fue' },
      { id: 'dex', name: 'Destreza', abbreviation: 'Des' },
      { id: 'con', name: 'Constitución', abbreviation: 'Con' },
      { id: 'int', name: 'Inteligencia', abbreviation: 'Int' },
      { id: 'wis', name: 'Sabiduría', abbreviation: 'Sab' },
      { id: 'cha', name: 'Carisma', abbreviation: 'Car' },
    ]);
  });

  it('has the eighteen skills, each with its ability', () => {
    expect(profile.skills).toHaveLength(18);
    expect(byId(profile.skills, 'perception')).toEqual({
      id: 'perception',
      name: 'Percepción',
      ability: 'wis',
    });
    expect(profile.skills.map((skill) => [skill.name, skill.ability])).toEqual([
      ['Acrobacias', 'dex'],
      ['Trato con animales', 'wis'],
      ['Conocimiento arcano', 'int'],
      ['Atletismo', 'str'],
      ['Engaño', 'cha'],
      ['Historia', 'int'],
      ['Perspicacia', 'wis'],
      ['Intimidación', 'cha'],
      ['Investigación', 'int'],
      ['Medicina', 'wis'],
      ['Naturaleza', 'int'],
      ['Percepción', 'wis'],
      ['Interpretación', 'cha'],
      ['Persuasión', 'cha'],
      ['Religión', 'int'],
      ['Juego de manos', 'dex'],
      ['Sigilo', 'dex'],
      ['Supervivencia', 'wis'],
    ]);
  });

  it('has the nineteen languages, nine of them rare', () => {
    expect(profile.languages).toHaveLength(19);
    expect(profile.languages.filter((language) => language.rare).map((l) => l.name)).toEqual([
      'Abisal',
      'Celestial',
      'Habla de las profundidades',
      'Druídico',
      'Infernal',
      'Primordial',
      'Silvano',
      'Jerga de ladrones',
      'Infracomún',
    ]);
    expect(byId(profile.languages, 'common')).toEqual({
      id: 'common',
      name: 'Común',
      rare: false,
    });
  });
});

describe('species', () => {
  it('has the nine species', () => {
    expect(profile.species.map((species) => species.name)).toEqual([
      'Dracónido',
      'Enano',
      'Elfo',
      'Gnomo',
      'Goliat',
      'Mediano',
      'Humano',
      'Orco',
      'Tiefling',
    ]);
  });

  it('gives the dwarf its size, speed in metres and traits', () => {
    const dwarf = byId(profile.species, 'dwarf');
    expect(dwarf.sizes).toEqual(['medium']);
    expect(dwarf.speed).toBe(9);
    expect(dwarf.traits.map((trait) => trait.name)).toEqual([
      'Visión en la oscuridad',
      'Resistencia enana',
      'Aguante enano',
      'Afinidad con la piedra',
    ]);
    expect(byId(dwarf.traits, 'darkvision-120').description).toBe(
      'Tienes visión en la oscuridad hasta 36 m.',
    );
    expect(dwarf.choices).toEqual([]);
  });

  it('lets humans pick a small or medium size, a skill and an origin feat', () => {
    const human = byId(profile.species, 'human');
    expect(human.sizes).toEqual(['small', 'medium']);
    expect(human.choices.map((choice) => choice.kind)).toEqual(['skill', 'feat']);
    const [skill, feat] = human.choices;
    expect(skill).toMatchObject({ id: 'skillful', name: 'Diestro' });
    expect(skill && 'skillIds' in skill && skill.skillIds).toEqual(profile.skills.map((s) => s.id));
    expect(feat).toEqual({ kind: 'feat', id: 'versatile', name: 'Versátil', category: 'origin' });
  });

  it('gives elves a lineage and a choice of skill', () => {
    const elf = byId(profile.species, 'elf');
    const [lineage, skill] = elf.choices;
    expect(lineage).toMatchObject({ kind: 'lineage', id: 'elven-lineage', name: 'Linaje élfico' });
    expect(lineage && 'options' in lineage && lineage.options.map((o) => o.name)).toEqual([
      'Drow',
      'Alto elfo',
      'Elfo de los bosques',
    ]);
    expect(skill).toEqual({
      kind: 'skill',
      id: 'keen-senses',
      name: 'Sentidos agudos',
      skillIds: ['insight', 'perception', 'survival'],
    });
  });

  it('counts the lineages, ancestries and legacies of the other species', () => {
    const counts = Object.fromEntries(
      profile.species.map((species) => [
        species.id,
        species.choices.flatMap((choice) => (choice.kind === 'lineage' ? choice.options : []))
          .length,
      ]),
    );
    expect(counts).toEqual({
      dragonborn: 10,
      dwarf: 0,
      elf: 3,
      gnome: 2,
      goliath: 6,
      halfling: 0,
      human: 0,
      orc: 0,
      tiefling: 3,
    });
  });

  it('splits the dragonborn breath weapon and damage resistance as the Spanish SRD does', () => {
    expect(byId(profile.species, 'dragonborn').traits.map((trait) => trait.name)).toEqual([
      'Linaje dracónico',
      'Ataque de aliento',
      'Resistencia al daño',
      'Visión en la oscuridad',
      'Vuelo dracónico',
    ]);
  });

  it('converts the speed of the goliath from 35 feet to 10.5 metres', () => {
    expect(byId(profile.species, 'goliath').speed).toBe(10.5);
  });
});

describe('backgrounds', () => {
  it('has the four backgrounds', () => {
    expect(profile.backgrounds.map((background) => background.name)).toEqual([
      'Acólito',
      'Criminal',
      'Erudito',
      'Soldado',
    ]);
  });

  it('describes the soldier in full', () => {
    expect(byId(profile.backgrounds, 'soldier')).toEqual({
      id: 'soldier',
      name: 'Soldado',
      abilityOptions: ['str', 'dex', 'con'],
      originFeat: 'savage-attacker',
      originFeatOption: null,
      skillProficiencies: ['athletics', 'intimidation'],
      toolProficiency: { categoryId: 'gaming-sets' },
      equipment: [
        {
          id: 'a',
          items: [
            { itemId: 'spear', quantity: 1 },
            { itemId: 'shortbow', quantity: 1 },
            { itemId: 'arrows', quantity: 20 },
            { categoryId: 'gaming-sets', quantity: 1 },
            { itemId: 'healers-kit', quantity: 1 },
            { itemId: 'quiver', quantity: 1 },
            { itemId: 'clothes-travelers', quantity: 1 },
          ],
          money: { currencyId: 'gp', amount: 14 },
        },
        { id: 'b', items: [], money: { currencyId: 'gp', amount: 50 } },
      ],
    });
  });

  it('points the acolyte and the sage at the spell list of their Magic Initiate', () => {
    const acolyte = byId(profile.backgrounds, 'acolyte');
    expect(acolyte.originFeat).toBe('magic-initiate');
    expect(acolyte.originFeatOption).toBe('cleric');
    expect(acolyte.toolProficiency).toEqual({ itemId: 'calligraphers-supplies' });
    expect(acolyte.equipment[0]?.items[1]).toEqual({
      itemId: 'book',
      quantity: 1,
      note: 'de oraciones',
    });
    expect(byId(profile.backgrounds, 'sage').originFeatOption).toBe('wizard');
  });
});

describe('feats', () => {
  it('has the origin, general and fighting style feats of the SRD', () => {
    const idsOf = (category: string) =>
      profile.feats.filter((feat) => feat.category === category).map((feat) => feat.id);
    expect(idsOf('origin')).toEqual(['alert', 'magic-initiate', 'savage-attacker', 'skilled']);
    expect(idsOf('general')).toEqual(['ability-score-improvement', 'grappler']);
    expect(idsOf('fighting-style')).toEqual([
      'archery',
      'defense',
      'great-weapon-fighting',
      'two-weapon-fighting',
    ]);
    expect(profile.feats).toHaveLength(10);
  });

  it('records prerequisites and repeatability', () => {
    expect(byId(profile.feats, 'grappler')).toMatchObject({
      name: 'Apresador',
      prerequisite: {
        minLevel: 4,
        abilityScore: { abilities: ['str', 'dex'], minimum: 13 },
        featureId: null,
      },
      repeatable: false,
    });
    expect(byId(profile.feats, 'ability-score-improvement')).toMatchObject({
      prerequisite: { minLevel: 4, abilityScore: null, featureId: null },
      repeatable: true,
    });
    expect(byId(profile.feats, 'archery')).toMatchObject({
      name: 'Tiro con arco',
      prerequisite: { minLevel: null, abilityScore: null, featureId: 'fighting-style' },
      repeatable: false,
    });
    expect(byId(profile.feats, 'alert').prerequisite).toBeNull();
    expect(byId(profile.feats, 'magic-initiate').repeatable).toBe(true);
    expect(byId(profile.feats, 'skilled').repeatable).toBe(true);
  });
});

describe('equipment', () => {
  it('has the weapons, armors and other items of the SRD', () => {
    expect(profile.weapons).toHaveLength(38);
    expect(profile.armors).toHaveLength(13);
    expect(profile.items).toHaveLength(131);
    expect(profile.itemCategories).toHaveLength(25);
    expect(profile.weaponProperties).toHaveLength(10);
    expect(profile.weaponMasteries).toHaveLength(8);
  });

  it('describes the longsword with metric weight and its mastery', () => {
    expect(byId(profile.weapons, 'longsword')).toEqual({
      id: 'longsword',
      name: 'Espada larga',
      categories: ['martial-melee-weapons', 'martial-weapons', 'melee-weapons', 'weapons'],
      cost: { currencyId: 'gp', amount: 15 },
      weight: 1.5,
      bundleSize: 1,
      category: 'martial',
      ranged: false,
      damage: '1d8',
      versatileDamage: '1d10',
      damageType: 'slashing',
      properties: ['versatile'],
      mastery: 'sap',
      range: null,
      thrownRange: null,
      ammunition: null,
    });
  });

  it('describes a bow with its ammunition and metric range', () => {
    expect(byId(profile.weapons, 'longbow')).toMatchObject({
      name: 'Arco largo',
      ranged: true,
      range: { normal: 45, long: 180 },
      ammunition: 'arrows',
      properties: ['ammunition', 'heavy', 'two-handed'],
    });
    expect(byId(profile.weapons, 'javelin')).toMatchObject({
      name: 'Jabalina',
      ranged: false,
      range: null,
      thrownRange: { normal: 9, long: 36 },
    });
  });

  it('describes the armors', () => {
    expect(byId(profile.armors, 'chain-mail')).toMatchObject({
      name: 'Cota de malla',
      category: 'heavy',
      baseAc: 16,
      dexCap: 0,
      strengthRequirement: 13,
      stealthDisadvantage: true,
      weight: 27.5,
      cost: { currencyId: 'gp', amount: 75 },
    });
    expect(byId(profile.armors, 'leather-armor')).toMatchObject({
      category: 'light',
      baseAc: 11,
      dexCap: null,
      strengthRequirement: null,
      stealthDisadvantage: false,
    });
    expect(byId(profile.armors, 'breastplate')).toMatchObject({ category: 'medium', dexCap: 2 });
    expect(byId(profile.armors, 'shield')).toMatchObject({ category: 'shield', baseAc: 2 });
  });

  it('puts the hide armor among the medium armors, as the SRD does', () => {
    expect(byId(profile.armors, 'hide-armor')).toMatchObject({
      category: 'medium',
      dexCap: 2,
      categories: ['armor', 'medium-armor'],
    });
  });

  it('sells arrows twenty at a time and files every kind of tool under tools', () => {
    expect(byId(profile.items, 'arrows')).toMatchObject({ bundleSize: 20, weight: 0.5 });
    expect(byId(profile.items, 'disguise-kit').categories).toEqual([
      'adventuring-gear',
      'other-tools',
      'tools',
    ]);
    expect(byId(profile.items, 'lute').categories).toEqual(['musical-instruments', 'tools']);
    expect(byId(profile.items, 'dice').categories).toEqual(['gaming-sets', 'tools']);
    expect(byId(profile.items, 'smiths-tools').categories).toEqual(['artisans-tools', 'tools']);
    expect(profile.weapons.every((weapon) => (weapon.range === null) === !weapon.ranged)).toBe(
      true,
    );
  });

  it('names weapon properties and masteries', () => {
    expect(byId(profile.weaponProperties, 'finesse').name).toBe('Sutil');
    expect(byId(profile.weaponMasteries, 'sap').name).toBe('Debilitar');
  });

  it('keeps items without a weight or cost detail as null', () => {
    expect(byId(profile.items, 'dice')).toMatchObject({ name: 'Dados', weight: null });
    expect(byId(profile.items, 'rations')).toMatchObject({ name: 'Raciones', weight: 1 });
  });
});

describe('currencies, experience and proficiency', () => {
  it('has the five coins valued in copper pieces', () => {
    expect(profile.currencies).toEqual([
      { id: 'cp', name: 'Pieza de cobre', abbreviation: 'pc', valueInBase: 1 },
      { id: 'sp', name: 'Pieza de plata', abbreviation: 'pp', valueInBase: 10 },
      { id: 'ep', name: 'Pieza de electro', abbreviation: 'pe', valueInBase: 50 },
      { id: 'gp', name: 'Pieza de oro', abbreviation: 'po', valueInBase: 100 },
      { id: 'pp', name: 'Pieza de platino', abbreviation: 'ppt', valueInBase: 1000 },
    ]);
  });

  it('has the experience table of the SRD for levels 1 to 20', () => {
    expect(profile.xpByLevel).toEqual([
      0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000,
      165000, 195000, 225000, 265000, 305000, 355000,
    ]);
  });

  it('has the proficiency bonus of the SRD for levels 1 to 20', () => {
    expect(profile.proficiencyBonusByLevel).toEqual([
      2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6,
    ]);
  });
});

describe('the Spanish text', () => {
  type Entry = { readonly name: string; readonly description?: string };
  const groups = Object.entries(glossary) as [string, Record<string, Entry>][];
  const englishOf = (id: string) =>
    id.replace(/-/g, ' ').replace(/^./, (letter) => letter.toUpperCase());

  /** Names that are the same in both languages, or proper names. */
  const sameInSpanish = new Set([
    'backgrounds.criminal',
    'items.perfume',
    'items.vial',
    'languages.celestial',
    'languages.goblin',
    'languages.infernal',
    'languages.primordial',
    'species.tiefling',
    'traits.trance',
  ]);

  it('has no glossary entry without a name', () => {
    for (const [, entries] of groups) {
      for (const entry of Object.values(entries)) {
        expect(entry.name.length).toBeGreaterThan(0);
      }
    }
  });

  it('translates every name except the whitelisted ones', () => {
    const untranslated = groups.flatMap(([group, entries]) =>
      Object.entries(entries)
        .filter(([id, entry]) => entry.name === englishOf(id))
        .map(([id]) => `${group}.${id}`)
        .filter((key) => !sameInSpanish.has(key)),
    );
    expect(untranslated).toEqual([]);
    for (const key of sameInSpanish) {
      const [group, id] = key.split('.');
      expect(groups.find(([name]) => name === group)?.[1][id ?? '']).toBeDefined();
    }
  });

  it('writes every description in Spanish and metric units', () => {
    const english = /\b(the|you|your|and|with|feet|foot|ft|lb|pounds)\b/i;
    const offenders = groups.flatMap(([group, entries]) =>
      Object.entries(entries)
        .filter(([, entry]) => entry.description !== undefined && english.test(entry.description))
        .map(([id]) => `${group}.${id}`),
    );
    expect(offenders).toEqual([]);
  });

  it('puts the Spanish names in the profile', () => {
    const names = [
      ...profile.species,
      ...profile.backgrounds,
      ...profile.feats,
      ...profile.items,
      ...profile.weapons,
      ...profile.armors,
    ].map((entry) => entry.name);
    expect(names.every((name) => name.length > 0)).toBe(true);
    expect(names).toContain('Enano');
    expect(names).toContain('Soldado');
    expect(names).toContain('Alerta');
  });
});
